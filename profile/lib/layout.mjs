// What goes in the README, in order. render.mjs draws these cards and
// preview.mjs shows them the same way.
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function linkUrl(url) {
  if (!url) return '';
  if (/^[^\s/:]+@[^\s/]+\.[^\s/]+$/.test(url)) return `mailto:${url}`;
  return url;
}

/** Rows of cards. Each card: { file, width, alt, href? } */
export function layout(config, data) {
  const sample = data.sample ? ' (sample data)' : '';
  const links = config.links.filter((l) => l.url);
  return [
    [{ file: 'header', width: '100%', alt: `${config.name}: ${config.role} Based in ${config.location}.` }],
    [{ file: 'about', width: '100%', alt: `About me, as a git log: ${config.about.map((a) => `${a.message} (${a.date})`).join('; ')}.` }],
    [{ file: 'stack', width: '100%', alt: `My stack: ${config.stack.map((s) => s.name).join(', ')}.` }],
    [
      { file: 'stats', width: '49%', alt: `GitHub stats: ${data.totals.commits} commits, ${data.totals.prs} pull requests, ${data.totals.issues} issues, ${data.totals.stars} stars, ${data.totals.repos} repos${sample}.` },
      { file: 'languages', width: '49%', alt: `Languages I write most, by code size${sample}.` },
    ],
    [{ file: 'streak', width: '100%', alt: `My contribution graph for the past year, with total contributions, current streak and longest streak${sample}.` }],
    [{ file: 'projects', width: '100%', alt: 'Projects' }],
    ...pairs(
      config.projects.map((p) => ({ file: `project-${slug(p.name)}`, width: '49%', href: p.link, alt: `${p.name}: ${p.description} Written in ${p.language}.` })),
      2,
    ),
    links.map((l) => ({ file: `link-${slug(l.label)}`, width: '23%', href: linkUrl(l.url), alt: l.label })),
    [{ file: 'footer', width: '100%', alt: 'git push origin main: Everything up-to-date.' }],
  ].filter((row) => row.length);
}

function pairs(list, n) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

export { slug };
