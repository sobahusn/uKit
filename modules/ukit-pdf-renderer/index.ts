import { requireOptionalNativeModule } from "expo-modules-core";

export interface RenderedPdfPage {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}

interface UkitPdfRendererNativeModule {
  renderPageAsync(
    fileUri: string,
    pageIndex: number,
    targetWidth: number,
  ): Promise<RenderedPdfPage>;
}

const nativeModule =
  requireOptionalNativeModule<UkitPdfRendererNativeModule>("UkitPdfRenderer");

export function isPdfRendererAvailable(): boolean {
  return nativeModule !== null;
}

export async function renderPageAsync(
  fileUri: string,
  pageIndex: number,
  targetWidth = 540,
): Promise<RenderedPdfPage> {
  if (!nativeModule) {
    throw new Error(
      "UkitPdfRenderer native module is unavailable (Expo Go or non-Android runtime). Build an Android development/release APK to render PDF pages.",
    );
  }
  return nativeModule.renderPageAsync(fileUri, pageIndex, targetWidth);
}
