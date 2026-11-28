export type FileCategory = "pdf" | "image" | "markup" | "unsupported";

export type UkitActionId =
  | "pdf-merge"
  | "pdf-split"
  | "pdf-rotate"
  | "pdf-to-images"
  | "images-to-pdf"
  | "image-compress"
  | "image-convert"
  | "image-resize-crop"
  | "markup-to-pdf";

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
  readonly category: Exclude<FileCategory, "unsupported">;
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
};

const ACTION_DESCRIPTORS: Readonly<Record<UkitActionId, UkitActionDescriptor>> = {
  "pdf-merge": {
    id: "pdf-merge",
    label: "Merge PDFs",
    description: "Combine multiple PDF documents in order",
    category: "pdf",
    minFiles: 2,
    maxFiles: null,
  },
  "pdf-split": {
    id: "pdf-split",
    label: "Split / Extract",
    description: "Extract selected page ranges into a new PDF",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "pdf-rotate": {
    id: "pdf-rotate",
    label: "Rotate Pages",
    description: "Rotate PDF pages by 90°, 180°, or 270°",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "pdf-to-images": {
    id: "pdf-to-images",
    label: "PDF to Images",
    description: "Render PDF pages as JPG or PNG images",
    category: "pdf",
    minFiles: 1,
    maxFiles: 1,
  },
  "images-to-pdf": {
    id: "images-to-pdf",
    label: "Images to PDF",
    description: "Pack selected images into a PDF document",
    category: "image",
    minFiles: 1,
    maxFiles: null,
  },
  "image-compress": {
    id: "image-compress",
    label: "Compress",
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
  "markup-to-pdf": {
    id: "markup-to-pdf",
    label: "Markup to PDF",
    description: "Render Markdown or HTML into a printable PDF",
    category: "markup",
    minFiles: 1,
    maxFiles: 1,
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
    return [];
  }

  const detected = files.map(detectFileType);
  const firstCategory = detected[0]?.category;
  if (!firstCategory || firstCategory === "unsupported") {
    return [];
  }

  const allSameCategory = detected.every(
    (item) => item.category === firstCategory,
  );
  if (!allSameCategory) {
    return [];
  }

  switch (firstCategory) {
    case "pdf":
      return files.length >= 2
        ? ["pdf-merge"]
        : ["pdf-split", "pdf-rotate", "pdf-to-images"];
    case "image":
      return files.length === 1
        ? ["image-compress", "image-convert", "image-resize-crop", "images-to-pdf"]
        : ["images-to-pdf", "image-compress", "image-convert"];
    case "markup":
      return files.length === 1 ? ["markup-to-pdf"] : [];
  }
}

export function isActionSupportedForFiles(
  actionId: UkitActionId,
  files: readonly FileTypeInput[],
): boolean {
  return getAvailableActions(files).includes(actionId);
}
