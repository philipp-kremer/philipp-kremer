// Checks every card: well-formed SVG that GitHub will show as an image
// (no scripts, no outside files, font embedded), and draws each one to PNG.
//   node profile/check.mjs [outDir]
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'profile/cards');
const pngDir = process.argv[2];
if (pngDir) await mkdir(pngDir, { recursive: true });

const files = (await readdir(dir)).filter((f) => f.endsWith('.svg')).sort();
let failed = 0;
for (const f of files) {
  const svg = await readFile(join(dir, f), 'utf8');
  const problems = [];
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) problems.push('does not start with an <svg> root');
  if (/<script|\son[a-z]+=|javascript:/i.test(svg)) problems.push('has script');
  if (/(href|src)=["'](?!#|data:)/i.test(svg) || /url\((?!#|data:)/i.test(svg)) problems.push('loads an outside file');
  if (/<foreignObject|:hover/i.test(svg)) problems.push('uses foreignObject or hover');
  if (/<text/.test(svg) && !/@font-face\{font-family:J/.test(svg)) problems.push('text without the embedded font');
  if (!/<title/.test(svg)) problems.push('no <title>');
  if (!/prefers-reduced-motion/.test(svg)) problems.push('no reduced-motion rule');
  // librsvg parses with libxml2: a malformed file throws here
  try {
    const img = sharp(Buffer.from(svg), { density: 72 });
    const meta = await img.metadata();
    if (!meta.width || !meta.height) problems.push('no size');
    if (pngDir) await img.png().toFile(join(pngDir, f.replace(/\.svg$/, '.png')));
  } catch (e) {
    problems.push(`not valid SVG: ${e.message}`);
  }
  const kb = (Buffer.byteLength(svg) / 1024).toFixed(0).padStart(4);
  console.log(`${problems.length ? 'FAIL' : ' ok '} ${kb} KB  ${f}${problems.length ? '  ' + problems.join('; ') : ''}`);
  if (problems.length) failed++;
}
console.log(failed ? `\n${failed} of ${files.length} cards have problems.` : `\nAll ${files.length} cards are valid.`);
process.exit(failed ? 1 : 0);
