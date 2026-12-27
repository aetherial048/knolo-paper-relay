import { icon, mark } from './icons.mjs';
import { pageSVG, pngOf } from './sheet.mjs';
import { framePair, collect, assemble, MAX_RAW, need } from '../src/transfer.mjs';
import { replay } from '../src/proof.mjs';
import { configureReader, scan } from '../src/scan.mjs';
import { raster, symbol } from '../src/symbols.mjs';
import { data, notices, wasm } from 'embedded';

const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const pretty = (obj) => JSON.stringify(obj, null, 2);
const num = (n) => String(n).padStart(2, '0');
const short = (hash) => hash.slice(0, 10) + '…' + hash.slice(-6);
const translate = (en, cn) => (zh ? cn : en);
const t = translate;
let zh = location.hash === '#zh' || (location.hash !== '#en' && /^zh/i.test(navigator.language));
let mode = 'demo',
  demo,
  alternate,
  packet,
  mixed = false;
let hidden = new Set([6]),
  scans = [],
  proof,
  received,
  generation = 0,
  toastTimer;
const scannedDemo = new Map();
let suppliedPin = '';
const err = {
  mixed: [
    'These tiles come from different sheets. Clear the tray and scan one sheet at a time.',
    '混入了其他页的码。请清空后每次只扫一张纸。'
  ],
  conflict: [
    'Two different tiles have the same number. Rescan from one original.',
    '同一编号出现不同内容。请重扫同一张原件。'
  ],
  tile: ['A tile is malformed. Retake the photo.', '码的内容不完整，请重新拍摄。'],
  empty: [
    'No Paper Relay code found. Try a closer photo with all four corners visible.',
    '没有识别到本工具的码。请靠近重拍，保留四个角。'
  ],
  size: [
    'Keep the original files under 128 KiB in total, including the eight-byte header.',
    '两份原文件加 8 字节头部合计不能超过 128 KiB。'
  ],
  capacity: [
    'This packet is larger than one page. Choose a smaller public image. The compressed limit is 4,400 bytes.',
    '压缩后超过 4,400 字节，无法放在一页上。请选用更小的公开资料。'
  ],
  pin: [
    'The image differs from the supplied pin. Confirm the correct version with the publisher.',
    '资料与提供的指纹不同。请向发布方确认版本。'
  ],
  'pin-format': [
    'Use the full 64-character hexadecimal image SHA-256.',
    '请填写完整的 64 位十六进制资料 SHA-256。'
  ],
  json: [
    'Select the exported UTF-8 receipt bundle, not the citation.',
    '请选择导出的 UTF-8 回执包，不要选引用文件。'
  ],
  type: ['This tool accepts Knolo query bundles only.', '仅支持 Knolo 查询回执包。'],
  decision: [
    'Only allowed, replayable searches can go on paper.',
    '只接受允许读取、可重放的查询。'
  ],
  redact: [
    'Use knolo receipt export with --redact to remove caller information first.',
    '请先用 knolo receipt export 加 --redact 去除调用者信息。'
  ],
  replay: [
    'Knolo could not replay the receipt against this image. Check that the two original files belong together.',
    'Knolo 无法用这份资料重放回执。请检查原文件是否配对。'
  ],
  file: [
    'Select up to 16 PNG, JPEG or WebP images, each under 20 MB and 30 megapixels.',
    '每次最多选择 16 张 PNG、JPEG 或 WebP 照片，每张不超过 20 MB 和 3000 万像素。'
  ],
  internal: [
    'The data could not be verified. Try a new scan or a different browser.',
    '未通过核验。请重新扫描或更换浏览器。'
  ],
  reader: [
    'This browser could not scan one of the demo symbols. Use a current desktop browser.',
    '浏览器未读到示例码，请使用较新的桌面浏览器。'
  ]
};
const message = (e) =>
  t(
    ...(err[e.code] ??
      (['padding', 'parity', 'compressed', 'length', 'changed'].includes(e.code)
        ? [
            'Tile data failed a consistency check. Clear the tray and rescan the sheet.',
            '数据不一致。请清空后重新扫描。'
          ]
        : err.internal))
  );
