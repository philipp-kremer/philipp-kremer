// Loads the fetched GitHub data, or builds clearly labelled sample data when
// there is none. Also works out streaks and language shares.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { rng } from './core.mjs';

export function loadData(root, config) {
  const file = resolve(root, 'profile/data/github.json');
  if (existsSync(file)) {
    try {
      const d = JSON.parse(readFileSync(file, 'utf8'));
      if (d?.calendar?.days?.length) return { ...d, sample: false };
    } catch (e) {
      console.warn(`Could not read ${file}: ${e.message}. Using sample data.`);
    }
  }
  return sampleData(config);
}

const iso = (d) => d.toISOString().slice(0, 10);

/** Made-up numbers for previews. Every card that shows them says "Sample data". */
function sampleData(config) {
  const rand = rng(`sample:${config.username}`);
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay()); // start on a Sunday, like GitHub
  const days = [];
  let streakLeft = 0;
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const weekday = d.getUTCDay();
    if (!streakLeft && rand() < 0.035) streakLeft = 6 + Math.floor(rand() * 20);
    let count = 0;
    if (streakLeft) { count = 1 + Math.floor(rand() * 9); streakLeft--; }
    else if (rand() < (weekday === 0 || weekday === 6 ? 0.25 : 0.62)) count = Math.floor(rand() * rand() * 14);
    days.push({ date: iso(d), count });
  }
  const max = Math.max(...days.map((d) => d.count));
  for (const d of days) d.level = d.count === 0 ? 0 : Math.min(4, Math.ceil((d.count / max) * 4));
  const total = days.reduce((a, d) => a + d.count, 0);
  return {
    sample: true,
    login: config.username,
    totals: { commits: Math.round(total * 0.82), prs: 64, issues: 23, stars: 41, repos: 12, followers: 18 },
    calendar: { total, days },
    languages: [
      { name: 'TypeScript', size: 46 },
      { name: 'C#', size: 24 },
      { name: 'Vue', size: 13 },
      { name: 'JavaScript', size: 9 },
      { name: 'HTML', size: 5 },
      { name: 'CSS', size: 3 },
    ],
  };
}

/** Current and longest streak, with their first and last days. */
export function streaks(days) {
  let longest = { length: 0, start: null, end: null };
  let run = { length: 0, start: null };
  for (const d of days) {
    if (d.count > 0) {
      if (!run.length) run.start = d.date;
      run.length++;
      if (run.length > longest.length) longest = { length: run.length, start: run.start, end: d.date };
    } else run = { length: 0, start: null };
  }
  // Like GitHub: today without contributions yet doesn't break the streak.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  const endIdx = i;
  while (i >= 0 && days[i].count > 0) i--;
  const len = endIdx - i;
  const current = len > 0 ? { length: len, start: days[i + 1].date, end: days[endIdx].date } : { length: 0, start: null, end: null };
  return { current, longest };
}

/** Language shares as whole squares out of 100 (largest remainder, so they add up). */
export function languageSquares(languages, { max = 5, exclude = [] } = {}) {
  const list = languages.filter((l) => !exclude.includes(l.name) && l.size > 0).sort((a, b) => b.size - a.size);
  const total = list.reduce((a, l) => a + l.size, 0);
  if (!total) return [];
  const top = list.slice(0, max);
  const rest = list.slice(max).reduce((a, l) => a + l.size, 0);
  if (rest) top.push({ name: 'Other', size: rest, other: true });
  const raw = top.map((l) => ({ ...l, exact: (l.size / total) * 100 }));
  raw.forEach((l) => (l.squares = Math.floor(l.exact)));
  let left = 100 - raw.reduce((a, l) => a + l.squares, 0);
  [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1)).forEach((l) => left-- > 0 && l.squares++);
  return raw.filter((l) => l.squares > 0);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function prettyDate(s, withYear = true) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ''}`;
}
export function prettyRange(a, b) {
  if (!a) return 'none yet';
  if (a === b) return prettyDate(a);
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  return `${prettyDate(a, !sameYear)} - ${prettyDate(b)}`;
}
export { MONTHS };
