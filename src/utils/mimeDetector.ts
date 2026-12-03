export type FileCategory =
  | "pdf"
  | "image"
  | "markup"
  | "archive"
  | "unsupported";

export type UkitActionId =
  | "pdf-merge"
  | "pdf-split"
  | "organize-pdf"
  | "compress-pdf"
  | "protect-pdf"
  | "edit-pdf"
  | "ghost-redact"
  | "proof-seal"
  | "pdf-rotate"
  | "pdf-watermark"
  | "pdf-to-images"
  | "images-to-pdf"
  | "image-compress"
  | "image-convert"
  | "image-resize-crop"
  | "image-strip-exif"
  | "markup-to-pdf"
  | "zip-compress"
  | "zip-extract"
  | "qr-generate";

export interface FileTypeInput {
  readonly name?: string | undefined;
  readonly uri?: string | undefined;
  readonly mimeType?: string | null | undefined;
}

export interface DetectedFileType {
  readonly category: FileCategory;
  readonly mimeType: string;
  readonly extension: string;
}

export interface UkitActionDescriptor {
  readonly id: UkitActionId;
  readonly label: string;
  readonly description: string;
  readonly category: Exclude<FileCategory, "unsupported"> | "utility";
  readonly minFiles: number;
  readonly maxFiles: number | null;
}

const IMAGE_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

const MARKUP_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  md: "text/markdown",
  markdown: "text/markdown",
  html: "text/html",
  htm: "text/html",
};

const ARCHIVE_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  zip: "application/zip",
};

const EXTENSION_BY_MIME: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "text/markdown": "md",
  "text/x-markdown": "md",
  "text/html": "html",
  "application/xhtml+xml": "html",
  "application/zip": "zip",
  "application/x-zip-compressed": "zip",
  "application/x-zip": "zip",
  "multipart/x-zip": "zip",
};