const btn = (id, name, label, cls = '') =>
  `<button id="${id}" class="${cls}" type="button">${name ? icon(name) : ''}${label}</button>`;
const on = (id, fn) => {
  if ($(id)) $(id).onclick = fn;
};
const line = (label, value) =>
  `<div class="info-row"><span>${label}</span><strong>${esc(value)}</strong></div>`;

function toast(msg) {
  clearTimeout(toastTimer);
  $('notice').textContent = msg;
  $('notice').hidden = false;
  toastTimer = setTimeout(() => {
    $('notice').hidden = true;
  }, 3500);
}
function save(name, data, type = 'application/octet-stream') {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const anchor = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function openDialog(id, title, content) {
  const modal = $(id);
  modal.innerHTML = `<div class="cardhead"><h2 id="${id}-heading">${title}</h2>
    <button class="flat" aria-label="${t('Close', '关闭')}">${icon('close')}</button></div><div class="body">${content}</div>`;
  modal.setAttribute('aria-labelledby', id + '-heading');
  modal.querySelector('button').onclick = () => modal.close();
  modal.showModal();
  modal.scrollTop = 0;
}
function help() {
  openDialog(
    'guide',
    t('How to use Paper Relay', '如何使用纸上接力'),
    `
    <h3>${t('Try the illustrated sheet', '先试试示例页')}</h3>
    <p>${t('Hide or restore any square. This app reads the QR pixels, rebuilds the two original files and runs Knolo locally. A striped R tile can repair one gap. Ignore it if you have all the numbered tiles.', '点击格子可以模拟缺失或放回。程序读取二维码像素，还原两份原文件并在本机运行 Knolo。条纹 R 格可补一格，编号齐全时可以不扫。')}</p>
    <h3>${t('Move a public record', '传递一份公开记录')}</h3>
    <p>${t('On the sender, choose Make sheet. Use a small public V5 image and an allowed query bundle exported with --redact. Print the page at actual size or save a PNG. The original files must fit within 4,400 compressed bytes.', '在发送端选择“制作”，上传小型公开 V5 资料和用 --redact 导出的已授权查询回执。原尺寸打印或保存 PNG，两份文件压缩后最多 4,400 字节。')}</p>
    <h3>${t('Read it elsewhere', '换一台设备读取')}</h3>
    <p>${t('Copy this HTML file to a second device. Open it offline, choose Scan photos, then load one page photo or individual tiles. A clear PNG is ideal for trying the flow without a printer. Save the reconstructed files to check them with the Knolo CLI.', '把这个 HTML 文件复制到另一台设备，断网打开并选择“读图”。可以上传整页照片，也可以逐格补拍。没有打印机时，可用导出的 PNG 试读。还原后能下载原文件交给 Knolo 命令行复核。')}</p>
    <h3>${t('What the check establishes', '核验的边界')}</h3>
    <p>${t('Replay checks the recorded query and authorization against the supplied bytes. A page can be replaced. Compare a full image pin obtained separately. The check cannot identify the sender or confirm that a claim is true. Caller redaction keeps query terms, policy and all packed content readable.', '重放核对查询和授权是否与所交资料一致。整张纸可能被替换，请用另一渠道获得的完整资料指纹比对。核验不能识别发送者或确认陈述真实。隐藏调用者后，查询词、规则和全包内容仍可读。')}</p>
    <h3>${t('Local processing', '本地处理')}</h3>
    <p>${t('No uploads, login, analytics or external fonts. Close or reload this page to clear the tray. Saved files and printed copies remain. Use a modern browser with WebAssembly and Web Crypto.', '不上传文件，无登录、统计脚本或外部字体。刷新或关闭页面可清空暂存区，已下载和打印的文件仍保留。请使用支持 WebAssembly 和 Web Crypto 的现代浏览器。')}</p>
    <br><details><summary>${t('Credits and licenses', '致谢与许可证')}</summary><pre>${esc(notices)}</pre></details>`
  );
}

function shell() {
  ++generation;
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  document.body.className = zh ? 'zh' : 'en';
  const copy = {
    demo: [
      t('Can you read a torn page?', '缺一格，还能读整页吗？'),
      t(
        'Remove a QR tile and watch Knolo replay the original search offline.',
        '点击任意二维码模拟缺损，查看 Knolo 如何离线重放原始查询。'
      )
    ],
    scan: [
      t('Read a printed sheet', '从照片读回资料'),
      t(
        'Add a whole page or a few squares at a time. Order is up to you.',
        '可上传整页或多次补拍局部，顺序不限。'
      )
    ],
    make: [
      t('Make a portable record', '制作一张可携带的记录'),
      t(
        'Turn a small public Knolo image and a redacted query receipt into a printable sheet.',
        '将小型公开 Knolo 资料和已隐去调用者的查询回执排成一页。'
      )
    ]
  }[mode];
  $('app').innerHTML = `<header class="topbar"><div class="wrap top">
    <div class="brand">${mark}Paper Relay<span>Knolo V5</span></div>
    <nav class="nav" aria-label="${t('Mode', '模式')}">
      ${btn('demo', 'page', t('Try a sheet', '体验'))}
      ${btn('scan', 'scan', t('Scan photos', '读图'))}
      ${btn('make', 'add', t('Make sheet', '制作'))}
    </nav>
    <div class="tools">${btn('help', 'help', '<span>' + t('Guide', '帮助') + '</span>', 'flat')}
    ${btn('lang', 'globe', t('中文', 'EN'), 'lang')}</div>
  </div></header>
  <div class="wrap">
    <div class="intro"><div><h1>${copy[0]}</h1><p>${copy[1]}</p></div>
    <div class="privacy"><i class="dot"></i>${t('Runs on this device', '仅在本机运行')}</div></div>
    <div class="work"><section id="left" class="card"></section>
      <section id="right" class="card"><div id="panel" class="panel" aria-live="polite"></div>
      <details class="pin" id="pinDetails"><summary>${t('Compare a separate image pin', '与独立获得的资料指纹比对')}</summary>
      <p class="note">${t('Use the full image SHA-256 from someone you trust, obtained separately from the sheet.', '请使用从可信来源另行获得的完整资料 SHA-256。')}</p>
      <input id="pin" aria-label="SHA-256" type="text" autocomplete="off" spellcheck="false" placeholder="SHA-256" value="${esc(suppliedPin)}">
      <div class="buttons">${btn('applyPin', 'tick', t('Compare', '比对'))}${btn('clearPin', 'reset', t('Clear pin', '清除指纹'), 'flat')}</div></details></section></div>
    <footer class="foot"><span>Paper Relay 1.0 · Apache-2.0</span>
    <span>${t('Anyone with the sheet can read its contents.', '持有纸张的人可以读取其中的全部内容。')}</span></footer>
  </div>`;
  $('help').setAttribute('aria-label', t('Guide', '帮助'));
  $(mode).setAttribute('aria-current', 'page');
  for (const key of ['make', 'demo', 'scan'])
    on(key, () => {
      if (key !== mode) {
        mode = key;
        shell();
      }
    });
  on('lang', () => {
    zh = !zh;
    shell();
  });
  on('help', help);
  on('applyPin', () => {
    suppliedPin = $('pin')
      .value.trim()
      .replace(/^sha256[:-]/i, '');
    run();
  });
  $('pin').onkeydown = (e) => {
    if (e.key === 'Enter') $('applyPin').click();
  };
  on('clearPin', () => {
    suppliedPin = '';
    $('pin').value = '';
    run();
  });
  if (suppliedPin) $('pinDetails').open = true;
  if (mode === 'scan') scanForm();
  else if (mode === 'make' && !packet) makeForm();
  else drawPage();
  run();
}

function drawPage() {
  const isDemo = mode === 'demo';
  const active = isDemo ? demo : packet;
  $('left').innerHTML = `<div class="cardhead"><h2>${t('Transfer sheet', '传递页')}</h2>
    <span class="count">${active.count} ${t('data', '格数据')} + 1 ${t('repair', '格恢复')}</span></div>
    <div class="desk"><div class="paper">
      <div class="paper-title"><div class="paper-name">${mark}Paper Relay</div>
      <span class="mono">${active.id.slice(0, 12).toUpperCase()}</span></div>
      <div class="tiles" id="tiles"></div>
      <div class="sheet-meta"><span>${isDemo ? t('Field guide', '现场指南') : 'Knolo V5'} · PR1</span>
        <span>R · ${t('Recovery', '恢复码')}</span></div>
    </div>${
      isDemo
        ? `<div class="buttons">${btn('two', null, t('Lose two tiles', '移除两格'))}
    ${btn('mix', 'mix', t('Mix sheets', '混入其他页'))}${btn('reset', 'reset', t('Restore all', '全部还原'), 'flat')}</div>`
        : ''
    }</div>
    <button id="jump" type="button" class="jump"></button>
    <div class="cardfoot"><div class="buttons">${btn('print', 'print', t('Print sheet', '打印整页'), 'primary')}
      ${btn('photo', 'image', t('Save PNG', '保存 PNG'))}</div>
      ${isDemo ? '<span class="note" style="margin:0">' + t('Exports a complete page', '导出完整页') + '</span>' : btn('forget', 'reset', t('Start over', '重新制作'), 'flat')}</div>`;
  const tiles = $('tiles');
  active.tiles.forEach((text, i) => {
    const spare = i === active.count;
    const missing = isDemo && hidden.has(i + 1);
    const swapped = isDemo && mixed && !i;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = [
      'tile',
      spare ? 'spare' : '',
      missing ? 'blank' : '',
      swapped ? 'other' : ''
    ].join(' ');
    const id = spare ? 'R' : num(i + 1);
    button.innerHTML = '<b>' + id + '</b>';
    button.disabled = !isDemo;
    button.id = 'tile-' + (i + 1);
    button.title =
      (missing ? t('Restore tile ', '放回格子 ') : t('Remove tile ', '移除格子 ')) + id;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(missing));
    if (missing)
      button.innerHTML += `<div class="gone">${icon('add')}<small>${t('Missing', '缺失')}</small></div>`;
    else {
      const canvas = document.createElement('canvas');
      const data = raster(symbol(swapped ? alternate.tiles[0] : text), 5);
      canvas.width = canvas.height = data.width;
      canvas.getContext('2d').putImageData(new ImageData(data.data, data.width, data.height), 0, 0);
      canvas.dataset.key = swapped ? 'alternate' : String(i);
      button.append(canvas);
    }
    button.onclick = () => {
      if (swapped) mixed = false;
      else if (missing) hidden.delete(i + 1);
      else hidden.add(i + 1);
      drawPage();
      $(button.id).focus({ preventScroll: true });
      run();
    };
    tiles.append(button);
  });
  on('reset', () => {
    hidden.clear();
    mixed = false;
    drawPage();
    run();
  });
  on('jump', () => $('right').scrollIntoView({ block: 'start' }));
  on('two', () => {
    hidden = new Set([3, 6]);
    mixed = false;
    drawPage();
    run();
  });
  on('mix', () => {
    hidden.clear();
    mixed = true;
    drawPage();
    run();
  });
  on('forget', () => {
    packet = null;
    shell();
  });
  on('print', () => window.print());
  on('photo', async () => {
    try {
      save('paper-relay-' + active.id.slice(0, 10) + '.png', await pngOf(pageSVG(active, zh)));
    } catch {
      toast(t('PNG export failed. Try Print sheet.', 'PNG 导出失败，请尝试打印。'));
    }
  });
  $('stock').innerHTML = '';
}

