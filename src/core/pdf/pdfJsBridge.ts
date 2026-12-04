import { bytesToBase64 } from "../utils/base64";
import { PDFJS_IIFE_SOURCE } from "./pdfjsBundle";

export interface RenderedPdfPage {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}

export interface CanvasRedactionRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface PendingRenderRequest {
  readonly resolve: (page: RenderedPdfPage) => void;
  readonly reject: (err: Error) => void;
  readonly timeoutId: ReturnType<typeof setTimeout>;
  readonly pdfKey: string;
  readonly pdfBytes: Uint8Array;
  readonly pageIndex: number;
  readonly targetWidth: number;
  readonly quality: number;
  readonly redactions?: readonly CanvasRedactionRect[] | undefined;
  readonly retriedCache: boolean;
}

interface WebViewHandle {
  postMessage(message: string): void;
}

let webViewRef: WebViewHandle | null = null;
let isWebViewLoaded = false;
let requestCounter = 0;

let webViewInitError: string | null = null;
const cachedKeysInWebView = new Set<string>();
const pendingRequests = new Map<string, PendingRenderRequest>();
const queuedPayloads: string[] = [];

function dispatchOrQueue(payload: string): void {
  if (webViewRef !== null && isWebViewLoaded) {
    webViewRef.postMessage(payload);
  } else {
    queuedPayloads.push(payload);
  }
}

export function registerPdfWebViewRef(ref: WebViewHandle | null): void {
  webViewRef = ref;
  if (ref === null) {
    isWebViewLoaded = false;
    webViewInitError = null;
    cachedKeysInWebView.clear();
  }
}

/**
 * Releases cached `PDFDocumentProxy` memory in the hidden WebView once a
 * multi-page PDF operation completes.
 */
export function evictPdfFromWebViewCache(pdfKey: string): void {
  cachedKeysInWebView.delete(pdfKey);
  if (webViewRef !== null && isWebViewLoaded) {
    webViewRef.postMessage(JSON.stringify({ type: "evict", pdfKey }));
  }
}

export function markPdfWebViewLoaded(): void {
  isWebViewLoaded = true;
  if (webViewRef === null) return;
  while (queuedPayloads.length > 0) {
    const payload = queuedPayloads.shift();
    if (payload !== undefined) {
      webViewRef.postMessage(payload);
    }
  }
}

function sendRenderPayload(
  requestId: string,
  pdfKey: string,
  pdfBytes: Uint8Array,
  pageIndex: number,
  targetWidth: number,
  quality: number,
  forceIncludeBytes: boolean,
  redactions?: readonly CanvasRedactionRect[],
): void {
  const needsBytes = forceIncludeBytes || !cachedKeysInWebView.has(pdfKey);
  const base64Pdf = needsBytes ? bytesToBase64(pdfBytes) : null;
  if (needsBytes) {
    cachedKeysInWebView.add(pdfKey);
  }
  dispatchOrQueue(
    JSON.stringify({
      type: "render",
      requestId,
      pdfKey,
      base64Pdf,
      pageIndex,
      targetWidth,
      quality,
      redactions,
    }),
  );
}

export function handlePdfWebViewMessage(rawData: string): void {
  let msg: {
    type?: string;
    requestId?: string;
    uri?: string;
    width?: number;
    height?: number;
    error?: string;
    code?: string;
  };
  try {
    msg = JSON.parse(rawData) as typeof msg;
  } catch {
    return;
  }

  if (msg.type === "ready") {
    markPdfWebViewLoaded();
    return;
  }

  if (msg.type === "init-error") {
    webViewInitError = msg.error || "Failed to initialize pdf.js in WebView.";
    for (const [id, req] of pendingRequests.entries()) {
      clearTimeout(req.timeoutId);
      pendingRequests.delete(id);
      req.reject(new Error(webViewInitError));
    }
    return;
  }

  const requestId = msg.requestId;
  if (!requestId) return;

  const pending = pendingRequests.get(requestId);
  if (!pending) return;

  if (
    msg.type === "error" &&
    msg.code === "ERR_PDF_NOT_CACHED" &&
    !pending.retriedCache
  ) {
    cachedKeysInWebView.delete(pending.pdfKey);
    pendingRequests.set(requestId, { ...pending, retriedCache: true });
    sendRenderPayload(
      requestId,
      pending.pdfKey,
      pending.pdfBytes,
      pending.pageIndex,
      pending.targetWidth,
      pending.quality,
      true,
      pending.redactions,
    );
    return;
  }

  clearTimeout(pending.timeoutId);
  pendingRequests.delete(requestId);

  if (
    msg.type === "rendered" &&
    typeof msg.uri === "string" &&
    typeof msg.width === "number" &&
    typeof msg.height === "number"
  ) {
    pending.resolve({
      uri: msg.uri,
      width: msg.width,
      height: msg.height,
    });
  } else {
    pending.reject(
      new Error(msg.error || "WebView pdf.js failed to render PDF page."),
    );
  }
}

