// Render both PDFs with Poppler. This is a digital test, not a printer or camera measurement.
import { execFileSync } from 'node:child_process';
import { readFileSync as read } from 'node:fs';
import { PNG } from 'pngjs';
import assert from 'node:assert/strict';
import { at } from './knolo.mjs';
import { configureReader, scan } from '../src/scan.mjs';
import { assemble, collect } from '../src/transfer.mjs';
import { replay } from '../src/proof.mjs';
const out = (name) => at('out', name);
const image = read(at('evidence', 'guide.v5')),
  receipt = read(at('evidence', '01-recovery.json'));
const pin = JSON.parse(read(at('evidence', 'pin.json')));
configureReader(read(new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))));
for (const name of ['sheet', 'sheet-zh']) {
  for (const dpi of [96, 200]) {
    const path = out(name + '-' + dpi);
    execFileSync('pdftoppm', ['-png', '-singlefile', '-r', String(dpi), out(name + '.pdf'), path]);
    const original = read(path + '.png');
    const tiles = await scan(original);
    assert.equal(collect(tiles).parts.size, 12);
    const page = PNG.sync.read(original);
    const check = async (rows, recovered) => {
      const got = await assemble(rows);
      assert.equal(got.recovered, recovered);
      assert.deepEqual(got.image, new Uint8Array(image));
      assert.deepEqual(got.receipt, new Uint8Array(receipt));
      const proof = await replay(got.image, got.receipt, pin.sha256);
      assert.equal(proof.report.stateRoot, pin.stateRoot);
    };
    await check(tiles, null);
    // Mask the data area of the sixth tile on the rendered A4 bitmap.
    const x = Math.floor((page.width * 138) / 210);
    for (
      let y = Math.floor((page.height * 89) / 297);
      y < Math.floor((page.height * 144) / 297);
      y++
    ) {
      const start = (page.width * y + x) * 4;
      page.data.fill(255, start, start + Math.floor((page.width * 60) / 210) * 4);
    }
    const damaged = await scan(PNG.sync.write(page));
    await check(damaged, 6);
    console.log(
      name,
      dpi + ' dpi · full sheet and masked #06 matched both original files and replayed.'
    );
  }
}
