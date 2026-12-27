// Render the same QR modules into a scalable print sheet and a lossless photo.
import { symbol } from '../src/symbols.mjs';

const num = (n) => String(n).padStart(2, '0');
const navy = '#112647',
  blue = '#164bd8',
  green = '#006d59';
function text(x, y, value, size, color = navy, weight = 400, align = 'start', mono = false) {
  // All labels come from this module or a checked hexadecimal digest.
  return (
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="' +
    align +
    '" font-size="' +
    size +
    '" font-weight="' +
    weight +
    '" font-family="' +
    (mono ? 'Consolas,monospace' : 'Arial,sans-serif') +
    '" fill="' +
    color +
    '">' +
    value +
    '</text>'
  );
}

function qrPath(code) {
  let segments = '';
  code.data.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x++;
      const width = x - start + 1;
      segments += 'M' + start + ' ' + y + 'h' + width + 'v1h-' + width + 'z';
    }
  });
  return segments;
}

export function pageSVG(packet, zh) {
  const { tiles, id, count, pin } = packet;
  if (![id, pin].every((x) => /^[0-9a-f]{64}$/.test(x))) throw Error('Invalid label');
  const t = (en, cn) => (zh ? cn : en);
  let drawing =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 296" width="210mm" height="296mm">' +
    '<rect width="210" height="296" fill="white"/><path d="M11 10h8v8h-8z" fill="' +
    blue +
    '"/>' +
    '<path d="M12.5 14h4m-1.5-2 2 2-2 2" stroke="white" fill="none" stroke-width="1"/>' +
    text(22.5, 17.3, 'Paper Relay', 8, navy, 700) +
    text(199, 14, 'PR1   /   ' + id.slice(0, 12).toUpperCase(), 3.9, blue, 700, 'end', true) +
    text(
      199,
      19.4,
      count + t(' data tiles + 1 repair tile', ' 格数据码 + 1 格恢复码'),
      3.2,
      navy,
      400,
      'end'
    ) +
    text(
      11,
      26,
      t(
        'Scan the whole page or collect tiles in any order. The R tile can replace one missing square.',
        '可整页拍摄，也可以任意顺序逐格扫描。R 格可以恢复一格缺失的数据。'
      ),
      3.3
    );
  const rows = Math.ceil(tiles.length / 3);
  const h = Math.min(57, 228 / rows),
    w = 188 / 3;
  tiles.forEach((value, i) => {
    const code = symbol(value),
      spare = i === count;
    const x = 11 + (i % 3) * w,
      y = 31 + Math.floor(i / 3) * h;
    drawing +=
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ')">' +
      '<rect x="0.6" y="0.6" width="' +
      (w - 1.2) +
      '" height="' +
      (h - 1.2) +
      '" rx="1.5" fill="' +
      (spare ? '#e6f8f1' : 'white') +
      '" stroke="' +
      (spare ? green : '#a5b4c9') +
      '" stroke-width=".25"/>' +
      text(5.1, 6.8, spare ? 'R' : num(i + 1), 4, spare ? green : navy, 700, 'middle', true) +
      '<g transform="translate(6.1 53.5) rotate(-90)">' +
      text(
        0,
        0,
        (spare ? 'REPAIR' : 'DATA') + '   /   ' + id.slice(0, 8).toUpperCase(),
        2.65,
        spare ? green : '#465b76',
        700,
        'start',
        true
      ) +
      '</g>' +
      '<g transform="translate(8.2 2) scale(' +
      53 / code.size +
      ')">' +
      '<rect width="' +
      code.size +
      '" height="' +
      code.size +
      '" fill="white"/>' +
      '<path shape-rendering="crispEdges" d="' +
      qrPath(code) +
      '"/></g></g>';
  });
  drawing +=
    '<path d="M11 264H199" stroke="#96a7c0" stroke-width=".35"/>' +
    text(11, 270, t('IMAGE SHA-256', '资料 SHA-256'), 3.1, navy, 700) +
    text(199, 270, pin, 3.03, navy, 400, 'end', true) +
    text(
      11,
      277,
      t(
        'Compare with a pin from a separate source. A successful replay does not prove the answer is true.',
        '请与独立来源提供的指纹核对。重放成功不能证明答案真实。'
      ),
      3.06
    ) +
    text(
      11,
      284,
      t(
        'Keep the white borders. Print at 100%. Anyone with a copy can read the entire image and query.',
        '请保留白边，按原尺寸打印。拿到这张纸的人可以读取整份资料和查询。'
      ),
      3.06
    ) +
    '</svg>';
  return drawing;
}

export async function pngOf(svg) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 2520;
    c.height = 3552;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((resolve, reject) =>
      c.toBlob((blob) => (blob ? resolve(blob) : reject(Error('PNG export failed'))), 'image/png')
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