export function renderPdfPageViaWebView(
  pdfKey: string,
  pdfBytes: Uint8Array,
  pageIndex: number,
  targetWidth = 540,
  quality = 0.8,
  redactions?: readonly CanvasRedactionRect[],
): Promise<RenderedPdfPage> {
  if (webViewInitError !== null) {
    return Promise.reject(new Error(webViewInitError));
  }
  return new Promise<RenderedPdfPage>((resolve, reject) => {
    requestCounter += 1;
    const requestId = `pdfreq_${requestCounter}`;
    const safeWidth = Math.max(64, Math.round(targetWidth));
    const safeQuality = Math.min(1, Math.max(0.1, quality));

    const timeoutId = setTimeout(() => {
      if (pendingRequests.has(requestId)) {
        pendingRequests.delete(requestId);
        reject(
          new Error(
            `Timed out rendering PDF page ${pageIndex + 1} in WebView.`,
          ),
        );
      }
    }, 30000);

    pendingRequests.set(requestId, {
      resolve,
      reject,
      timeoutId,
      pdfKey,
      pdfBytes,
      pageIndex,
      targetWidth: safeWidth,
      quality: safeQuality,
      redactions,
      retriedCache: false,
    });

    sendRenderPayload(
      requestId,
      pdfKey,
      pdfBytes,
      pageIndex,
      safeWidth,
      safeQuality,
      false,
      redactions,
    );
  });
}

export const PDFJS_WEBVIEW_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body>
  <canvas id="pdf-canvas"></canvas>
  <script>
    (function () {
      if (typeof Promise.withResolvers !== "function") {
        Promise.withResolvers = function () {
          var resolve, reject;
          var promise = new Promise(function (res, rej) {
            resolve = res;
            reject = rej;
          });
          return { promise: promise, resolve: resolve, reject: reject };
        };
      }
      if (typeof Object.hasOwn !== "function") {
        Object.hasOwn = function (obj, prop) {
          return Object.prototype.hasOwnProperty.call(obj, prop);
        };
      }
      window.onerror = function (message) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(
            JSON.stringify({ type: "init-error", error: String(message) })
          );
        }
      };
    })();
  </script>
  <script>${PDFJS_IIFE_SOURCE}</script>
  <script>
    (function () {
      var docCache = Object.create(null);
      var canvas = document.getElementById("pdf-canvas");
      var ctx = canvas.getContext("2d");

      function post(obj) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(obj));
        }
      }

      if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== "function") {
        post({
          type: "init-error",
          error: "pdfjsLib.getDocument is unavailable inside WebView."
        });
        return;
      }

      function base64ToUint8Array(b64) {
        var bin = atob(b64);
        var len = bin.length;
        var bytes = new Uint8Array(len);
        for (var i = 0; i < len; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        return bytes;
      }

      async function getOrLoadDoc(pdfKey, base64Pdf) {
        if (docCache[pdfKey]) {
          return docCache[pdfKey];
        }
        if (!base64Pdf) {
          var err = new Error("PDF document not cached in WebView");
          err.code = "ERR_PDF_NOT_CACHED";
          throw err;
        }
        var data = base64ToUint8Array(base64Pdf);
        var loadingTask = window.pdfjsLib.getDocument({
          data: data,
          disableWorker: true,
          disableAutoFetch: true,
          disableStream: true
        });
        var doc = await loadingTask.promise;
        docCache[pdfKey] = doc;
        return doc;
      }

      var chain = Promise.resolve();
      function handleRender(msg) {
        chain = chain.then(async function () {
          try {
            var doc = await getOrLoadDoc(msg.pdfKey, msg.base64Pdf);
            var pageNum = msg.pageIndex + 1;
            if (pageNum < 1 || pageNum > doc.numPages) {
              throw new Error("Page index " + msg.pageIndex + " out of range (1.." + doc.numPages + ")");
            }
            var page = await doc.getPage(pageNum);
            var baseVp = page.getViewport({ scale: 1 });
            var targetWidth = Math.max(64, msg.targetWidth || 540);
            var scale = targetWidth / Math.max(1, baseVp.width);
            var vp = page.getViewport({ scale: scale });
            var w = Math.max(1, Math.round(vp.width));
            var h = Math.max(1, Math.round(vp.height));

            canvas.width = w;
            canvas.height = h;
            ctx.fillStyle = "#FFFFFF";
            ctx.fillRect(0, 0, w, h);

            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            if (Array.isArray(msg.redactions) && msg.redactions.length > 0) {
              ctx.fillStyle = "#000000";
              for (var rIdx = 0; rIdx < msg.redactions.length; rIdx++) {
                var r = msg.redactions[rIdx];
                ctx.fillRect(r.x * w, r.y * h, r.width * w, r.height * h);
              }
            }
            var dataUrl = canvas.toDataURL("image/jpeg", msg.quality || 0.8);
            page.cleanup();
            canvas.width = 0;
            canvas.height = 0;

            post({
              type: "rendered",
              requestId: msg.requestId,
              uri: dataUrl,
              width: w,
              height: h
            });
            dataUrl = "";
          } catch (e) {
            post({
              type: "error",
              requestId: msg.requestId,
              code: e && e.code ? e.code : "ERR_RENDER_FAILED",
              error: e && e.message ? e.message : String(e)
            });
          }
        });
      }

      function onMsg(event) {
        try {
          var raw = typeof event.data === "string" ? event.data : "";
          if (!raw) return;
          var msg = JSON.parse(raw);
          if (msg && msg.type === "render") {
            handleRender(msg);
          } else if (msg && msg.type === "evict" && msg.pdfKey && docCache[msg.pdfKey]) {
            try {
              docCache[msg.pdfKey].destroy();
            } catch (_destroyErr) {}
            delete docCache[msg.pdfKey];
          }
        } catch (_e) {}
      }

      window.addEventListener("message", onMsg);
      document.addEventListener("message", onMsg);
      post({ type: "ready" });
    })();
  </script>
</body>
</html>`;
