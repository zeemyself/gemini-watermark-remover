export function reverseAlphaBlend(imageData, alphaMap, startX, startY, wmSize, logoValue) {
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
