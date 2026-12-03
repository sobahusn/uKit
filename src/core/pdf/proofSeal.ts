import { Effect } from "effect";
import * as Crypto from "expo-crypto";
import {
  PDFArray,
  PDFBool,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  StandardFonts,
  decodePDFRawStream,
  rgb,
} from "pdf-lib";
import { FileSystemService } from "../FileSystemLayer";

export type ProofSealCorner = "bottom-right" | "bottom-left" | "top-right";

export interface ProofSealConfig {
  readonly issuerName: string;
  readonly corner: ProofSealCorner;
  readonly stampAllPages: boolean;
}

export interface ProofSealResult {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: "application/pdf";
  readonly pageCount: number;
  readonly sha256: string;
  readonly timestamp: string;
  readonly issuerName: string;
}

export type ProofSealStatus = "authentic" | "tampered" | "unsealed";

export interface ProofSealVerificationResult {
  readonly status: ProofSealStatus;
  readonly recordedHash: string | null;
  readonly computedHash: string | null;
  readonly timestamp: string | null;
  readonly issuerName: string | null;
  readonly pageCount: number;
}

const SEAL_PREFIX = "ukit-proofseal-v1:";
const SEAL_DICT_MARKER = PDFName.of("UkitProofSeal");

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  }
  return out;
}

function getPageContentRefs(pageNode: ReturnType<PDFDocument["getPages"]>[number]["node"]): PDFRef[] {
  const contents = pageNode.Contents();
  if (!contents) return [];
  if (contents instanceof PDFRef) return [contents];
  if (contents instanceof PDFArray) {
    const refs: PDFRef[] = [];
    for (let i = 0; i < contents.size(); i += 1) {
      const item = contents.get(i);
      if (item instanceof PDFRef) {
        refs.push(item);
      }
    }
    return refs;
  }
  return [];
}

/**
 * Builds a deterministic canonical string over all page dimensions and content
 * streams, excluding any ProofSeal-tagged stamp streams.
 */
function buildCanonicalDocumentString(
  doc: PDFDocument,
  issuerName: string,
  timestamp: string,
): string {
  const pages = doc.getPages();
  const parts: string[] = [`pages:${pages.length}`];

  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    if (!page) continue;
    const { width, height } = page.getSize();
    parts.push(`p${i}:${Math.round(width * 100)}x${Math.round(height * 100)}`);

    const refs = getPageContentRefs(page.node);
    for (const ref of refs) {
      const stream = doc.context.lookup(ref);
      if (!stream || !(stream instanceof PDFStream)) continue;
      if (stream.dict.get(SEAL_DICT_MARKER) === PDFBool.True) {
        continue;
      }
      let rawBytes: Uint8Array;
      if (stream instanceof PDFRawStream) {
        try {
          rawBytes = decodePDFRawStream(stream).decode();
        } catch {
          rawBytes = stream.contents;
        }
      } else {
        rawBytes = stream.getContents();
      }
      parts.push(bytesToHex(rawBytes));
    }
  }

  parts.push(`issuer:${issuerName}`);
  parts.push(`ts:${timestamp}`);
  return parts.join("|");
}

export async function computeCanonicalProofSealHash(
  doc: PDFDocument,
  issuerName: string,
  timestamp: string,
): Promise<string> {
  const canonical = buildCanonicalDocumentString(doc, issuerName, timestamp);
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    canonical,
  );
}

export function buildProofSealPayload(
  sha256: string,
  timestamp: string,
  issuerName: string,
): string {
  const cleanIssuer = issuerName.trim().replaceAll(":", " ") || "uKit User";
  return `${SEAL_PREFIX}${sha256}:${timestamp}:${cleanIssuer}`;
}

export function parseProofSealPayload(raw: string): {
  readonly sha256: string;
  readonly timestamp: string;
  readonly issuerName: string;
} | null {
  const idx = raw.indexOf(SEAL_PREFIX);
  if (idx < 0) return null;
  const body = raw.slice(idx + SEAL_PREFIX.length).trim();
  const firstColon = body.indexOf(":");
  if (firstColon <= 0) return null;
  const sha256 = body.slice(0, firstColon).trim();
  const rest = body.slice(firstColon + 1);
  // ISO timestamp looks like 2026-12-03T15:00:00.000Z (contains 2 colons before Z)
  const zIdx = rest.indexOf("Z:");
  if (zIdx <= 0) return null;
  const timestamp = rest.slice(0, zIdx + 1);
  const issuerName = rest.slice(zIdx + 2).trim() || "uKit User";
  if (!/^[a-fA-F0-9]{64}$/.test(sha256)) return null;
  return { sha256: sha256.toLowerCase(), timestamp, issuerName };
}

