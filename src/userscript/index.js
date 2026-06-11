import { WatermarkEngine } from '../core/watermarkEngine.js';

var engine = null;
var processingQueue = new Set();
var processedImageCache = new Map();
var debounce = (func, wait) => {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};
var loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});
var canvasToBlob = (canvas, type = "image/png") => new Promise((resolve) => canvas.toBlob(resolve, type));
var isValidGeminiImage = (img) => img.closest("generated-image,.generated-image-container") !== null;
var findGeminiImages = () => [...document.querySelectorAll('img[src*="googleusercontent.com"]')].filter(isValidGeminiImage);
var fetchBlob = (url) => new Promise((resolve, reject) => {
  GM_xmlhttpRequest({
    method: "GET",
    url,
    responseType: "blob",
    onload: (response) => resolve(response.response),
    onerror: reject
  });
});
var replaceWithNormalSize = (src) => {
  return src.replace(/=s\d+(?=[-?#]|$)/, "=s0");
};
var shortenUrlForLog = (src) => {
  try {
    const url = new URL(src);
    const id = url.pathname.split("/").pop().split(/[=?#]/)[0];
    return id.length > 13 ? `${id.slice(0, 5)}...${id.slice(-5)}` : id;
  } catch (e) {
    return src.length > 13 ? `${src.slice(0, 5)}...${src.slice(-5)}` : src;
  }
};

async function processImage(imgElement) {
  console.log(`[Gemini Watermark Remover] Processing image via find: ${shortenUrlForLog(imgElement.src)}`)
  if (!engine || processingQueue.has(imgElement)) return;
  processingQueue.add(imgElement);
  imgElement.dataset.watermarkProcessed = "processing";
  const originalSrc = imgElement.src;
  const normalizedUrl = replaceWithNormalSize(originalSrc);

  try {
    let processedBlob;

    if (processedImageCache.has(normalizedUrl)) {
      processedBlob = await processedImageCache.get(normalizedUrl);
    } else {
      imgElement.src = "";
      const task = (async () => {
        const normalSizeBlob = await fetchBlob(normalizedUrl);
        const normalSizeBlobUrl = URL.createObjectURL(normalSizeBlob);
        const normalSizeImg = await loadImage(normalSizeBlobUrl);
        const processedCanvas = await engine.removeWatermarkFromImage(normalSizeImg);
        const blob = await canvasToBlob(processedCanvas);
        URL.revokeObjectURL(normalSizeBlobUrl);
        return blob;
      })();

      processedImageCache.set(normalizedUrl, task);

      try {
          processedBlob = await task;
      } catch (e) {
          processedImageCache.delete(normalizedUrl);
          throw e;
      }
    }
    const processedBlobUrl = URL.createObjectURL(processedBlob);

    imgElement.src = processedBlobUrl;
    imgElement.dataset.watermarkProcessed = "true";
  } catch (error) {
    console.warn("[Gemini Watermark Remover] Failed to process image, will retry on next scan:", error);
    imgElement.src = originalSrc;
    delete imgElement.dataset.watermarkProcessed;
    processedImageCache.delete(normalizedUrl);
  } finally {
    processingQueue.delete(imgElement);
  }
}
var processAllImages = () => {
  const images = findGeminiImages();
  if (images.length === 0) return;
  images.forEach(processImage);
};
var setupMutationObserver = () => {
  new MutationObserver(debounce(processAllImages, 100)).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      processAllImages();
    }
  });
  window.addEventListener("focus", processAllImages);
};
async function processImageBlob(blob) {
  try {
    const blobUrl = URL.createObjectURL(blob);
    const img = await loadImage(blobUrl);
    const canvas = await engine.removeWatermarkFromImage(img);
    URL.revokeObjectURL(blobUrl);
    return await canvasToBlob(canvas);
  } catch (error) {
    console.error("[Gemini Watermark Remover] processImageBlob error:", error);
    throw error;
  }
}
var GEMINI_URL_PATTERN = /^https:\/\/lh3\.googleusercontent\.com\/(?:rd-)?gg(?:-dl)?\/.+=s(?!0-d\?).*/;
var { fetch: origFetch } = unsafeWindow;
unsafeWindow.fetch = async (...args) => {
  const url = typeof args[0] === "string" ? args[0] : args[0]?.url;
  if (GEMINI_URL_PATTERN.test(url)) {
    const origUrl = replaceWithNormalSize(url);

    if (processedImageCache.has(origUrl)) {
      try {
          const blob = await processedImageCache.get(origUrl);
          return new Response(blob, { status: 200, statusText: "OK" });
      } catch (e) {
          processedImageCache.delete(origUrl);
      }
    }

    if (typeof args[0] === "string") args[0] = origUrl;
    else if (args[0]?.url) args[0].url = origUrl;

    const response = await origFetch(...args);

    if (!engine || !response.ok) return response;

    try {
      const task = (async () => {
           const blob = await response.clone().blob();
           return processImageBlob(blob);
      })();

      processedImageCache.set(origUrl, task);
      const processedBlob = await task;
      
      console.log(`[Gemini Watermark Remover] Processed image via fetch: ${shortenUrlForLog(origUrl)}`);

      return new Response(processedBlob, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers
      });
      
    } catch (error) {
      console.warn("[Gemini Watermark Remover] Processing failed, will retry on next request:", error);
      processedImageCache.delete(origUrl);
      return response;
    }
  }
  return origFetch(...args);
};
(async function init() {
  try {
    console.log("[Gemini Watermark Remover] Initializing...");
    engine = await WatermarkEngine.create();
    processAllImages();
    setupMutationObserver();
    console.log("[Gemini Watermark Remover] Ready");
  } catch (error) {
    console.error("[Gemini Watermark Remover] Initialization failed:", error);
  }
})();
