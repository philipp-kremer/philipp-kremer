// Shared building blocks: escaping, seeded randomness, colours, the font,
// the animation timeline and the SVG wrapper every card goes through.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const hash7 = (s) => createHash('sha1').update(String(s)).digest('hex').slice(0, 7);

/** Deterministic random numbers, so the same config always draws the same card. */
export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) {
    h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const r1 = (n) => Math.round(n * 10) / 10;

export function fmt(n) {
  if (n >= 100000) return `${Math.round(n / 1000)}k`;
  if (n >= 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return n.toLocaleString('en-US');
}

// ---------- colours ----------
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
/** n colours spread evenly along a list of stops. */
export function ramp(stops, n) {
  return Array.from({ length: n }, (_, i) => {
    const p = (i / (n - 1)) * (stops.length - 1);
    const k = Math.min(Math.floor(p), stops.length - 2);
    return mix(stops[k], stops[k + 1], p - k);
  });
}

export function makeTheme(colors, mode) {
  const c = colors[mode];
  const sq = c.squares;
  return {
    mode,
    bg: c.background,
    border: c.border,
    text: c.text,
    muted: c.muted,
    sq, // 0 = empty … 4 = full
    accent: sq[3],
    // The face is drawn in 7 shades, index 0 = darkest part of the photo.
    // Light mode: dark photo areas get the deepest red. Dark mode flips it,
    // so bright skin becomes the brightest red and it still reads as a face.
    face: mode === 'light' ? ramp([sq[4], sq[3], sq[2], sq[1]], 7) : ramp([sq[1], sq[2], sq[3], sq[4]], 7),
    sweep: mode === 'light' ? '#FFFFFF' : '#FFFFFF',
    sweepOpacity: mode === 'light' ? 0.6 : 0.45,
  };
}

// ---------- font ----------
const fontFiles = {
  400: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'),
  700: require.resolve('@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'),
};
const fontCache = {};
async function fontFace(weight, chars) {
  fontCache[weight] ??= await readFile(fontFiles[weight]);
  const out = await subsetFont(fontCache[weight], chars, { targetFormat: 'woff2' });
  return `@font-face{font-family:J;font-weight:${weight};src:url(data:font/woff2;base64,${out.toString('base64')}) format('woff2')}`;
}
/** JetBrains Mono is 600 units wide per 1000: every glyph is 0.6em. */
export const textWidth = (s, size) => String(s).length * size * 0.6;

export function wrap(text, size, maxWidth, maxLines = 3) {
  const per = Math.floor(maxWidth / (size * 0.6));
  const words = String(text).split(/\s+/);
  const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (!cur) lines[lines.length - 1] = w;
    else if ((cur + ' ' + w).length <= per) lines[lines.length - 1] = cur + ' ' + w;
    else lines.push(w);
  }
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, per - 1).trimEnd() + '…';
  }
  return lines.map((l) => (l.length > per ? l.slice(0, per - 1) + '…' : l));
}

export function clip(text, size, maxWidth) {
  const per = Math.floor(maxWidth / (size * 0.6));
  return text.length > per ? text.slice(0, per - 1) + '…' : text;
}

// ---------- animation ----------
// Every card loops: build, hold, clear, build again. Each element gets a
// class whose keyframes hold its own start time, so a whole card shares one
// clock and the clear can ripple in the same order as the build.
// The element's normal attributes are the finished card: that is what shows
// without animation and with prefers-reduced-motion.
const EASE = 'cubic-bezier(.2,.8,.3,1)';
const KINDS = {
  pop: { h: 'opacity:0;transform:scale(0)', v: 'opacity:1;transform:scale(1)', over: 'opacity:1;transform:scale(1.22)', inT: 0.34 },
  fade: { h: 'opacity:0;transform:translateX(-14px)', v: 'opacity:1;transform:translateX(0)', inT: 0.45 },
  rise: { h: 'opacity:0;transform:translateY(10px)', v: 'opacity:1;transform:translateY(0)', inT: 0.45 },
  drop: { h: 'opacity:0;transform:translateY(-70px)', v: 'opacity:1;transform:translateY(0)', over: 'opacity:1;transform:translateY(3px)', inT: 0.42 },
  flip: { h: 'opacity:0;transform:scaleX(0)', v: 'opacity:1;transform:scaleX(1)', over: 'opacity:1;transform:scaleX(1.08)', inT: 0.5 },
  show: { h: 'opacity:0', v: 'opacity:1', inT: 0.25 },
};

