import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { at } from './knolo.mjs';

const read = (...p) => readFileSync(at(...p), 'utf8');
const base64 = (filename) => readFileSync(at('evidence', filename)).toString('base64');
const packet = {
  pin: JSON.parse(read('evidence', 'pin.json')).sha256,
  image: base64('guide.v5'),
  recovery: base64('01-recovery.json'),
  privacy: base64('03-privacy.json')
};
const wasm = readFileSync(
  new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))
).toString('base64');
const notices = [
  'Paper Relay, original code and field guide by aetherial048. Made with OpenAI Codex. Apache-2.0.',
  'Knolo Core © 2025 Sam Paniagua. Apache-2.0.',
  'ZXing-C++ and ZXingWasm.cpp are licensed under Apache-2.0. Only the reader is bundled.',
  read('LICENSE'),
  ...['fflate', 'uqr', 'zxing-wasm'].map(
    (name) => name + '\n' + read('node_modules', name, 'LICENSE')
  )
].join('\n\n');
const bundle = await build({
  entryPoints: [at('web/app.mjs')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'inline',
  write: false,
  plugins: [
    {
      name: 'offline-inputs',
      setup(b) {
        b.onResolve({ filter: /^embedded$/ }, () => ({ path: 'embedded', namespace: 'local' }));
        b.onLoad({ filter: /.*/, namespace: 'local' }, () => ({
          contents:
            'export const data=' +
            JSON.stringify(packet) +
            ',notices=' +
            JSON.stringify(notices) +
            ',wasm=' +
            JSON.stringify(wasm)
        }));
      }
    }
  ]
});
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = read('web/index.html')
  .replace('/* STYLE */', () => read('web/style.css'))
  .replace('/* SCRIPT */', () => script);
mkdirSync(at('out'), { recursive: true });
writeFileSync(at('out', 'paper-relay.html'), html);
console.log('Built out/paper-relay.html (' + Buffer.byteLength(html) + ' bytes).');