window.addEventListener('beforeprint', () => {
  const active = mode === 'demo' ? demo : mode === 'make' ? packet : null;
  if (active) $('stock').innerHTML = pageSVG(active, zh);
});
window.addEventListener('afterprint', () => {
  $('stock').innerHTML = '';
});
function updateJump() {
  const jump = $('jump');
  if (!jump) return;
  jump.textContent = $('panel').querySelector('h2')?.textContent ?? '';
  jump.insertAdjacentHTML('beforeend', icon('arrowDown'));
  jump.dataset.state = $('panel').querySelector('.status')?.className.split(' ')[1];
}

function scanForm() {
  $('stock').innerHTML = '';
  $('left').innerHTML = `<div class="form"><h2>${t('Add photos', '添加照片')}</h2>
    <div class="drop" id="drop"><div class="big-icon">${icon('scan')}</div>
    <h3>${t('Drop a sheet or individual tiles here', '拖入整页照片或单个码')}</h3>
    <p>PNG · JPEG · WebP<br>${t('Up to 16 photos at a time', '一次最多 16 张')}</p>
    <label class="file">${icon('image')}${t('Choose photos', '选择照片')}
    <input id="photos" type="file" accept="image/png,image/jpeg,image/webp" multiple></label></div>
    <div class="line"><div class="note" style="margin:0" id="total"></div>
      ${btn('clear', 'reset', t('Clear tray', '清空'), 'flat')}</div>
    <div role="status" class="alert" id="feedback" hidden></div>
    <p class="note">${t('No printer? Save the PNG in Try a sheet and load it here. To fill a gap, add a clearer photo of that square.', '没有打印机也可以试。先在体验页保存 PNG，再在这里选择它。如果缺码，补拍对应的格子即可。')}</p>
    </div>`;
  const update = () => {
    $('total').textContent = scans.length + t(' distinct tiles in the tray', ' 个不同的码');
  };
  update();
  on('clear', () => {
    scans = [];
    $('feedback').hidden = true;
    update();
    run();
  });
  const input = $('photos'),
    drop = $('drop');
  async function load(files) {
    if (!files.length || input.disabled) return;
    const feedback = $('feedback');
    input.disabled = $('clear').disabled = true;
    feedback.hidden = false;
    feedback.textContent = t('Reading QR pixels…', '正在识别二维码…');
    try {
      need(files.length <= 16, 'file');
      let pending = [];
      for (const f of files) {
        need(['image/jpeg', 'image/png', 'image/webp'].includes(f.type) && f.size <= 20e6, 'file');
        const image = await createImageBitmap(f);
        try {
          need(image.width * image.height <= 30e6, 'file');
          const c = document.createElement('canvas');
          c.width = image.width;
          c.height = image.height;
          const ctx = c.getContext('2d');
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(image, 0, 0);
          const found = await scan(ctx.getImageData(0, 0, c.width, c.height));
          pending.push(...found);
          c.width = c.height = 1;
        } finally {
          image.close();
        }
      }
      if (!input.isConnected) return;
      need(pending.length, 'empty');
      const tray = collect(scans.concat(pending));
      const added = tray.parts.size - scans.length;
      scans = Array.from(tray.parts.values(), (p) => p.text);
      feedback.textContent = t(
        'No new tiles. Duplicate photos were ignored.',
        '没有新码，已忽略重复图片。'
      );
      feedback.hidden = added > 0;
      update();
      run();
    } catch (e) {
      feedback.textContent = message(e) + ' ' + t('Tray unchanged.', '暂存内容未改变。');
    } finally {
      input.value = '';
      input.disabled = false;
      if (input.isConnected) $('clear').disabled = false;
    }
  }
  input.onchange = () => load([...input.files]);
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('hover');
  };
  drop.ondragleave = () => drop.classList.remove('hover');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('hover');
    load([...e.dataTransfer.files]);
  };
}

