// ==UserScript==
// @name         Gemini NanoBanana Watermark Remover
// @name:zh-CN   Gemini NanoBanana 图片水印移除
// @namespace    https://github.com/zeemyself/gemini-watermark-remover
// @version      0.1.7
// @description  Automatically removes watermarks from Gemini AI generated images
// @description:zh-CN 自动移除 Gemini AI 生成图像中的水印
// @icon         https://www.google.com/s2/favicons?domain=gemini.google.com
// @author       journey-ad
// @license      MIT
// @match        https://gemini.google.com/*
// @connect      googleusercontent.com
// @grant        GM_xmlhttpRequest
// @run-at       document-end
// @updateURL    https://raw.githubusercontent.com/zeemyself/gemini-watermark-remover/refs/heads/main/userscript.user.js
// @downloadURL  https://raw.githubusercontent.com/zeemyself/gemini-watermark-remover/refs/heads/main/userscript.user.js
// ==/UserScript==

(() => {
  // src/core/alphaMap.js
  function calculateAlphaMap(bgCaptureImageData) {
    const { data, width, height } = bgCaptureImageData;
    const alphaMap = new Float32Array(width * height);
    for (let i = 0; i < alphaMap.length; i++) {
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      alphaMap[i] = Math.max(r, g, b) / 255.0;
    }
    return alphaMap;
  }

  // src/core/blendModes.js
  function reverseAlphaBlend(imageData, alphaMap, startX, startY, wmSize, logoValue) {
    const output = new ImageData(
      new Uint8ClampedArray(imageData.data),
      imageData.width,
      imageData.height
    );
    const { data, width } = output;
    for (let row = 0; row < wmSize; row++) {
      for (let col = 0; col < wmSize; col++) {
        const alpha = alphaMap[row * wmSize + col];
        if (alpha < 0.01) continue;
        if (alpha >= 0.999) continue;
        const pixelIndex = ((startY + row) * width + (startX + col)) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const finalValue    = data[pixelIndex + channel];
          const originalValue = (finalValue - alpha * logoValue) / (1 - alpha);
          data[pixelIndex + channel] = Math.round(Math.min(255, Math.max(0, originalValue)));
        }
        data[pixelIndex + 3] = 255;
      }
    }
    return output;
  }

  // src/assets/bg_48.png
  var bg_48_default = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAGVElEQVR4nMVYvXIbNxD+FvKMWInXmd2dK7MTO7sj9QKWS7qy/Ab2o/gNmCp0JyZ9dHaldJcqTHfnSSF1R7kwlYmwKRYA93BHmkrseMcjgzgA++HbH2BBxhhmBiB/RYgo+hkGSFv/ZOY3b94w89u3b6HEL8JEYCYATCAi2JYiQ8xMDADGWsvMbfVagm6ZLxKGPXr0qN/vJ0mSpqn0RzuU//Wu9MoyPqxmtqmXJYwxxpiAQzBF4x8/fiyN4XDYoZLA5LfEhtg0+glMIGZY6wABMMbs4CaiR8brkYIDwGg00uuEMUTQ1MYqPBRRYZjZ+q42nxEsaYiV5VOapkmSSLvX62VZprUyM0DiQACIGLCAESIAEINAAAEOcQdD4a+2FJqmhDd/YEVkMpmEtrU2igCocNHW13swRBQYcl0enxbHpzEhKo0xSZJEgLIsC4Q5HJaJ2Qg7kKBjwMJyCDciBBcw7fjSO4tQapdi5vF43IZ+cnISdh9Y0At2RoZWFNtLsxr8N6CUTgCaHq3g+Pg4TVO1FACSaDLmgMhYC8sEQzCu3/mQjNEMSTvoDs4b+nXny5cvo4lBJpNJmKj9z81VrtNhikCgTsRRfAklmurxeKx9JZIsy548eeITKJgAQwzXJlhDTAwDgrXkxxCD2GfqgEPa4rnBOlApFUC/39fR1CmTyWQwGAQrR8TonMRNjjYpTmPSmUnC8ODgQHqSJDk7O9uNBkCv15tOp4eHh8SQgBICiCGu49YnSUJOiLGJcG2ydmdwnRcvXuwwlpYkSabTaZS1vyimc7R2Se16z58/f/jw4Z5LA8iy7NmzZ8J76CQ25F2UGsEAJjxo5194q0fn9unp6fHx8f5oRCQ1nJ+fbxtA3HAjAmCMCaGuAQWgh4eH0+k0y7LGvPiU3CVXV1fz+by+WQkCJYaImKzL6SEN6uMpjBVMg8FgOp3GfnNPQADqup79MLv59AlWn75E/vAlf20ibmWg0Pn06dPJZNLr9e6nfLu8//Ahv/gFAEdcWEsgZnYpR3uM9KRpOplMGmb6SlLX9Ww2q29WyjH8+SI+pD0GQJIkJycn/8J/I4mWjaQoijzPb25uJJsjmAwqprIsG4/HbVZ2L/1fpCiKoijKqgTRBlCWZcPhcDQafUVfuZfUdb1cLpfL5cePf9Lr16/3zLz/g9T1quNy+F2FiYjSNB0Oh8Ph8HtRtV6vi6JYLpdVVbmb8t3dnSAbjUbRNfmbSlmWeZ6XHytEUQafEo0xR0dHUdjvG2X3Sd/Fb0We56t6BX8l2mTq6BCVnqOjo7Ozs29hRGGlqqrOr40CIKqeiGg8Hn/xcri/rG/XeZ7/evnrjjGbC3V05YC/BSRJ8urVq36/3zX7Hjaq63o+n19fX/upUqe5VxFok7UBtQ+T6XQ6GAz2Vd6Ssizn8/nt7a3ay1ZAYbMN520XkKenpx0B2E2SLOo+FEWxWPwMgMnC3/adejZMYLLS42r7oH4LGodpsVgURdHQuIcURbFYLDYlVKg9sCk5wpWNiHym9pUAEQGG6EAqSxhilRQWi0VZVmrz23yI5cPV1dX5TwsmWGYrb2TW36OJGjdXhryKxEeHvjR2Fgzz+bu6XnVgaHEmXhytEK0W1aUADJPjAL6CtPZv5rsGSvUKtv7r8/zdj+v1uoOUpsxms7qunT6+g1/TvTQCxE6XR2kBqxjyZo6K66gsAXB1fZ3neQdJSvI8X61WpNaMWCFuKNrkGuGGmMm95fhpvPkn/f6lAgAuLy/LstyGpq7r9+8d4rAr443qaln/ehHt1siv3dvt2B/RDpJms5lGE62gEy9az0XGcQCK3DL4DTPr0pPZEjPAZVlusoCSoihWqzpCHy7ODRXhbUTJly9oDr4fKDaV9NZJUrszPOjsI0a/FzfwNt4eHH+BSyICqK7rqqo0u0VRrFYridyN87L3pBYf7qvq3wqc3DMldJmiK06pgi8uLqQjAAorRG+p+zLUxks+z7rOkOzlIUy8yrAcQFVV3a4/ywBPmJsVMcTM3l/h9xDlLga4I1PDGaD7UNBPuCKBleUfy2gd+DOrPWubGHJJyD+L+LCTjEXEgH//2uSxhu1/Xzocy+VSL+2cUhrqLVZ/jTYL0IMtQEklT3/iWCutzUljDDNXVSVHRFWW7SOtccHag6V/AF1/slVRyOkZAAAAAElFTkSuQmCC";

  // src/assets/bg_96.png
  var bg_96_default = "data:image/png;base64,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";

  // src/assets/bg_128.png
  var bg_128_default = "data:image/png;base64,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";

  // src/core/watermarkEngine.js
  const WM_SIZE_SMALL = 48;
  const WM_SIZE_LARGE = 96;
  const WM_MARGINS = [24, 32, 48, 64, 96, 128, 144, 192, 288];
  const LOGO_PIXEL_VALUE = 255;

  let alphaMap48 = null;
  let alphaMap96 = null;
  let alphaMap128 = null;
  let assetsLoaded = false;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload  = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load asset`));
      img.src = src;
    });
  }

  async function loadAssets() {
    if (assetsLoaded) return;
    const [img48, img96, img128] = await Promise.all([
      loadImage(bg_48_default),
      loadImage(bg_96_default),
      bg_128_default ? loadImage(bg_128_default).catch(() => null) : Promise.resolve(null),
    ]);

    if (img48) {
      const ctx48 = createOffscreenContext(WM_SIZE_SMALL, WM_SIZE_SMALL);
      ctx48.drawImage(img48, 0, 0);
      alphaMap48 = calculateAlphaMap(ctx48.getImageData(0, 0, WM_SIZE_SMALL, WM_SIZE_SMALL));
    }

    if (img96) {
      const ctx96 = createOffscreenContext(WM_SIZE_LARGE, WM_SIZE_LARGE);
      ctx96.drawImage(img96, 0, 0);
      alphaMap96 = calculateAlphaMap(ctx96.getImageData(0, 0, WM_SIZE_LARGE, WM_SIZE_LARGE));
    }

    if (img128) {
      const ctx128 = createOffscreenContext(WM_SIZE_LARGE, WM_SIZE_LARGE);
      ctx128.drawImage(img128, 0, 0);
      alphaMap128 = calculateAlphaMap(ctx128.getImageData(0, 0, WM_SIZE_LARGE, WM_SIZE_LARGE));
    }

    assetsLoaded = true;
  }

  function measureCorrelation(imageData, startX, startY, wmSize, alphaMap) {
    const { data, width, height } = imageData;
    if (startX < 0 || startY < 0 || startX + wmSize > width || startY + wmSize > height) {
      return -1;
    }
    const patchValues = [];
    const alphaValues = [];
    for (let row = 0; row < wmSize; row++) {
      for (let col = 0; col < wmSize; col++) {
        const alpha = alphaMap[row * wmSize + col];
        const ix = ((startY + row) * width + (startX + col)) * 4;
        const brightness = (data[ix] + data[ix + 1] + data[ix + 2]) / 3;
        patchValues.push(brightness);
        alphaValues.push(alpha);
      }
    }
    const sorted = [...patchValues].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const deviations = patchValues.map(v => v - median);
    const n = deviations.length;
    let sumD = 0, sumA = 0, sumDD = 0, sumAA = 0, sumDA = 0;
    for (let i = 0; i < n; i++) {
      sumD += deviations[i];
      sumA += alphaValues[i];
      sumDD += deviations[i] * deviations[i];
      sumAA += alphaValues[i] * alphaValues[i];
      sumDA += deviations[i] * alphaValues[i];
    }
    const meanD = sumD / n;
    const meanA = sumA / n;
    const varD = sumDD / n - meanD * meanD;
    const varA = sumAA / n - meanA * meanA;
    if (varD < 0.001 || varA < 0.001) return 0;
    const cov = sumDA / n - meanD * meanA;
    const corr = cov / (Math.sqrt(varD) * Math.sqrt(varA));
    return Math.abs(corr);
  }

  function detectWatermark(imageData) {
    const { width, height } = imageData;
    const configs = [
      [WM_SIZE_SMALL, alphaMap48,  'bg_48 (48px)'],
      [WM_SIZE_LARGE, alphaMap96,  'bg_96 (96px)'],
      [WM_SIZE_LARGE, alphaMap128, 'bg_128 (96px new)'],
    ];
    let best = null;
    let bestScore = 0.3;
    for (const [wmSize, alphaMap, configLabel] of configs) {
      if (!alphaMap) continue;
      for (const margin of WM_MARGINS) {
        const startX = width  - wmSize - margin;
        const startY = height - wmSize - margin;
        if (startX < 0 || startY < 0) continue;
        const score = measureCorrelation(imageData, startX, startY, wmSize, alphaMap);
        console.log(`[Gemini Watermark Remover] Score for ${configLabel} margin=${margin}px: ${score}`);
        if (score > bestScore) {
          bestScore = score;
          best = {
            startX,
            startY,
            wmSize,
            alphaMap,
            label: `${configLabel} margin=${margin}px`,
            score,
          };
        }
      }
    }
    if (best) {
      console.log(`[Gemini Watermark Remover] Best match: ${best.label} (score=${best.score.toFixed(4)})`);
    }
    return best;
  }

  function createOffscreenContext(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width  = w;
    canvas.height = h;
    return canvas.getContext('2d');
  }

  var WatermarkEngine = {
    async create() {
      await loadAssets();
      return this;
    },
    async removeWatermarkFromImage(image) {
      const { width, height } = image;
      const canvas = document.createElement('canvas');
      canvas.width  = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const imageData = ctx.getImageData(0, 0, width, height);
      const result = detectWatermark(imageData);
      if (result === null) {
        console.warn('[Gemini Watermark Remover] Could not detect watermark; image returned as-is.');
        return canvas;
      }
      const { startX, startY, wmSize, alphaMap } = result;
      const cleaned = reverseAlphaBlend(imageData, alphaMap, startX, startY, wmSize, LOGO_PIXEL_VALUE);
      ctx.putImageData(cleaned, 0, 0);
      return canvas;
    }
  };

  // src/userscript/index.js
  var engine = null;
  var processingQueue = /* @__PURE__ */ new Set();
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
  }
  async function processImage(imgElement) {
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

      imgElement.src = processedBlobUrl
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
             // Create another clone before getting the blob for processing
             const blob = await response.clone().blob();
             return processImageBlob(blob);
        })();

        processedImageCache.set(origUrl, task);
        const processedBlob = await task;
        const processedBlobUrl = URL.createObjectURL(processedBlob);
        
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
})();