export class Timeline {
  constructor(period, { spread = 0.3, gap = 0.9 } = {}) {
    this.T = period;
    this.spread = spread; // how much of the build order carries into the clear
    this.gap = gap; // blank time at the end of each loop
    this.items = new Map();
    this.maxStart = 0;
  }
  q(s) {
    return Math.round(s * 25) / 25;
  }
  /** A class for an element that appears at `start` seconds. */
  use(kind, start, extra = {}) {
    const s = this.q(start);
    const key = `${kind}|${s}|${JSON.stringify(extra)}`;
    if (!this.items.has(key)) this.items.set(key, { name: `a${this.items.size.toString(36)}`, kind, s, extra });
    this.maxStart = Math.max(this.maxStart, s);
    return this.items.get(key).name;
  }
  clearAt(s) {
    const base = this.T - this.gap - 0.35 - this.maxStart * this.spread;
    return Math.max(s + 0.8, base + s * this.spread);
  }
  css() {
    const T = this.T;
    const pc = (t) => `${+((Math.min(Math.max(t, 0), T) / T) * 100).toFixed(1)}%`;
    let out = '';
    for (const { name, kind, s, extra } of this.items.values()) {
      const c = this.clearAt(s);
      let frames;
      if (kind === 'recolor') {
        // Starts as one colour and settles on its resting colour.
        const { from, to, at } = extra;
        const hide = 'opacity:0;transform:scale(0)';
        frames = [
          [0, `${hide};fill:${from}`],
          [s, `${hide};fill:${from}`],
          [s + 0.3, `opacity:1;transform:scale(1);fill:${from}`],
          [at, `opacity:1;transform:scale(1);fill:${from}`],
          [at + 0.35, `opacity:1;transform:scale(1);fill:${to}`],
          [c, `opacity:1;transform:scale(1);fill:${to}`],
          [c + 0.3, `${hide};fill:${to}`],
          [T, `${hide};fill:${from}`],
        ];
      } else if (kind === 'fadeout') {
        // Shows at the start of the build, then fades away. Resting state: hidden.
        const hide = 'opacity:0;transform:scale(0)';
        frames = [
          [0, hide], [s, hide], [s + 0.3, 'opacity:1;transform:scale(1)'],
          [extra.at, 'opacity:1;transform:scale(1)'], [extra.at + 0.4, 'opacity:0;transform:scale(1)'], [T, hide],
        ];
      } else if (kind === 'light') {
        // Starts lit dimly like the rest of the graph, then lights up.
        const { from, to } = extra;
        const hide = 'opacity:0;transform:scale(0)';
        frames = [
          [0, `${hide};fill:${from}`],
          [extra.appear, `${hide};fill:${from}`],
          [extra.appear + 0.3, `opacity:1;transform:scale(1);fill:${from}`],
          [s, `opacity:1;transform:scale(1);fill:${from}`],
          [s + 0.16, `opacity:1;transform:scale(1.3);fill:${to}`],
          [s + 0.36, `opacity:1;transform:scale(1);fill:${to}`],
          [c, `opacity:1;transform:scale(1);fill:${to}`],
          [c + 0.3, `${hide};fill:${to}`],
          [T, `${hide};fill:${from}`],
        ];
      } else if (kind === 'slide') {
        // Moves across once, used for the light sweep. Resting place is off to the side.
        const { dx, dur } = extra;
        frames = [
          [0, 'transform:translateX(0)'],
          [s, 'transform:translateX(0)'],
          [s + dur, `transform:translateX(${dx}px)`],
          [T, `transform:translateX(${dx}px)`],
        ];
      } else if (kind === 'type') {
        // A cover over the text that shrinks away in steps, so the text types
        // itself. Its resting state is invisible (opacity="0" on the element).
        const { n, dur } = extra;
        frames = [
          [0, 'opacity:1;transform:scaleX(1)'],
          [s, `opacity:1;transform:scaleX(1);animation-timing-function:steps(${n},end)`],
          [s + dur, 'opacity:1;transform:scaleX(0)'],
          [T, 'opacity:1;transform:scaleX(0)'],
        ];
      } else if (kind === 'blink') {
        frames = [[0, 'opacity:0']];
        for (let t = s; t < c; t += 1) frames.push([t, 'opacity:1'], [t + 0.5, 'opacity:0']);
        frames.push([T, 'opacity:0']);
      } else {
        const k = KINDS[kind];
        frames = [[0, k.h], [s, k.h]];
        if (k.over) frames.push([s + k.inT * 0.55, k.over]);
        frames.push([s + k.inT, k.v], [c, k.v], [c + 0.3, k.h], [T, k.h]);
      }
      // later frames at the same percentage win
      const byPct = new Map();
      for (const [t, st] of frames) byPct.set(pc(t), st);
      out += `@keyframes ${name}{${[...byPct].map(([p, st]) => `${p}{${st}}`).join('')}}`;
      out += `.${name}{animation:${name} ${T}s ${EASE} infinite}`;
    }
    return out;
  }
}

