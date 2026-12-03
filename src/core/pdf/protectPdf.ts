import { Effect } from "effect";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
} from "pdf-lib";
import { FileSystemService } from "../FileSystemLayer";

export interface ProtectedPdfResult {
  readonly uri: string;
  readonly name: string;
  readonly size: number;
  readonly mimeType: "application/pdf";
  readonly pageCount: number;
}

export interface PasswordStrengthInfo {
  readonly label: "Weak" | "Good" | "Strong";
  readonly score: 1 | 2 | 3;
}

// Standard 32-byte padding string defined by ISO 32000-1 Section 7.6.3.3
const PDF_PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

// Standard PDF permissions bitmask (-4: allow printing and accessibility, lock open with password)
const PDF_PERMISSIONS = -4;

const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = Array.from({ length: 64 }, (_, i) =>
  Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000),
);

/**
 * Pure-TypeScript RFC 1321 MD5 digest (16 bytes), Hermes/Expo compatible.
 */
function md5(input: Uint8Array): Uint8Array {
  const origLen = input.length;
  const bitLen = origLen * 8;
  const padLen = ((origLen + 8) >> 6 << 6) + 64;
  const buf = new Uint8Array(padLen);
  buf.set(input);
  buf[origLen] = 0x80;

  const view = new DataView(buf.buffer);
  view.setUint32(padLen - 8, bitLen >>> 0, true);
  view.setUint32(padLen - 4, Math.floor(bitLen / 0x100000000), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < padLen; offset += 64) {
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let i = 0; i < 64; i += 1) {
      let f = 0;
      let g = 0;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }

      const word = view.getUint32(offset + g * 4, true);
      const temp = (a + f + (MD5_K[i] ?? 0) + word) >>> 0;
      const shift = MD5_S[i] ?? 0;
      const rotated = ((temp << shift) | (temp >>> (32 - shift))) >>> 0;
      a = d;
      d = c;
      c = b;
      b = (b + rotated) >>> 0;
    }

    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

/**
 * Pure-TypeScript RC4 stream cipher.
 */
function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) {
    s[i] = i;
  }
  let j = 0;
  const keyLen = key.length;
  for (let i = 0; i < 256; i += 1) {
    j = (j + (s[i] ?? 0) + (key[i % keyLen] ?? 0)) & 0xff;
    const tmp = s[i] ?? 0;
    s[i] = s[j] ?? 0;
    s[j] = tmp;
  }

  const out = new Uint8Array(data.length);
  let i = 0;
  j = 0;
  for (let k = 0; k < data.length; k += 1) {
    i = (i + 1) & 0xff;
    j = (j + (s[i] ?? 0)) & 0xff;
    const tmp = s[i] ?? 0;
    s[i] = s[j] ?? 0;
    s[j] = tmp;
    const keystreamByte = s[((s[i] ?? 0) + (s[j] ?? 0)) & 0xff] ?? 0;
    out[k] = (data[k] ?? 0) ^ keystreamByte;
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, "0").toUpperCase();
  }
  return hex;
}

function padPassword(password: string): Uint8Array {
  const encoded: number[] = [];
  for (let i = 0; i < password.length && encoded.length < 32; i += 1) {
    encoded.push(password.charCodeAt(i) & 0xff);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] =
      i < encoded.length
        ? (encoded[i] ?? 0)
        : (PDF_PADDING[i - encoded.length] ?? 0);
  }
  return out;
}

function xorKey(key: Uint8Array, round: number): Uint8Array {
  const out = new Uint8Array(key.length);
  for (let i = 0; i < key.length; i += 1) {
    out[i] = (key[i] ?? 0) ^ round;
  }
  return out;
}

