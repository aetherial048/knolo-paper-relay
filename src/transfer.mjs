// Transport only. The original image and receipt bytes are never re-serialized.
import { zlibSync } from 'fflate';

export const BLOCK = 400;
export const MAX_DATA = 11;
export const MAX_RAW = 128 * 1024;
const MAX_WIRE = BLOCK * MAX_DATA;

export class TransferError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}
export function need(ok, code) {
  if (!ok) throw new TransferError(code);
}
export async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}

function xorInto(out, part) {
  for (let i = 0; i < part.length; i++) out[i] ^= part[i];
  return out;
}
function b64(bytes) {
  return btoa(String.fromCharCode(...bytes));
}

// A tile identifies one compressed envelope, not an author or a trusted source.
export async function splitWire(wire) {
  need(wire.length > 0 && wire.length <= MAX_WIRE, 'capacity');
  const id = await digest(wire);
  const count = Math.ceil(wire.length / BLOCK);
  const header = ['PR1', id, wire.length].join('.');
  const label = (number, bytes) => header + '.' + number + '.' + b64(bytes);
  const tiles = [];
  const spare = new Uint8Array(BLOCK);
  for (let i = 0; i < count; i++) {
    const part = new Uint8Array(BLOCK);
    part.set(wire.subarray(i * BLOCK, (i + 1) * BLOCK));
    xorInto(spare, part);
    tiles.push(label(i + 1, part));
  }
  tiles.push(label('R', spare));
  return { id, size: wire.length, count, tiles };
}

export async function framePair(image, receipt) {
  const length = 8 + image.length + receipt.length;
  need(image.length && receipt.length && length <= MAX_RAW, 'size');
  const raw = new Uint8Array(length);
  const view = new DataView(raw.buffer);
  view.setUint32(0, image.length);
  view.setUint32(4, receipt.length);
  raw.set(image, 8);
  raw.set(receipt, 8 + image.length);
  return splitWire(zlibSync(raw, { level: 9 }));
}

export function parseTile(text) {
  need(typeof text === 'string' && text.length < 640, 'tile');
  const row = /^PR1\.([0-9a-f]{64})\.([1-9]\d{0,3})\.(R|[1-9]\d?)\.([A-Za-z0-9+/]{534}==)$/.exec(
    text
  );
  need(row && row[0] === text, 'tile');
  const [, id, len, key, data] = row;
  const size = Number(len);
  const count = Math.ceil(size / BLOCK);
  need(count <= MAX_DATA && (key === 'R' || Number(key) <= count), 'tile');
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  need(bytes.length === BLOCK && b64(bytes) === data, 'tile');
  return { id, size, count, key, bytes };
}

export function collect(texts) {
  const parts = new Map();
  let first;
  for (const text of texts) {
    const part = parseTile(text);
    first ??= part;
    need(part.id === first.id && part.size === first.size, 'mixed');
    const prior = parts.get(part.key);
    need(!prior || prior.text === text, 'conflict');
    parts.set(part.key, { ...part, text });
  }
  need(first, 'empty');
  const { id, size, count } = first;
  const missing = [];
  for (let n = 1; n <= count; n++) if (!parts.has(String(n))) missing.push(n);
  return { id, size, count, parts, missing, ready: missing.length <= Number(parts.has('R')) };
}

async function unpack(wire) {
  // Bound the decoded bytes even for a highly compressible input.
  const stream = new Blob([wire]).stream().pipeThrough(new DecompressionStream('deflate'));
  const reader = stream.getReader();
  const out = new Uint8Array(MAX_RAW);
  let used = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      need(used + value.length <= MAX_RAW, 'size');
      out.set(value, used);
      used += value.length;
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof TransferError) throw error;
    throw new TransferError('compressed');
  }
  const view = new DataView(out.buffer);
  const a = view.getUint32(0),
    b = view.getUint32(4);
  need(a > 0 && b > 0 && 8 + a + b === used, 'length');
  return { image: out.slice(8, 8 + a), receipt: out.slice(8 + a, used) };
}

export async function assemble(texts) {
  const { id, size, count, parts, missing, ready } = collect(texts);
  need(ready, 'incomplete');
  const padded = new Uint8Array(BLOCK * count);
  const check = new Uint8Array(BLOCK);
  for (const [key, { bytes }] of parts) {
    xorInto(check, bytes);
    if (key !== 'R') padded.set(bytes, (Number(key) - 1) * BLOCK);
  }
  if (missing.length) padded.set(check, (missing[0] - 1) * BLOCK);
  else if (parts.has('R')) need(!check.some(Boolean), 'parity');
  need(!padded.subarray(size).some(Boolean), 'padding');
  const wire = padded.subarray(0, size);
  need((await digest(wire)) === id, 'changed');
  return { ...(await unpack(wire)), id, recovered: missing[0] ?? null };
}