function makeForm() {
  $('stock').innerHTML = '';
  $('left').innerHTML = `<form class="form" id="sender">
    <h2>${t('Choose a public pair', '选择可以公开的文件')}</h2>
    <p>${t('The app will verify the originals before it creates any codes.', '生成二维码前会先核验两个原文件。')}</p>
    <label class="file-zone">${t('1. Knolo V5 image', '1. Knolo V5 资料')}<input id="imageFile" type="file" required></label>
    <label class="file-zone">${t('2. Query receipt exported with --redact', '2. 通过 --redact 导出的查询回执')}<input id="bundleFile" type="file" accept=".json,application/json" required></label>
    <p class="alert">${t('The full pack, search terms, policy and principal travel on paper. Only the caller is redacted.', '纸上会包含整个资料包、检索词、规则和主体。只隐藏调用者。')}</p>
    <label class="consent"><input type="checkbox" id="public" required>
    <span>${t('I checked both files and can share all their contents.', '我已核对两份文件，并且可以公开其中全部内容。')}</span></label>
    <button class="primary" id="generate">${icon('page')}${t('Verify and make sheet', '核验并排版')}</button>
    <p class="note">${t('One page holds up to 4,400 compressed bytes. The two input files plus their header cannot exceed 128 KiB.', '一页最多承载 4,400 字节的压缩数据。原文件和头部合计不能超过 128 KiB。')}</p>
    </form>`;
  $('sender').onsubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const [a, b] = [$('imageFile').files[0], $('bundleFile').files[0]];
    $('generate').disabled = true;
    try {
      need(a.size + b.size + 8 <= MAX_RAW, 'size');
      const image = new Uint8Array(await a.arrayBuffer()),
        receipt = new Uint8Array(await b.arrayBuffer());
      const result = await replay(image, receipt, suppliedPin);
      const built = await framePair(image, receipt);
      if (!form.isConnected) return;
      packet = { ...built, pin: result.report.byteSha256 };
      drawPage();
      run();
    } catch (e) {
      if (form.isConnected) {
        $('generate').disabled = false;
        failure(e);
      }
    }
  };
}