function concatBytes(...chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.length;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function computeOwnerValue(
  ownerPwd: Uint8Array,
  userPwd: Uint8Array,
): Uint8Array {
  let digest = md5(ownerPwd);
  for (let i = 0; i < 50; i += 1) {
    digest = md5(digest);
  }
  let result = rc4(digest, userPwd);
  for (let i = 1; i <= 19; i += 1) {
    result = rc4(xorKey(digest, i), result);
  }
  return result;
}

function computeFileEncryptionKey(
  userPwd: Uint8Array,
  ownerValue: Uint8Array,
  permissionsLe: Uint8Array,
  fileId: Uint8Array,
): Uint8Array {
  let digest = md5(concatBytes(userPwd, ownerValue, permissionsLe, fileId));
  for (let i = 0; i < 50; i += 1) {
    digest = md5(digest);
  }
  return digest;
}

function computeUserValue(
  fileKey: Uint8Array,
  fileId: Uint8Array,
): Uint8Array {
  const hash = md5(concatBytes(PDF_PADDING, fileId));
  let enc = rc4(fileKey, hash);
  for (let i = 1; i <= 19; i += 1) {
    enc = rc4(xorKey(fileKey, i), enc);
  }
  const out = new Uint8Array(32);
  out.set(enc, 0);
  return out;
}

function computeObjectKey(
  fileKey: Uint8Array,
  objectNumber: number,
  generationNumber: number,
): Uint8Array {
  const suffix = new Uint8Array(5);
  suffix[0] = objectNumber & 0xff;
  suffix[1] = (objectNumber >> 8) & 0xff;
  suffix[2] = (objectNumber >> 16) & 0xff;
  suffix[3] = generationNumber & 0xff;
  suffix[4] = (generationNumber >> 8) & 0xff;
  return md5(concatBytes(fileKey, suffix));
}

function encryptPdfValue(
  value: PDFObject,
  objKey: Uint8Array,
): PDFObject {
  if (value instanceof PDFString || value instanceof PDFHexString) {
    const encrypted = rc4(objKey, value.asBytes());
    return PDFHexString.of(bytesToHex(encrypted));
  }
  if (value instanceof PDFArray) {
    for (let i = 0; i < value.size(); i += 1) {
      const child = value.get(i);
      const next = encryptPdfValue(child, objKey);
      if (next !== child) {
        value.set(i, next);
      }
    }
    return value;
  }
  if (value instanceof PDFDict) {
    for (const [key, entry] of value.entries()) {
      const next = encryptPdfValue(entry, objKey);
      if (next !== entry) {
        value.set(key, next);
      }
    }
    return value;
  }
  return value;
}

/**
 * Evaluates password strength for live UI feedback.
 */
export function evaluatePasswordStrength(
  password: string,
): PasswordStrengthInfo {
  if (password.length < 6) {
    return { label: "Weak", score: 1 };
  }
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const variety =
    Number(hasLower) + Number(hasUpper) + Number(hasDigit) + Number(hasSymbol);

  if (password.length >= 10 && variety >= 3) {
    return { label: "Strong", score: 3 };
  }
  if (password.length >= 6 && variety >= 2) {
    return { label: "Good", score: 2 };
  }
  return { label: "Weak", score: 1 };
}

/**
 * Pure-TS PDF password encryption (ISO 32000-1 Standard Security Handler,
 * Revision 3, 128-bit RC4) producing a standard `/Encrypt` dictionary.
 */
export async function encryptPdfBytes(
  sourceBytes: Uint8Array,
  password: string,
  onProgress?: (progress: number) => void,
): Promise<{ readonly bytes: Uint8Array; readonly pageCount: number }> {
  if (password.length === 0) {
    throw new Error("Password cannot be empty.");
  }

  onProgress?.(0.1);
  const pdfDoc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  const pageCount = pdfDoc.getPageCount();
  if (pageCount === 0) {
    throw new Error("Source PDF contains no pages.");
  }

  onProgress?.(0.25);

  const fileId = md5(
    concatBytes(
      sourceBytes.subarray(0, Math.min(256, sourceBytes.length)),
      new Uint8Array([
        Date.now() & 0xff,
        (Date.now() >> 8) & 0xff,
        pageCount & 0xff,
      ]),
    ),
  );
  const fileIdHex = bytesToHex(fileId);

  const permissionsBuf = new Uint8Array(4);
  new DataView(permissionsBuf.buffer).setInt32(0, PDF_PERMISSIONS, true);

  const paddedPwd = padPassword(password);
  const ownerValue = computeOwnerValue(paddedPwd, paddedPwd);
  const fileKey = computeFileEncryptionKey(
    paddedPwd,
    ownerValue,
    permissionsBuf,
    fileId,
  );
  const userValue = computeUserValue(fileKey, fileId);

  onProgress?.(0.4);

  const entries = pdfDoc.context.enumerateIndirectObjects();
  const totalObjects = Math.max(1, entries.length);
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) continue;
    const [ref, obj] = entry;
    const objKey = computeObjectKey(
      fileKey,
      ref.objectNumber,
      ref.generationNumber,
    );

    if (obj instanceof PDFRawStream) {
      encryptPdfValue(obj.dict, objKey);
      const encryptedContents = rc4(objKey, obj.contents);
      obj.dict.set(PDFName.of("Length"), PDFNumber.of(encryptedContents.length));
      pdfDoc.context.assign(ref, PDFRawStream.of(obj.dict, encryptedContents));
    } else if (obj instanceof PDFStream) {
      encryptPdfValue(obj.dict, objKey);
      const encryptedContents = rc4(objKey, obj.getContents());
      obj.dict.set(PDFName.of("Length"), PDFNumber.of(encryptedContents.length));
      pdfDoc.context.assign(ref, PDFRawStream.of(obj.dict, encryptedContents));
    } else {
      encryptPdfValue(obj, objKey);
    }

    if (i % 10 === 0 || i === entries.length - 1) {
      onProgress?.(0.4 + ((i + 1) / totalObjects) * 0.45);
    }
  }

  const encryptDict = pdfDoc.context.obj({
    Filter: PDFName.of("Standard"),
    V: PDFNumber.of(2),
    R: PDFNumber.of(3),
    Length: PDFNumber.of(128),
    P: PDFNumber.of(PDF_PERMISSIONS),
    O: PDFHexString.of(bytesToHex(ownerValue)),
    U: PDFHexString.of(bytesToHex(userValue)),
  });
  const encryptRef: PDFRef = pdfDoc.context.register(encryptDict);

  pdfDoc.context.trailerInfo.Encrypt = encryptRef;
  pdfDoc.context.trailerInfo.ID = pdfDoc.context.obj([
    PDFHexString.of(fileIdHex),
    PDFHexString.of(fileIdHex),
  ]);

  onProgress?.(0.92);
  const bytes = await pdfDoc.save({
    useObjectStreams: false,
    addDefaultPage: false,
  });
  onProgress?.(0.98);

  return { bytes, pageCount };
}

