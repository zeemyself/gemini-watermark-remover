import bg_48_default from '../assets/bg_48.png';
import bg_96_default from '../assets/bg_96.png';
import bg_128_default from '../assets/bg_128.png';

import { calculateAlphaMap } from './alphaMap.js';
import { reverseAlphaBlend } from './blendModes.js';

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

export var WatermarkEngine = {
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