// ---------- the card ----------
export class Card {
  constructor({ w, h, title, desc, theme, period = 12, timeline = {} }) {
    Object.assign(this, { w, h, title, desc, theme });
    this.tl = new Timeline(period, timeline);
    this.parts = [];
    this.chars = new Set();
    this.bold = new Set();
    this.defs = [];
    this.style = '';
  }
  add(s) {
    this.parts.push(s);
    return this;
  }
  a(kind, start, extra) {
    return this.tl.use(kind, start, extra);
  }
  /** Text in JetBrains Mono. Records the letters so the font can be cut down to them. */
  text(x, y, str, { size = 16, weight = 400, fill = this.theme.text, anchor, cls, extra = '', spacing } = {}) {
    const s = String(str);
    for (const ch of s) (weight >= 600 ? this.bold : this.chars).add(ch);
    const attrs = [
      `x="${r1(x)}"`, `y="${r1(y)}"`, `font-size="${size}"`,
      weight !== 400 && `font-weight="${weight}"`,
      `fill="${fill}"`,
      anchor && `text-anchor="${anchor}"`,
      spacing && `letter-spacing="${spacing}"`,
      cls && `class="${cls}"`,
      extra,
    ].filter(Boolean);
    return `<text ${attrs.join(' ')}>${esc(s)}</text>`;
  }
  /** A small "Sample data" label, shown when no real numbers were fetched. */
  sampleBadge(x, y) {
    const label = 'Sample data';
    const w = textWidth(label, 12) + 18;
    return `<g><rect x="${r1(x - w)}" y="${y}" width="${r1(w)}" height="22" rx="4" fill="none" stroke="${this.theme.muted}" stroke-dasharray="3 3"/>${this.text(x - w / 2, y + 15, label, { size: 12, fill: this.theme.muted, anchor: 'middle' })}</g>`;
  }
  async svg() {
    const t = this.theme;
    const faces = [];
    if (this.chars.size) faces.push(await fontFace(400, [...this.chars].join('')));
    if (this.bold.size) faces.push(await fontFace(700, [...this.bold].join('')));
    const css =
      faces.join('') +
      `text{font-family:J,ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre;font-variant-ligatures:none;font-feature-settings:"liga" 0,"calt" 0}` +
      `[class^=a]{transform-box:fill-box;transform-origin:center}` +
      this.style +
      this.tl.css() +
      `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-labelledby="t d">` +
      `<title id="t">${esc(this.title)}</title><desc id="d">${esc(this.desc ?? this.title)}</desc>` +
      `<style>${css}</style>` +
      (this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '') +
      `<rect x=".5" y=".5" width="${this.w - 1}" height="${this.h - 1}" rx="14" fill="${t.bg}" stroke="${t.border}"/>` +
      this.parts.join('') +
      `</svg>\n`
    );
  }
}

/** Card heading: a small accent square and a label, the same on every card. */
export function heading(card, x, y, label, note) {
  const t = card.theme;
  let s = `<rect x="${x}" y="${y - 13}" width="14" height="14" rx="3" fill="${t.accent}" class="${card.a('pop', 0)}"/>`;
  s += card.text(x + 26, y, label, { size: 15, weight: 700, spacing: 2, cls: card.a('fade', 0.05) });
  if (note) s += card.text(x + 26 + textWidth(label, 15) + label.length * 2 + 16, y, note, { size: 14, fill: t.muted, cls: card.a('fade', 0.12) });
  return s;
}
