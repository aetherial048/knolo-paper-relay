// Minimal host adapter. Stdout contains one JSON result. Original inputs are read only.
import { readFileSync as read, statSync, mkdirSync, writeFileSync as write } from 'node:fs';
import { join } from 'node:path';
import { configureReader, scan } from '../src/scan.mjs';
import { framePair, collect, assemble, MAX_RAW, need } from '../src/transfer.mjs';
import { replay } from '../src/proof.mjs';
import { pageSVG } from '../web/sheet.mjs';

const [mode, ...args] = process.argv.slice(2);
const usage = 'Use: node scripts/relay.mjs print IMAGE RECEIPT NEW.svg | read FRESH_DIR PHOTO...';
function input(name, cap) {
  const stat = statSync(name);
  need(stat.isFile() && stat.size > 0 && stat.size <= cap, 'file-size');
  return read(name);
}
function save(path, content) {
  write(path, content, { flag: 'wx' });
}
async function run() {
  const pin = process.env.RELAY_IMAGE_SHA256 || '';
  if (mode === 'print' && args.length === 3) {
    const image = input(args[0], MAX_RAW);
    const receipt = input(args[1], MAX_RAW);
    const proof = await replay(image, receipt, pin);
    const packet = await framePair(image, receipt);
    const svg = pageSVG({ ...packet, pin: proof.report.byteSha256 }, false);
    save(args[2], svg);
    return {
      id: packet.id,
      dataTiles: packet.count,
      repairTiles: 1,
      bytes: packet.size,
      cite: proof.cite
    };
  }
  if (mode === 'read' && args.length > 1 && args.length <= 17) {
    configureReader(read(new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))));
    const [dir, ...photos] = args;
    const rows = [];
    for (const photo of photos) rows.push(...(await scan(input(photo, 20_000_000))));
    const tray = collect(rows);
    if (!tray.ready)
      return {
        ok: false,
        reason: 'incomplete',
        missingData: tray.missing,
        repairAvailable: tray.parts.has('R')
      };
    const packet = await assemble(rows);
    const { report, cite, pinned } = await replay(packet.image, packet.receipt, pin);
    // No output at all until transport, toolkit replay and any supplied pin pass.
    mkdirSync(dir);
    save(join(dir, 'image.v5'), packet.image);
    save(join(dir, 'receipt.json'), packet.receipt);
    save(join(dir, 'cite.json'), JSON.stringify(cite, null, 2) + '\n');
    return {
      ok: true,
      id: packet.id,
      recovered: packet.recovered,
      comparedExternalPin: pinned,
      report,
      cite
    };
  }
  throw new Error(usage);
}

try {
  const result = await run();
  console.log(JSON.stringify(result));
  if (result.ok === false) process.exitCode = 2;
} catch (error) {
  console.error(JSON.stringify({ ok: false, reason: error.code ?? error.message }));
  process.exitCode = 1;
}
