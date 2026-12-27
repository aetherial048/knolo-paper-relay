import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { zlibSync } from 'fflate';
import { PNG } from 'pngjs';
import {
  framePair,
  assemble,
  splitWire,
  parseTile,
  collect,
  MAX_RAW,
  BLOCK,
  MAX_DATA
} from '../src/transfer.mjs';
import { replay } from '../src/proof.mjs';
import { symbol, raster } from '../src/symbols.mjs';
import { configureReader, scan } from '../src/scan.mjs';

const fixture = (name) =>
  new Uint8Array(readFileSync(new URL('../evidence/' + name, import.meta.url)));
const image = fixture('guide.v5'),
  receipt = fixture('01-recovery.json');
const { tiles, count } = await framePair(image, receipt);
const other = await framePair(image, fixture('03-privacy.json'));
const pin = JSON.parse(new TextDecoder().decode(fixture('pin.json')));
const code = (expected) => (error) => error?.code === expected;
configureReader(readFileSync(new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))));

test('all twelve single erasures survive real image encoding, decoding and replay', async () => {
  assert.equal(count, 11);
  const read = [];
  for (const tile of tiles) {
    const m = symbol(tile);
    const { width, height, data } = raster(m, 4);
    // Rotate 180 degrees, then encode the image. Decoding has no access to the text.
    const pixels = Buffer.from(data);
    for (let i = 0; i < (width * height) / 2; i++) {
      const j = width * height - i - 1;
      const tmp = pixels.readUInt32BE(4 * i);
      pixels.writeUInt32BE(pixels.readUInt32BE(4 * j), 4 * i);
      pixels.writeUInt32BE(tmp, 4 * j);
    }
    const decoded = await scan(PNG.sync.write({ width, height, data: pixels }));
    assert.deepEqual(decoded, [tile]);
    read.push(decoded[0]);
  }
  for (let i = 0; i < read.length; i++) {
    const subset = read.filter((_, j) => i !== j).reverse();
    const packet = await assemble([...subset, subset[0]]);
    assert.equal(packet.recovered, i === count ? null : i + 1);
    assert.deepEqual(packet.image, image);
    assert.deepEqual(packet.receipt, receipt);
    const proof = await replay(packet.image, packet.receipt, pin.sha256);
    assert.equal(proof.report.decision, 'allow');
    assert.equal(proof.report.stateRoot, pin.stateRoot);
    assert.equal(proof.objectCount, 5);
    assert.match(proof.results[0].text, /缺了一格/);
    assert.deepEqual(
      proof.cite,
      JSON.parse(new TextDecoder().decode(fixture('01-recovery.cite.json')))
    );
  }
});

test('all 66 two-tile omissions remain incomplete, even with repeats', async () => {
  let cases = 0;
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      const kept = tiles.filter((_, n) => n !== i && n !== j);
      assert(!collect([...kept, ...kept]).ready);
      await assert.rejects(assemble(kept), code('incomplete'));
      cases++;
    }
  }
  assert.equal(cases, 66);
});

test('different searches on the same image remain separate transfers', async () => {
  const a = await assemble(tiles),
    b = await assemble(other.tiles);
  assert.deepEqual(a.image, b.image);
  assert.notEqual(a.id, b.id);
  assert.match((await replay(b.image, b.receipt)).results[0].text, /公开副本/);
  await assert.rejects(assemble([...tiles.slice(1), other.tiles[0]]), code('mixed'));
});

function change(text) {
  const [magic, digest, length, index, data] = text.split('.');
  return [magic, digest, length, index, (data[0] === 'A' ? 'B' : 'A') + data.slice(1)].join('.');
}
test('corrupt payloads, padding, spares and incompatible repeats never pass', async () => {
  await assert.rejects(assemble([...tiles, change(tiles[0])]), code('conflict'));
  await assert.rejects(assemble([change(tiles[0]), ...tiles.slice(1, -1)]), code('changed'));
  await assert.rejects(assemble([...tiles.slice(0, -1), change(tiles.at(-1))]), code('parity'));
  const short = await splitWire(Uint8Array.of(1, 2));
  const fields = short.tiles[0].split('.');
  const data = Buffer.from(fields[4], 'base64');
  data[2] = 42;
  fields[4] = data.toString('base64');
  await assert.rejects(assemble([fields.join('.')]), code('padding'));
});

test('strict tile syntax, range checks and size limits', async () => {
  for (const bad of [
    null,
    '',
    tiles[0] + '\n',
    tiles[0].replace('.1.', '.0.'),
    tiles[0].replace('.1.', '.12.'),
    tiles[0].replace('PR1.', 'PR2.'),
    tiles[0].slice(0, -4)
  ]) {
    assert.throws(() => parseTile(bad), code('tile'));
  }
  await assert.rejects(assemble([]), code('empty'));
  await assert.rejects(framePair(new Uint8Array(MAX_RAW), receipt), code('size'));
  await assert.rejects(splitWire(new Uint8Array(MAX_DATA * BLOCK + 1)), code('capacity'));
  const tooLarge = await splitWire(zlibSync(new Uint8Array(MAX_RAW + 1)));
  await assert.rejects(assemble(tooLarge.tiles), code('size'));
  const wrongSize = await splitWire(zlibSync(Uint8Array.of(0, 0, 0, 1, 0, 0, 0, 1, 97, 98, 99)));
  await assert.rejects(assemble(wrongSize.tiles), code('length'));
  const invalid = await splitWire(Uint8Array.of(9, 8, 7, 6));
  await assert.rejects(assemble(invalid.tiles), code('compressed'));
});

test('a complete transport is insufficient when the query or the independent pin differs', async () => {
  const obj = JSON.parse(new TextDecoder().decode(receipt));
  const bytes = () => new TextEncoder().encode(JSON.stringify(obj));
  obj.receipt.queryResult.plan.textQuery.terms[0].text = 'replay';
  const packet = await assemble((await framePair(image, bytes())).tiles);
  await assert.rejects(replay(packet.image, packet.receipt), code('replay'));
  await assert.rejects(replay(image, receipt, '0'.repeat(64)), code('pin'));
  await assert.rejects(replay(image, receipt, '1234'), code('pin-format'));
  const modified = image.slice();
  modified[modified.length - 1] ^= 1;
  await assert.rejects(replay(modified, receipt), code('replay'));
  assert.equal((await replay(image, receipt)).pinned, false);
  assert.equal((await replay(image, receipt, pin.sha256)).pinned, true);
});

test('non-query, unredacted and malformed input stays out of the print flow', async () => {
  const obj = JSON.parse(new TextDecoder().decode(receipt));
  const bytes = () => new TextEncoder().encode(JSON.stringify(obj));
  obj.receipt.caller = 'local';
  await assert.rejects(replay(image, bytes()), code('redact'));
  delete obj.receipt.caller;
  obj.redacted = null;
  await assert.rejects(replay(image, bytes()), code('redact'));
  obj.type = 'knolo-mcp-evidence-receipt-v1';
  await assert.rejects(replay(image, bytes()), code('type'));
  await assert.rejects(replay(image, Uint8Array.of(255)), code('json'));
});