/**
 * Draws the crisp vector ProofSeal Verification Badge onto a page and tags its
 * content stream with `/UkitProofSeal true` so verification skips the badge.
 */
async function drawProofSealBadgeOnPage(
  doc: PDFDocument,
  pageIndex: number,
  corner: ProofSealCorner,
  sha256: string,
  timestamp: string,
  issuerName: string,
): Promise<void> {
  const page = doc.getPages()[pageIndex];
  if (!page) return;
  const { width: pageW, height: pageH } = page.getSize();
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const monoFont = await doc.embedFont(StandardFonts.Courier);

  const badgeW = Math.min(208, Math.max(156, pageW * 0.34));
  const badgeH = 54;
  const margin = 14;

  const badgeX =
    corner === "bottom-left"
      ? margin
      : Math.max(margin, pageW - badgeW - margin);
  const badgeY =
    corner === "top-right"
      ? Math.max(margin, pageH - badgeH - margin)
      : margin;

  const beforeRefs = new Set(getPageContentRefs(page.node).map((r) => r.toString()));

  // Outer card background & crisp border
  page.drawRectangle({
    x: badgeX,
    y: badgeY,
    width: badgeW,
    height: badgeH,
    color: rgb(0.97, 0.98, 1),
    borderColor: rgb(0.15, 0.39, 0.92),
    borderWidth: 1.2,
    opacity: 0.96,
  });

  // Deterministic 7x7 QR-style verification matrix driven by SHA-256 bits
  const matrixSize = 34;
  const matrixX = badgeX + 8;
  const matrixY = badgeY + 10;
  const cell = matrixSize / 7;
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 7; col += 1) {
      const bitIndex = (row * 7 + col) % sha256.length;
      const nibble = Number.parseInt(sha256[bitIndex] ?? "0", 16);
      const isCornerFinder =
        (row < 2 && col < 2) || (row < 2 && col > 4) || (row > 4 && col < 2);
      if (isCornerFinder || nibble >= 7) {
        page.drawRectangle({
          x: matrixX + col * cell,
          y: matrixY + (6 - row) * cell,
          width: cell - 0.5,
          height: cell - 0.5,
          color: rgb(0.08, 0.12, 0.22),
        });
      }
    }
  }

  const textX = matrixX + matrixSize + 8;
  const shortHash = `${sha256.slice(0, 6)}...${sha256.slice(-6)}`;
  const shortIssuer =
    issuerName.length > 22 ? `${issuerName.slice(0, 20)}..` : issuerName;
  const shortTime = timestamp.slice(0, 19).replace("T", " ") + " UTC";

  page.drawText("VERIFIED BY UKIT PROOFSEAL", {
    x: textX,
    y: badgeY + badgeH - 13,
    size: 6.5,
    font: boldFont,
    color: rgb(0.15, 0.39, 0.92),
  });
  page.drawText(`SHA256: ${shortHash}`, {
    x: textX,
    y: badgeY + badgeH - 23,
    size: 6.2,
    font: monoFont,
    color: rgb(0.1, 0.13, 0.2),
  });
  page.drawText(`By: ${shortIssuer}`, {
    x: textX,
    y: badgeY + badgeH - 33,
    size: 6.2,
    font: boldFont,
    color: rgb(0.22, 0.27, 0.36),
  });
  page.drawText(shortTime, {
    x: textX,
    y: badgeY + badgeH - 43,
    size: 5.8,
    font: monoFont,
    color: rgb(0.38, 0.44, 0.54),
  });

  // Tag newly created content stream(s) with /UkitProofSeal true
  const afterRefs = getPageContentRefs(page.node);
  for (const ref of afterRefs) {
    if (!beforeRefs.has(ref.toString())) {
      const stream = doc.context.lookup(ref);
      if (stream instanceof PDFStream) {
        stream.dict.set(SEAL_DICT_MARKER, PDFBool.True);
      }
    }
  }
}

/**
 * Pure helper that seals in-memory PDF bytes with SHA-256 ProofSeal metadata
 * and vector verification badge(s).
 */
