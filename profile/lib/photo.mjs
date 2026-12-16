// Turns the photo into a 40x40 grid of shades.
// Each cell is -1 for background (drawn as an empty square) or 0..6, where 0 is
// the darkest part of the face.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

export const N = 40;

// Used until a photo is added: a plain head-and-shoulders portrait.
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
<defs><radialGradient id="s" cx="45%" cy="38%" r="65%"><stop offset="0" stop-color="#e2e2e2"/><stop offset=".7" stop-color="#a9a9a9"/><stop offset="1" stop-color="#7a7a7a"/></radialGradient>
<radialGradient id="b" cx="50%" cy="20%" r="80%"><stop offset="0" stop-color="#6a6a6a"/><stop offset="1" stop-color="#2c2c2c"/></radialGradient></defs>
<rect width="400" height="400" fill="#ffffff"/>
<path d="M40 400c8-86 70-122 160-122s152 36 160 122z" fill="url(#b)"/>
<path d="M168 250h64v44c-10 14-54 14-64 0z" fill="#8e8e8e"/>
<ellipse cx="200" cy="178" rx="78" ry="96" fill="url(#s)"/>
<path d="M120 170c-6-70 34-104 82-104s88 30 80 104c-8-34-22-52-36-58-26 14-70 16-108 8-8 12-14 30-18 50z" fill="#2a2a2a"/>
<ellipse cx="170" cy="182" rx="10" ry="6" fill="#3b3b3b"/><ellipse cx="232" cy="182" rx="10" ry="6" fill="#3b3b3b"/>
<path d="M152 164q18-9 34 0M216 164q18-9 34 0" stroke="#444" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M200 190q-6 26-14 34q14 6 26 0" stroke="#8a8a8a" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M176 244q24 14 48 0" stroke="#6a6a6a" stroke-width="6" fill="none" stroke-linecap="round"/>
</svg>`;

export async function photoGrid(photo = {}, root) {
  // Your own photo first, then the GitHub avatar that fetch.mjs saved, then a placeholder.
  const candidates = [photo.file, 'profile/data/avatar'].filter(Boolean).map((f) => resolve(root, f));
  const file = candidates.find((f) => existsSync(f));
  const placeholder = !file;
  let img = placeholder ? sharp(Buffer.from(PLACEHOLDER)) : sharp(file).rotate();

  const meta = await img.metadata();
  const c = photo.crop;
  if (c && !placeholder) {
    // crop is given as fractions of the photo: { "x": 0.3, "y": 0.1, "size": 0.4 }
    const side = Math.round(Math.min(meta.width, meta.height) * c.size);
    img = img.extract({
      left: Math.max(0, Math.min(meta.width - side, Math.round(meta.width * c.x))),
      top: Math.max(0, Math.min(meta.height - side, Math.round(meta.height * c.y))),
      width: side,
      height: side,
    });
    img = sharp(await img.png().toBuffer());
  }
  const { data } = await img
    .resize(N, N, { fit: 'cover', position: c ? 'centre' : sharp.strategy.attention, kernel: 'lanczos3' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const px = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
  const lum = (p) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];

  // Background: flood-fill from the edges through anything close to the edge colour.
  const border = [];
  for (let i = 0; i < N; i++) border.push(i, (N - 1) * N + i, i * N, i * N + N - 1);
  const ref = [0, 1, 2].map((k) => median(border.map((i) => px(i)[k])));
  const tol = photo.backgroundTolerance ?? 30;
  const near = (i) => {
    const p = px(i);
    return p[3] < 128 || (tol > 0 && Math.hypot(p[0] - ref[0], p[1] - ref[1], p[2] - ref[2]) < tol);
  };
  const bg = new Uint8Array(N * N);
  const stack = border.filter(near);
  stack.forEach((i) => (bg[i] = 1));
  while (stack.length) {
    const i = stack.pop();
    const x = i % N, y = Math.floor(i / N);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx;
      if (!bg[j] && near(j)) { bg[j] = 1; stack.push(j); }
    }
  }
  // If almost everything was taken as background, the photo had no plain backdrop.
  const bgCount = bg.reduce((a, b) => a + b, 0);
  if (bgCount > N * N * 0.85) bg.fill(0);
  // "mask": "circle" keeps only a circle around the face, for busy backgrounds.
  if (photo.mask === 'circle') {
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = Math.floor(i / N);
      if (Math.hypot(x - (N - 1) / 2, y - (N - 1) / 2) > N / 2 - 0.5) bg[i] = 1;
    }
  }

  // Spread the face over 7 shades by brightness rank (histogram equalization),
  // so features like eyes, glasses and beard keep their contrast.
  const face = [];
  for (let i = 0; i < N * N; i++) if (!bg[i]) face.push([lum(px(i)), i]);
  face.sort((a, b) => a[0] - b[0]);
  const cells = new Int8Array(N * N).fill(-1);
  face.forEach(([, i], rank) => (cells[i] = Math.min(6, Math.floor((rank / face.length) * 7))));
  return { cells, placeholder, source: file };
}

function median(a) {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}