function title(kind, label, heading) {
  return `<div class="status ${kind}">
    <span class="status-mark">${icon(kind === 'idle' ? 'scan' : kind === 'ok' ? 'tick' : 'warn')}</span>
    <div><div class="tag">${label}</div><h2>${esc(heading)}</h2></div></div>`;
}
function bars(tray) {
  let cells = '';
  for (let i = 1; i <= tray.count; i++)
    cells += '<span class="bar ' + (tray.parts.has(String(i)) ? 'read' : 'lost') + '"></span>';
  const spare = tray.parts.has('R');
  cells += '<span class="bar ' + (spare ? 'repair' : 'lost') + '"></span>';
  return `<div class="track" aria-hidden="true">${cells}</div><div class="bar-label">
    <span>${tray.count - tray.missing.length} / ${tray.count} ${t('data tiles read', '格数据已读')}</span>
    <span>${spare ? t('R available', '恢复码可用') : t('R missing', '缺恢复码')}</span></div>`;
}

function failure(e) {
  proof = null;
  received = null;
  $('panel').innerHTML =
    title(
      'fail',
      t('Verification stopped', '已停止核验'),
      e.code === 'mixed'
        ? t('Different sheets detected', '检测到混页')
        : t('Check the input', '请检查输入')
    ) +
    '<p class="why">' +
    esc(message(e)) +
    '</p>' +
    (mode === 'demo' && mixed
      ? '<p class="note">' +
        t(
          'The red tile is from another real search on the same image. Select it again to put the original back.',
          '红色格子来自同一资料的另一次真实查询。再次点击它就能放回原件。'
        ) +
        '</p>'
      : '');
}
function idle() {
  $('panel').innerHTML =
    title(
      'idle',
      t('Ready', '准备就绪'),
      mode === 'scan' ? t('Waiting for tiles', '等待扫描') : t('How it works', '工作原理')
    ) +
    `<p>${t('The numbered squares hold the exact image and receipt bytes. R is a spare. One page is one transfer.', '编号格子保存原始资料和回执的字节。R 是恢复码，每页是独立的一次传递。')}</p>
    <div class="answer"><h3>${t('A local check', '全程本地核验')}</h3><p>${t('First check that every piece belongs together. Then reconstruct the pair, replay the query and compare the resulting citation.', '先核对所有格子是否属于同一页，接着还原两个文件，再重放查询并核对引用。')}</p></div>
    <p class="tip">${icon('flag')}${t('Check a separately sourced image pin to identify the expected edition.', '请另行获取资料指纹，确认是否为所需版本。')}</p>`;
}
function success(tray) {
  const { report, plan, results } = proof;
  const query =
    plan.textQuery?.terms?.map((x) => x.text).join(' ') || plan.search || plan.kind || 'V5';
  const sample = results[0];
  const isGuide = report.byteSha256 === demo.pin;
  const groups = sample?.text?.split(/\r?\n\r?\n/);
  const source = isGuide ? groups?.[0]?.split('\n')[0].replace('source: ', '') : sample?.id;
  const passage = isGuide ? groups?.[zh ? 3 : 2] : sample?.text?.slice(0, 430);
  const recovered = received.recovered;
  const headline = recovered
    ? t('Tile ' + num(recovered) + ' recovered', '已恢复第 ' + num(recovered) + ' 格')
    : mode === 'make'
      ? t('Ready to print', '已完成排版')
      : t('All data tiles intact', '数据码已集齐');
  $('panel').innerHTML =
    title('ok', t('Query replay verified', '查询重放通过'), headline) +
    bars(tray) +
    `<div class="answer"><div class="query"><span class="eyebrow">${t('Query', '查询词')}</span>
      <code>${esc(query)}</code></div>
      <p>${esc(passage || (sample ? t('Binary result. See the original V5 file.', '非文本结果，请查看原始资料。') : t('No matching passages.', '没有命中段落。')))}</p>
      ${source ? '<div class="trace">' + esc(source) + '</div>' : ''}</div>` +
    line(t('Image pin', '资料指纹'), short(report.byteSha256)) +
    line(t('Knolo authorization', 'Knolo 授权'), t('Allowed', '允许') + ' · ' + report.principal) +
    line(
      t('Compared pin', '指纹比对'),
      suppliedPin
        ? t('Supplied pin matched', '与输入指纹一致')
        : isGuide
          ? t('Bundled guide matched', '与内置指南一致')
          : t('No external pin', '未提供独立指纹')
    ) +
    `<div class="actions">${btn('inspect', 'eye', t('Receipt & files', '回执与文件'), 'primary')}
      ${btn('copy', 'copy', t('Copy citation', '复制引用'))}</div>
      <p class="note">${t('Replay confirms what this image returned. Check the facts and the publisher separately.', '重放核对的是这份资料返回的内容。事实和发布者身份仍需另行确认。')}</p>`;
  on('inspect', inspect);
  on('copy', async () => {
    try {
      await navigator.clipboard.writeText(pretty(proof.cite));
      toast(t('Citation copied', '引用已复制'));
    } catch {
      inspect();
    }
  });
}