/**
 * Reads a source PDF from `sourceUri`, encrypts all strings and streams with
 * the user-defined `password`, and writes the protected PDF to `outputPath`.
 */
export function protectPdf(
  sourceUri: string,
  password: string,
  outputPath: string,
  onProgress?: (progress: number) => void,
): Effect.Effect<ProtectedPdfResult, Error, FileSystemService> {
  return Effect.gen(function* () {
    if (password.length === 0) {
      return yield* Effect.fail(new Error("Password cannot be empty."));
    }

    const emit = (value: number) => {
      onProgress?.(Math.max(0, Math.min(1, value)));
    };

    emit(0.04);
    const fs = yield* FileSystemService;
    const sourceBytes = yield* fs
      .readBytes(sourceUri)
      .pipe(Effect.mapError((e) => new Error(e.message)));

    const { bytes: encryptedBytes, pageCount } = yield* Effect.tryPromise({
      try: () => encryptPdfBytes(sourceBytes, password, emit),
      catch: (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
    });

    const writtenUri = yield* fs
      .writeBytes(outputPath, encryptedBytes)
      .pipe(Effect.mapError((e) => new Error(e.message)));
    const size = yield* fs
      .getFileSize(writtenUri)
      .pipe(Effect.catch(() => Effect.succeed(encryptedBytes.byteLength)));

    emit(1);

    const fileName =
      outputPath.split("/").filter((seg) => seg.length > 0).pop() ??
      "protected.pdf";

    return {
      uri: writtenUri,
      name: fileName,
      size,
      mimeType: "application/pdf",
      pageCount,
    };
  });
}
