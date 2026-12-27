import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

// The caller supplies local WebAssembly bytes. Never rely on a CDN.
export function configureReader(binary) {
  prepareZXingModule({ overrides: { wasmBinary: binary } });
}

export async function scan(input) {
  const reads = await readBarcodes(input, {
    formats: ['QRCode'],
    maxNumberOfSymbols: 32,
    tryHarder: true,
    tryRotate: true,
    tryInvert: false,
    tryDownscale: true
  });
  return reads.filter((x) => x.isValid && x.text.startsWith('PR1.')).map((x) => x.text);
}