function inspect() {
  const item = proof,
    pair = received;
  openDialog(
    'details',
    t('Receipt & files', '回执与文件'),
    `<h3>${t('Original bytes', '原始文件')}</h3>
    <p>${t('Save both files for independent replay using the Knolo CLI.', '保存两个文件，可用 Knolo 命令行独立重放。')}</p>
    <div class="actions">${btn('saveImage', 'download', 'image.v5')}${btn('saveReceipt', 'download', 'receipt.json')}</div>
    <pre>knolo receipt verify receipt.json --pack image.v5
knolo receipt cite receipt.json --pack image.v5</pre>
    <h3>${t('Citation', '引用')}</h3>
    <pre>${esc(pretty(item.cite))}</pre>
    ${btn('saveCite', 'download', 'cite.json')}
    <h3>${t('Core replay report', '核心库核验报告')}</h3><pre>${esc(pretty(item.report))}</pre>
    <details><summary>${t('Query plan and matching objects', '查询计划与命中对象')}</summary>
    <pre>${esc(pretty(item.plan))}</pre>${item.results.map((s) => '<pre>' + esc(s.id) + '\\n' + esc(s.text ?? s.kind) + '</pre>').join('')}</details>
    <p class="note">${t('The citation identifies the files. It does not certify any sentence printed beside them.', '引用标明了文件，无法证明旁边所写的语句正确。')}</p>`
  );
  on('saveImage', () => save('image.v5', pair.image));
  on('saveReceipt', () => save('receipt.json', pair.receipt, 'application/json'));
  on('saveCite', () => save('cite.json', pretty(item.cite) + '\n', 'application/json'));
}

