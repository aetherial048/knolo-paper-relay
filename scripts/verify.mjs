import { readFileSync as read, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { at, workspace } from './knolo.mjs';
import { replay } from '../src/proof.mjs';
import { framePair, assemble } from '../src/transfer.mjs';
import { symbol, raster } from '../src/symbols.mjs';
import { configureReader, scan } from '../src/scan.mjs';

const { home, cli } = workspace();
const get = (name) => read(at('evidence', name));
const json = (name) => JSON.parse(get(name));
const pin = json('pin.json');
const image = get('guide.v5');
configureReader(read(new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))));
for (const name of ['01-recovery', '03-privacy']) {
  const raw = get(name + '.json');
  const { tiles, count, id } = await framePair(image, raw);
  // Run a real QR encoder and scanner before handing bytes to the CLI.
  const scans = [];
  for (const text of tiles.slice(1).reverse()) {
    const [decoded] = await scan(raster(symbol(text)));
    assert.equal(decoded, text);
    scans.push(decoded);
  }
  const packet = await assemble(scans);
  assert.equal(packet.recovered, 1);
  assert.deepEqual(packet.image, new Uint8Array(image));
  assert.deepEqual(packet.receipt, new Uint8Array(raw));
  const rebuilt = join(home, name + '.v5'),
    bundle = join(home, name + '.json');
  writeFileSync(rebuilt, packet.image);
  writeFileSync(bundle, packet.receipt);
  const verified = JSON.parse(cli('receipt', 'verify', bundle, '--pack', rebuilt));
  const cited = JSON.parse(cli('receipt', 'cite', bundle, '--pack', rebuilt));
  const local = await replay(packet.image, packet.receipt, pin.sha256);
  assert.equal(local.report.stateRoot, pin.stateRoot);
  assert.deepEqual(local.report, verified);
  assert.deepEqual(local.cite, cited);
  assert.deepEqual(verified, json(name + '.verify.txt'));
  assert.deepEqual(cited, json(name + '.cite.json'));
  console.log(name, id.slice(0, 12), count + ' data tiles + R, discarded #1');
  console.log('knolo receipt verify', JSON.stringify(verified));
  console.log('knolo receipt cite', JSON.stringify(cited));
}
