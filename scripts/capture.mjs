import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  existsSync,
  readdirSync
} from 'node:fs';
import { at, withServer, workspace } from './knolo.mjs';

const save = process.argv.includes('--record');
const { home, cli, box, options } = workspace();
const file = (...parts) => join(home, ...parts);
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const emit = (path, obj) =>
  writeFileSync(path, JSON.stringify(obj, null, 2) + '\n', { flag: 'wx' });
const boxConfig = file('box.config.json');
const mcpConfig = file('desk.json');
const dest = save ? at('evidence') : file('fresh');
assert(!existsSync(dest), 'Choose a new destination. Existing evidence is never overwritten.');
mkdirSync(dest);
const inside = (name) => join(dest, name);
const skills = ['01-recovery', '02-mixing', '03-privacy', '04-replay', '05-print'];
// Copy only the five published UTF-8 texts. No directory scan of the project.
for (const id of skills) {
  mkdirSync(file('skills', id), { recursive: true });
  const source = readFileSync(at('guide', id, 'SKILL.md'), 'utf8').replaceAll('\r\n', '\n');
  writeFileSync(file('skills', id, 'SKILL.md'), source);
}
mkdirSync(file('managed'));
mkdirSync(file('audit'));
box(
  'init',
  '--config',
  boxConfig,
  '--skills',
  file('skills'),
  '--managed-skills',
  file('managed'),
  '--agent',
  'paper-relay'
);
box('build', '--config', boxConfig);
box('export', '--config', boxConfig, '--out', file('published'), '--license', 'Apache-2.0');
const image = inside('guide.v5');
copyFileSync(file('published', 'skills.v5'), image);
assert.deepEqual(readFileSync(image), readFileSync(file('.knolo', 'box', 'skills.v5')));
const { sha256, stateRoot } = read(file('.knolo', 'box', 'pins.json')).scopes.skills;
emit(inside('pin.json'), { sha256, stateRoot });
assert.deepEqual(
  readdirSync(file('published')).filter((f) => f.endsWith('.v5')),
  ['skills.v5']
);
cli('verify', image);
cli(
  'mount',
  'add',
  'sha256:' + sha256,
  '--path',
  image,
  '--policy',
  file('.knolo', 'box', 'policy.json'),
  '--config',
  mcpConfig,
  '--id',
  'field-guide',
  '--agent',
  'print-room',
  '--audit-dir',
  file('audit')
);

await withServer(options, mcpConfig, async (call) => {
  for (const [query, id] of [
    ['missing tile', '01-recovery'],
    ['public copy', '03-privacy']
  ]) {
    const { hits, receipts } = await call('knolo_search', { query, imageIds: ['field-guide'] });
    assert.equal(hits.length, 1, 'Expected one result for ' + query);
    assert.equal(receipts.length, 1);
    const { imageId, objectId, stateRoot: hitRoot } = hits[0];
    assert.equal(hitRoot, stateRoot);
    const record = await call('knolo_get', { imageId, objectId, stateRoot });
    const [source, locator, , ...body] = record.content.split('\n');
    assert.equal(source, 'source: skills/' + id + '/SKILL.md');
    assert.match(locator, /^locator: lines 1-\d+$/);
    assert.equal(
      body.join('\n').trim(),
      readFileSync(file('skills', id, 'SKILL.md'), 'utf8').trim()
    );
    const { receiptId } = receipts[0];
    assert.match(receiptId, /^qr_[0-9a-f]{24}$/);
    const bundle = inside(id + '.json');
    cli('receipt', 'export', receiptId, '--config', mcpConfig, '--redact', '--out', bundle);
    const receipt = read(bundle);
    assert.equal(receipt.redacted.caller, true);
    assert(!('caller' in receipt.receipt));
    const verified = cli('receipt', 'verify', bundle, '--pack', image);
    const cite = cli('receipt', 'cite', bundle, '--pack', image);
    writeFileSync(inside(id + '.verify.txt'), verified + '\n', { flag: 'wx' });
    emit(inside(id + '.cite.json'), JSON.parse(cite));
    if (!save) {
      const reference = read(at('evidence', id + '.json'));
      assert.deepEqual(receipt.pack, reference.pack);
      assert.deepEqual(receipt.receipt.queryResult, reference.receipt.queryResult);
    }
    console.log(query, objectId, receiptId, '\n' + verified);
  }
});
if (!save) assert.deepEqual(readFileSync(image), readFileSync(at('evidence', 'guide.v5')));
console.log('Image pin', sha256, '\nState root', stateRoot);
console.log(
  save
    ? 'Wrote new evidence.'
    : 'Same image bytes, query results and roots. New capture kept in .scratch/.'
);
