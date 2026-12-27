import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const at = (...parts) => join(root, ...parts);
const program = (name) =>
  at(
    'node_modules',
    '@knolo',
    name,
    'bin',
    name === 'cli' ? 'knolo.mjs' : 'knolo-' + name + '.mjs'
  );

// Never use a real agent home, registry account or ambient pack configuration.
export function workspace() {
  mkdirSync(at('.scratch'), { recursive: true });
  const home = mkdtempSync(at('.scratch', 'lab-'));
  const env = {
    HOME: home,
    USERPROFILE: home,
    GROK_HOME: home,
    NO_COLOR: '1',
    TEMP: home,
    TMP: home,
    TMPDIR: home,
    TZ: 'UTC'
  };
  for (const key of ['PATH', 'SystemRoot', 'WINDIR', 'COMSPEC', 'LANG']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const options = { env, cwd: home, windowsHide: true };
  function run(pkg, ...args) {
    return execFileSync(process.execPath, [program(pkg), ...args], {
      ...options,
      encoding: 'utf8',
      timeout: 30_000,
      stdio: ['ignore', 'pipe', 'inherit']
    }).trim();
  }
  const cli = (...args) => run('cli', ...args);
  const box = (...args) => run('box', ...args);
  return { home, cli, box, options };
}

// Use one in-flight MCP request at a time. Notifications have no id.
export async function withServer(options, config, use) {
  const child = spawn(process.execPath, [program('mcp'), '--config', config], {
    ...options,
    stdio: ['pipe', 'pipe', 'inherit']
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let seq = 0;
  const send = (msg) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
  const request = async (method, params) => {
    const id = ++seq;
    send({ id, method, params });
    const timer = setTimeout(() => child.kill(), 30_000);
    try {
      while (true) {
        const line = await lines.next();
        if (line.done) throw new Error('Knolo server stopped during ' + method);
        const msg = JSON.parse(line.value);
        if (msg.id !== id) continue;
        if (msg.error || msg.result?.isError)
          throw new Error(JSON.stringify(msg.error ?? msg.result.content));
        return msg.result;
      }
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    const init = await request('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'paper-relay', version: '1.0.0' }
    });
    if (init.serverInfo?.name !== 'knolo') throw new Error('Expected a Knolo server');
    send({ method: 'notifications/initialized' });
    return await use(
      async (name, args) =>
        (await request('tools/call', { name, arguments: args })).structuredContent
    );
  } finally {
    child.stdin.end();
    if (child.exitCode === null) child.kill();
  }
}