const ACTION_DESCRIPTORS: Readonly<Record<UkitActionId, UkitActionDescriptor>> = {
  "pdf-merge": {
    id: "pdf-merge",
    label: "Merge PDF",
    description: "Combine multiple PDF documents in order",
    category: "pdf",
    minFiles: 2,
    maxFiles: null,
  },
  "pdf-split": {
    id: "pdf-split",
    label: "Split PDF",
    description: "Extract selected page ranges into a new PDF",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "organize-pdf": {
    id: "organize-pdf",
    label: "Organize PDF",
    description: "Reorder or remove pages visually",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "pdf-rotate": {
    id: "pdf-rotate",
    label: "Rotate & Organize PDF",
    description: "Rotate PDF pages by 90°, 180°, or 270°",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "pdf-watermark": {
    id: "pdf-watermark",
    label: "Watermark PDF",
    description: "Stamp text across every page offline",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "pdf-to-images": {
    id: "pdf-to-images",
    label: "PDF to Image",
    description: "Render PDF pages as JPG or PNG images",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "compress-pdf": {
    id: "compress-pdf",
    label: "Compress PDF",
    description: "Reduce PDF file size offline",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "protect-pdf": {
    id: "protect-pdf",
    label: "Protect PDF",
    description: "Lock PDF files with a password",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "edit-pdf": {
    id: "edit-pdf",
    label: "Edit & Annotate PDF",
    description: "Add text, highlights, drawings, and shapes",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "ghost-redact": {
    id: "ghost-redact",
    label: "GhostRedact",
    description: "Irreversibly burn sensitive text & strip metadata",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "proof-seal": {
    id: "proof-seal",
    label: "ProofSeal",
    description: "Cryptographic tamper-evident PDF seal & verifier",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "images-to-pdf": {
    id: "images-to-pdf",
    label: "Image to PDF",
    description: "Pack selected images into a PDF document",
    category: "image",
    minFiles: 1,
    maxFiles: null,
  },
  "image-compress": {
    id: "image-compress",
    label: "Compress Image",
    description: "Reduce image size with quality control",
    category: "image",
    minFiles: 1,
    maxFiles: null,
  },
  "image-convert": {
    id: "image-convert",
    label: "Convert Format",
    description: "Convert between JPG, PNG, and WEBP",
    category: "image",
    minFiles: 1,
    maxFiles: null,
  },
  "image-resize-crop": {
    id: "image-resize-crop",
    label: "Resize & Crop",
    description: "Resize dimensions or crop to aspect ratio",
    category: "image",
    minFiles: 1,
    maxFiles: 1,
  },
  "image-strip-exif": {
    id: "image-strip-exif",
    label: "Strip EXIF Metadata",
    description: "Inspect and erase GPS, camera, and timestamp tags",
    category: "image",
    minFiles: 1,
    maxFiles: 1,
  },
  "markup-to-pdf": {
    id: "markup-to-pdf",
    label: "Markdown to PDF",
    description: "Render Markdown or HTML into a printable PDF",
    category: "markup",
    minFiles: 1,
    maxFiles: 1,
  },
  "zip-compress": {
    id: "zip-compress",
    label: "Compress to ZIP",
    description: "Bundle selected files into a single .zip archive",
    category: "archive",
    minFiles: 1,
    maxFiles: null,
  },
  "zip-extract": {
    id: "zip-extract",
    label: "Extract ZIP",
    description: "Unpack files from a .zip archive safely",
    category: "archive",
    minFiles: 1,
    maxFiles: 1,
  },
  "qr-generate": {
    id: "qr-generate",
    label: "QR Code Generator",
    description: "Generate shareable PNG or SVG QR codes offline",
    category: "utility",
    minFiles: 0,
    maxFiles: 0,
  },
};

export function extractExtension(nameOrUri: string): string {
  const cleaned = nameOrUri.split("?")[0]?.split("#")[0] ?? "";
  const lastSegment = cleaned.split("/").pop() ?? cleaned;
  const dotIndex = lastSegment.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === lastSegment.length - 1) {
    return "";
  }
  return lastSegment.slice(dotIndex + 1).toLowerCase();
}

function normalizeMimeType(mimeType: string | null | undefined): string {
  if (!mimeType) {
    return "";
  }
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function detectFileType(input: FileTypeInput): DetectedFileType {
  const normalizedMime = normalizeMimeType(input.mimeType);
  const extFromName = input.name ? extractExtension(input.name) : "";
  const extFromUri = input.uri ? extractExtension(input.uri) : "";
  const rawExtension = extFromName || extFromUri;

  if (normalizedMime === "application/pdf") {
    return {
      category: "pdf",
      mimeType: "application/pdf",
      extension: rawExtension || "pdf",
    };
  }

  if (normalizedMime in IMAGE_MIME_BY_EXTENSION || normalizedMime.startsWith("image/")) {
    const extension =
      EXTENSION_BY_MIME[normalizedMime] ?? rawExtension ?? "jpg";
    const resolvedMime =
      normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime;
    const isSupportedImage =
      resolvedMime in EXTENSION_BY_MIME ||
      rawExtension in IMAGE_MIME_BY_EXTENSION;
    if (isSupportedImage) {
      return {
        category: "image",
        mimeType:
          resolvedMime in EXTENSION_BY_MIME
            ? resolvedMime
            : (IMAGE_MIME_BY_EXTENSION[rawExtension] ?? "image/jpeg"),
        extension,
      };
    }
  }

  if (
    normalizedMime === "text/markdown" ||
    normalizedMime === "text/x-markdown" ||
    normalizedMime === "text/html" ||
    normalizedMime === "application/xhtml+xml"
  ) {
    return {
      category: "markup",
      mimeType:
        normalizedMime === "text/x-markdown"
          ? "text/markdown"
          : normalizedMime === "application/xhtml+xml"
            ? "text/html"
            : normalizedMime,
      extension: EXTENSION_BY_MIME[normalizedMime] ?? rawExtension ?? "html",
    };
  }

  if (
    normalizedMime === "application/zip" ||
    normalizedMime === "application/x-zip-compressed" ||
    normalizedMime === "application/x-zip" ||
    normalizedMime === "multipart/x-zip"
  ) {
    return {
      category: "archive",
      mimeType: "application/zip",
      extension: rawExtension || "zip",
    };
  }

  if (rawExtension === "pdf") {
    return {
      category: "pdf",
      mimeType: "application/pdf",
      extension: "pdf",
    };
  }

  if (rawExtension in IMAGE_MIME_BY_EXTENSION) {
    return {
      category: "image",
      mimeType: IMAGE_MIME_BY_EXTENSION[rawExtension] ?? "image/jpeg",
      extension: rawExtension,
    };
  }

  if (rawExtension in MARKUP_MIME_BY_EXTENSION) {
    return {
      category: "markup",
      mimeType: MARKUP_MIME_BY_EXTENSION[rawExtension] ?? "text/html",
      extension: rawExtension,
    };
  }

  if (rawExtension in ARCHIVE_MIME_BY_EXTENSION) {
    return {
      category: "archive",
      mimeType: ARCHIVE_MIME_BY_EXTENSION[rawExtension] ?? "application/zip",
      extension: rawExtension,
    };
  }

  return {
    category: "unsupported",
    mimeType: normalizedMime || "application/octet-stream",
    extension: rawExtension,
  };
}

export function getActionDescriptor(actionId: UkitActionId): UkitActionDescriptor {
  return ACTION_DESCRIPTORS[actionId];
}

export function getAvailableActions(
  files: readonly FileTypeInput[],
): readonly UkitActionId[] {
  if (files.length === 0) {
    return ["qr-generate"];
  }

  const detected = files.map(detectFileType);
  const firstCategory = detected[0]?.category;
  if (
    !firstCategory ||
    firstCategory === "unsupported" ||
    detected.some((item) => item.category === "unsupported")
  ) {
    return [];
  }

  const allSameCategory = detected.every(
    (item) => item.category === firstCategory,
  );
  if (!allSameCategory) {
    return ["zip-compress"];
  }

  switch (firstCategory) {
    case "pdf":
      return files.length >= 2
        ? ["pdf-merge", "zip-compress"]
        : [
            "compress-pdf",
            "protect-pdf",
            "edit-pdf",
            "ghost-redact",
            "proof-seal",
            "organize-pdf",
            "pdf-split",
            "pdf-rotate",
            "pdf-watermark",
            "pdf-to-images",
            "zip-compress",
          ];
    case "image":
      return files.length === 1
        ? [
            "image-compress",
            "image-convert",
            "image-resize-crop",
            "image-strip-exif",
            "images-to-pdf",
            "zip-compress",
          ]
        : ["images-to-pdf", "image-compress", "image-convert", "zip-compress"];
    case "markup":
      return files.length === 1 ? ["markup-to-pdf", "zip-compress"] : ["zip-compress"];
    case "archive":
      return files.length === 1 ? ["zip-extract"] : ["zip-compress"];
  }
}

export function isActionSupportedForFiles(
  actionId: UkitActionId,
  files: readonly FileTypeInput[],
): boolean {
  return getAvailableActions(files).includes(actionId);
}
