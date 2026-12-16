// A local preview: the README's cards in light and dark, side by side, at
// GitHub's README width (about 830px).
//   node profile/preview.mjs        then open http://localhost:4173
//   node profile/preview.mjs --write <file>   writes a single self-contained page instead
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from './lib/data.mjs';
import { layout } from './lib/layout.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(join(root, 'profile/config.json'), 'utf8'));
const rows = layout(config, loadData(root, config));

async function page(inline) {
  const src = async (file, mode) =>
    inline
      ? `data:image/svg+xml;base64,${(await readFile(join(root, `profile/cards/${file}-${mode}.svg`))).toString('base64')}`
      : `/profile/cards/${file}-${mode}.svg`;
  const column = async (mode) => {
    let html = '';
    for (const row of rows) {
      html += '<p align="center">';
      for (const c of row) {
        const img = `<img src="${await src(c.file, mode)}" width="${c.width}" alt="${c.alt.replace(/"/g, '&quot;')}">`;
        html += c.href ? `<a href="${c.href}" target="_blank" rel="noopener">${img}</a> ` : `${img} `;
      }
      html += '</p>';
    }
    return `<section class="${mode}"><h2>${mode}</h2><article>${html}</article></section>`;
  };
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Profile cards preview</title>
<meta name="claude:search" content="A preview of a GitHub profile README built from animated SVG cards made of squares, like a contribution graph. It shows every card in a light and a dark column at README width. Looping build animations in red shades.">
<style>
body{margin:0;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#6e7781}
main{display:flex;flex-wrap:wrap;gap:24px;justify-content:center;padding:24px}
section{width:880px;border-radius:8px;overflow:hidden}
section h2{margin:0;padding:10px 24px;font-size:13px;text-transform:uppercase;letter-spacing:.1em}
article{padding:16px 24px 24px;width:830px;box-sizing:content-box}
.light{background:#fff;color:#1f2328}.light h2{background:#f6f8fa;border-bottom:1px solid #d1d9e0}
.dark{background:#0d1117;color:#f0f6fc}.dark h2{background:#151b23;border-bottom:1px solid #3d444d}
p{margin:0 0 16px}img{max-width:100%;vertical-align:top}a{text-decoration:none}
</style></head><body><main>${await column('light')}${await column('dark')}</main></body></html>`;
}

const w = process.argv.indexOf('--write');
if (w > -1) {
  await writeFile(process.argv[w + 1], await page(true));
  console.log(`Wrote ${process.argv[w + 1]}`);
} else {
  const port = Number(process.env.PORT) || 4173;
  const types = { '.svg': 'image/svg+xml', '.html': 'text/html' };
  createServer(async (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    try {
      if (url === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(await page(false));
      }
      const file = normalize(join(root, url));
      if (!file.startsWith(join(root, 'profile/cards'))) throw new Error('outside');
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404).end('not found');
    }
  }).listen(port, () => console.log(`Preview: http://localhost:${port}`));
}
