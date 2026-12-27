import { encode } from 'uqr';

export function symbol(text) {
  // Same dimensions on every tile, with a four-module white quiet zone.
  return encode(text, { border: 4, ecc: 'M', boostEcc: false });
}

export function raster(symbol, scale = 5) {
  const width = symbol.size * scale;
  const data = new Uint8ClampedArray(width * width * 4);
  data.fill(255);
  for (let y = 0; y < width; y++) {
    const row = symbol.data[Math.floor(y / scale)];
    for (let x = 0; x < width; x++) {
      if (row[Math.floor(x / scale)]) {
        const i = (y * width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  }
  return { data, width, height: width };
}
