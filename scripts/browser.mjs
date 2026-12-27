// No server, analytics or web access. Use an already installed Chrome or Chromium.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { at } from './knolo.mjs';
const out = (file) => at('out', file);
const source = (file) => at('evidence', file);
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
  headless: true,
  args: ['--disable-background-networking']
});
try {
  const ctx = await browser.newContext({
    offline: true,
    locale: 'en-US',
    acceptDownloads: true,
    viewport: { width: 1380, height: 964 }
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8500);
  const problems = [];
  page.on('request', (r) => {
    if (/^https?:/i.test(r.url())) problems.push(r.url());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (e) => {
    if (e.type() === 'error') problems.push(e.text());
  });
  const click = (selector) => page.click('#' + selector);
  const ok = () => page.waitForSelector('#inspect');
  const has = async (part) => {
    await page.waitForFunction((s) => document.querySelector('#panel').innerText.includes(s), part);
  };
  const save = async (key, file) => {
    const [d] = await Promise.all([page.waitForEvent('download'), click(key)]);
    await d.saveAs(out(file));
  };
  const pdf = async (file) => {
    await page.evaluate(() => {
      window.print = () => {};
    });
    await click('print');
    await page.pdf({ path: out(file), preferCSSPageSize: true, printBackground: true });
  };
  await page.goto(pathToFileURL(out('paper-relay.html')).href + '#en');
  await ok();
  await has('Tile 06 recovered');
  await page.screenshot({ path: out('desktop.png'), fullPage: true });
  await click('two');
  await has('Need 1 more tile');
  assert.equal(await page.locator('#inspect').count(), 0);
  await click('mix');
  await has('Different sheets detected');
  await click('tile-1');
  await has('All data tiles intact');
  await click('tile-12');
  await has('R missing');
  await click('reset');
  await ok();
  await save('photo', 'sheet.png');
  await pdf('sheet.pdf');
  await click('lang');
  await ok();
  await pdf('sheet-zh.pdf');
  await save('photo', 'sheet-zh.png');
  await click('tile-6');
  await has('已恢复第 06 格');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: out('phone.png'), fullPage: true });
  assert.equal(
    await page
      .locator('#jump')
      .innerText()
      .then((t) => t.includes('06')),
    true
  );
  for (const width of [320, 360, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 865 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow at ' + width
    );
  }
  await click('lang');
  await ok();
  await click('scan');
  await page.setInputFiles('#photos', out('sheet.png'));
  await ok();
  await has('All data tiles intact');
  await page.setInputFiles('#photos', out('sheet-zh.png'));
  await page.waitForFunction(() =>
    document.querySelector('#feedback')?.textContent.includes('Duplicate')
  );
  await page.locator('#pinDetails summary').click();
  await page.fill('#pin', '0'.repeat(64));
  await click('applyPin');
  await has('differs from the supplied pin');
  assert.equal(await page.locator('#inspect').count(), 0);
  await page.fill('#pin', JSON.parse(readFileSync(source('pin.json'))).sha256);
  await click('applyPin');
  await has('Supplied pin matched');
  await click('inspect');
  for (const [button, name, original] of [
    ['saveImage', 'from-scan.v5', 'guide.v5'],
    ['saveReceipt', 'from-scan.json', '01-recovery.json'],
    ['saveCite', 'from-scan.cite.json', '01-recovery.cite.json']
  ]) {
    await save(button, name);
    assert.deepEqual(readFileSync(out(name)), readFileSync(source(original)));
  }
  await page.keyboard.press('Escape');
  await click('make');
  await page.setInputFiles('#imageFile', source('guide.v5'));
  await page.setInputFiles('#bundleFile', source('03-privacy.json'));
  await page.check('#public');
  await click('generate');
  await has('public copy');
  await save('photo', 'alternate.png');
  await click('scan');
  await ok();
  await page.setInputFiles('#photos', out('alternate.png'));
  await page.waitForFunction(() =>
    document.querySelector('#feedback')?.textContent.includes('different sheets')
  );
  // A mixed upload is refused as a whole. Existing scans remain unchanged.
  await has('missing tile');
  await click('clear');
  await page.setInputFiles('#photos', out('alternate.png'));
  await has('public copy');
  await click('help');
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  assert.deepEqual(problems, []);
  console.log(
    'Chrome offline: demo, sender, scanner, mixed sheets, external pin, 3 exact downloads, EN/中文 and 6 viewport widths passed. No HTTP requests.'
  );
} finally {
  await browser.close();
}
