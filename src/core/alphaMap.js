export function calculateAlphaMap(bgCaptureImageData) {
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