export async function sealPdfBytes(
  sourceBytes: Uint8Array,
  config: ProofSealConfig,
  onProgress?: (progress: number) => void,
): Promise<{
  readonly bytes: Uint8Array;
  readonly pageCount: number;
  readonly sha256: string;
  readonly timestamp: string;
  readonly issuerName: string;
}> {
  onProgress?.(0.08);
  const doc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw new Error("Source PDF contains no pages.");
  }

  const issuerName =
    config.issuerName.trim().replaceAll(":", " ") || "uKit User";
  const timestamp = new Date().toISOString();

  onProgress?.(0.25);
  const sha256 = (
    await computeCanonicalProofSealHash(doc, issuerName, timestamp)
  ).toLowerCase();
  onProgress?.(0.45);

  const targetIndices = config.stampAllPages
    ? Array.from({ length: pageCount }, (_, i) => i)
    : [0];

  for (let i = 0; i < targetIndices.length; i += 1) {
    const pageIdx = targetIndices[i];
    if (pageIdx === undefined) continue;
    await drawProofSealBadgeOnPage(
      doc,
      pageIdx,
      config.corner,
      sha256,
      timestamp,
      issuerName,
    );
    onProgress?.(0.45 + ((i + 1) / Math.max(1, targetIndices.length)) * 0.35);
  }

  const payload = buildProofSealPayload(sha256, timestamp, issuerName);
  doc.setSubject(payload);
  doc.setKeywords([payload]);

  onProgress?.(0.9);
  const bytes = await doc.save({
    useObjectStreams: false,
    addDefaultPage: false,
  });
  onProgress?.(0.98);

  return { bytes, pageCount, sha256, timestamp, issuerName };
}

/**
 * Pure helper that verifies in-memory PDF bytes against an embedded ProofSeal
 * signature and recomputed canonical SHA-256 digest.
 */
export async function verifyProofSealBytes(
  pdfBytes: Uint8Array,
): Promise<ProofSealVerificationResult> {
  const doc = await PDFDocument.load(pdfBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const pageCount = doc.getPageCount();
  const subject = doc.getSubject() ?? "";
  const keywords = doc.getKeywords() ?? "";
  const parsed =
    parseProofSealPayload(subject) ?? parseProofSealPayload(keywords);

  if (!parsed) {
    return {
      status: "unsealed",
      recordedHash: null,
      computedHash: null,
      timestamp: null,
      issuerName: null,
      pageCount,
    };
  }

  const computedHash = (
    await computeCanonicalProofSealHash(
      doc,
      parsed.issuerName,
      parsed.timestamp,
    )
  ).toLowerCase();

  return {
    status: computedHash === parsed.sha256 ? "authentic" : "tampered",
    recordedHash: parsed.sha256,
    computedHash,
    timestamp: parsed.timestamp,
    issuerName: parsed.issuerName,
    pageCount,
  };
}

/**
 * Applies a tamper-evident ProofSeal SHA-256 stamp to `sourceUri` and writes
 * the sealed PDF to `outputPath`.
 */
export function applyProofSeal(
  sourceUri: string,
  config: ProofSealConfig,
  outputPath: string,
  onProgress?: (progress: number) => void,
): Effect.Effect<ProofSealResult, Error, FileSystemService> {
  return Effect.gen(function* () {
    const emit = (value: number) => {
      onProgress?.(Math.max(0, Math.min(1, value)));
    };

    emit(0.03);
    const fs = yield* FileSystemService;
    const sourceBytes = yield* fs
      .readBytes(sourceUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));

    const { bytes, pageCount, sha256, timestamp, issuerName } =
      yield* Effect.tryPromise({
        try: () => sealPdfBytes(sourceBytes, config, emit),
        catch: (cause) =>
          cause instanceof Error ? cause : new Error(String(cause)),
      });

    const writtenUri = yield* fs
      .writeBytes(outputPath, bytes)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    const size = yield* fs
      .getFileSize(writtenUri)
      .pipe(Effect.catch(() => Effect.succeed(bytes.byteLength)));

    emit(1);

    const fileName =
      outputPath.split("/").filter((seg) => seg.length > 0).pop() ??
      "sealed.pdf";

    return {
      uri: writtenUri,
      name: fileName,
      size,
      mimeType: "application/pdf",
      pageCount,
      sha256,
      timestamp,
      issuerName,
    };
  });
}

/**
 * Verifies a PDF at `pdfUri` using `FileSystemService` and returns its
 * cryptographic ProofSeal integrity verdict.
 */
export function verifyProofSeal(
  pdfUri: string,
): Effect.Effect<ProofSealVerificationResult, Error, FileSystemService> {
  return Effect.gen(function* () {
    const fs = yield* FileSystemService;
    const bytes = yield* fs
      .readBytes(pdfUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    return yield* Effect.tryPromise({
      try: () => verifyProofSealBytes(bytes),
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    });
  });
}
