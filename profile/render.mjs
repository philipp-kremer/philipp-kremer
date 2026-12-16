// Draws every card in light and dark into profile/cards/ and writes README.md.
//   node profile/render.mjs
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeTheme } from './lib/core.mjs';
import { loadData, streaks, languageSquares } from './lib/data.mjs';
import { photoGrid } from './lib/photo.mjs';
import { layout, slug } from './lib/layout.mjs';
import * as cards from './lib/cards.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'profile/cards');

const config = JSON.parse(await readFile(join(root, 'profile/config.json'), 'utf8'));
const data = loadData(root, config);
const photo = await photoGrid(config.photo, root);
const ctx = {
  config,
  data,
  photo,
  streak: streaks(data.calendar.days),
  langs: languageSquares(data.languages, config.languages),
};

if (data.sample) console.log('No fetched data in profile/data/github.json: drawing sample data, labelled "Sample data".');
if (photo.placeholder) console.log(`No photo at ${config.photo?.file} and no GitHub avatar in profile/data/: drawing a placeholder face.`);
else console.log(`Header photo: ${photo.source}`);
for (const l of config.links) if (!l.url) console.log(`Link "${l.label}" has no url in config.json: it is left out.`);

const draw = {
  header: (t) => cards.header(ctx, t),
  about: (t) => cards.about(ctx, t),
  stack: (t) => cards.stack(ctx, t),
  stats: (t) => cards.stats(ctx, t),
  languages: (t) => cards.languages(ctx, t),
  streak: (t) => cards.streak(ctx, t),
  projects: (t) => cards.projectsHeading(ctx, t),
  footer: (t) => cards.footer(ctx, t),
};
config.projects.forEach((p, i) => (draw[`project-${slug(p.name)}`] = (t) => cards.project(ctx, t, p, i)));
config.links.forEach((l) => (draw[`link-${slug(l.label)}`] = (t) => cards.link(ctx, t, l)));

const rows = layout(config, data);
await mkdir(outDir, { recursive: true });
const written = new Set();
for (const mode of ['light', 'dark']) {
  const theme = makeTheme(config.colors, mode);
  for (const row of rows) {
    for (const { file } of row) {
      const name = `${file}-${mode}.svg`;
      await writeFile(join(outDir, name), await draw[file](theme).svg());
      written.add(name);
    }
  }
}
// remove cards that are no longer in the layout (a renamed project, say)
for (const f of await readdir(outDir)) if (f.endsWith('.svg') && !written.has(f)) await rm(join(outDir, f));

// README.md
const img = ({ file, width, alt }) => {
  const a = alt.replace(/"/g, '&quot;');
  return (
    `<picture>` +
    `<source media="(prefers-color-scheme: dark)" srcset="profile/cards/${file}-dark.svg">` +
    `<source media="(prefers-color-scheme: light)" srcset="profile/cards/${file}-light.svg">` +
    `<img src="profile/cards/${file}-light.svg" width="${width}" alt="${a}">` +
    `</picture>`
  );
};
const cell = (c) => (c.href ? `<a href="${c.href}">${img(c)}</a>` : img(c));
const readme =
  `<!-- Drawn by profile/render.mjs from profile/config.json. Edit the config, not this file. -->\n\n` +
  rows.map((row) => `<p align="center">\n${row.map((c) => '  ' + cell(c)).join('\n')}\n</p>`).join('\n\n') +
  '\n';
await writeFile(join(root, 'README.md'), readme);
console.log(`Wrote ${written.size} cards to profile/cards/ and README.md.`);