async function run() {
  const id = ++generation;
  proof = null;
  received = null;
  if ((mode === 'scan' && !scans.length) || (mode === 'make' && !packet)) return idle();
  $('panel').innerHTML = title(
    'idle',
    t('Working locally', '本机处理中'),
    t('Reading the sheet…', '正在读取…')
  );
  try {
    const texts = [];
    if (mode === 'scan') texts.push(...scans);
    else if (mode === 'make') texts.push(...packet.tiles);
    else {
      for (const canvas of document.querySelectorAll('#tiles canvas')) {
        const key = canvas.dataset.key;
        if (!scannedDemo.has(key)) {
          const [value] = await scan(
            canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
          );
          need(value, 'reader');
          scannedDemo.set(key, value);
        }
        if (id !== generation) return;
        texts.push(scannedDemo.get(key));
      }
    }
    if (!texts.length) return idle();
    const tray = collect(texts);
    if (!tray.ready) {
      const needed = tray.missing.length - Number(tray.parts.has('R'));
      $('panel').innerHTML =
        title(
          'warn',
          t('Waiting for a rescan', '等待补扫'),
          t(
            'Need ' + needed + ' more ' + (needed === 1 ? 'tile' : 'tiles'),
            '还需 ' + needed + ' 格'
          )
        ) +
        bars(tray) +
        '<p class="why">' +
        t('Missing data tiles', '缺失的数据码') +
        ' · ' +
        tray.missing.map(num).join(', ') +
        '</p><p class="note">' +
        t(
          'The repair tile covers only one loss. Restore a missing tile or add a photo of the missing part. Repeated scans of the same tile do not count.',
          '恢复码只能补一格。请放回缺失的格子或补拍缺失部分。重复扫描同一格无效。'
        ) +
        '</p>';
      return;
    }
    const pair = await assemble(texts);
    const checked = await replay(pair.image, pair.receipt, suppliedPin);
    if (id !== generation) return;
    proof = checked;
    received = pair;
    success(tray);
  } catch (e) {
    if (id === generation) failure(e);
  } finally {
    if (id === generation) updateJump();
  }
}

async function start() {
  configureReader(bytes(wasm));
  const image = bytes(data.image);
  demo = { ...(await framePair(image, bytes(data.recovery))), pin: data.pin };
  alternate = await framePair(image, bytes(data.privacy));
  shell();
}
start().catch((e) => {
  $('app').textContent =
    message(e) +
    ' ' +
    t(
      'Use a modern browser in a secure context or open the saved HTML file locally.',
      '请使用现代浏览器的安全环境或本地打开下载的 HTML 文件。'
    );
});
