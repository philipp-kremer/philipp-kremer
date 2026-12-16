// The cards. Each function draws one card for one theme and returns a Card.
// Full width is 1280, half width is 630.
import { Card, heading, hash7, rng, r1, fmt, mix, textWidth, wrap, clip } from './core.mjs';
import { pixelWord, drawIcon } from './glyphs.mjs';
import { N as PHOTO_N } from './photo.mjs';
import { prettyRange, MONTHS } from './data.mjs';

const sq = (x, y, s, fill, cls, rx = Math.max(1.5, s * 0.2), extra = '') =>
  `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(s)}" height="${r1(s)}" rx="${r1(rx)}" fill="${fill}"${cls ? ` class="${cls}"` : ''}${extra}/>`;

const randomLevel = (rand) => {
  const r = rand();
  return r < 0.42 ? 0 : r < 0.67 ? 1 : r < 0.84 ? 2 : r < 0.95 ? 3 : 4;
};

// ---------------------------------------------------------------- 1. header
export function header(ctx, t) {
  const { config, photo } = ctx;
  const W = 1280, H = 420;
  const c = new Card({ w: W, h: H, theme: t, period: 13, title: `${config.name}: ${config.role}`, desc: `${config.role} ${config.location}` });
  const rand = rng(`header:${config.username}`);

  // Photo: 40x40 rounded squares, rippling out from the face.
  const P = 8, S = 7, px0 = 56, py0 = (H - PHOTO_N * P) / 2;
  let out = '';
  for (let i = 0; i < PHOTO_N * PHOTO_N; i++) {
    const x = i % PHOTO_N, y = Math.floor(i / PHOTO_N);
    const v = photo.cells[i];
    const fill = v < 0 ? t.sq[0] : t.face[v];
    const start = Math.hypot(x - 20, y - 17) * 0.035;
    out += sq(px0 + x * P, py0 + y * P, S, fill, c.a('pop', start), 1.6);
  }
  c.add(`<g>${out}</g>`);

  // Name: lit squares on a contribution graph.
  const word = pixelWord(config.name);
  const cols = word.cols + 4, rows = 11;
  const panelX = 436, panelW = W - panelX - 56;
  const pitch = Math.min(22, Math.floor(panelW / cols));
  const size = pitch - 3;
  const gx = panelX, gy = 46;
  const lit = new Set(word.on.map((p) => `${p.col + 2},${p.row + 2}`));
  let grid = '', clipRects = '';
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const lvl = randomLevel(rand);
      const from = t.sq[lvl];
      const appear = 0.12 + x * 0.022 + y * 0.012;
      const X = gx + x * pitch, Y = gy + y * pitch;
      if (lit.has(`${x},${y}`)) {
        grid += sq(X, Y, size, t.accent, c.a('light', 1.3 + x * 0.034, { from, to: t.accent, appear: c.tl.q(appear) }));
        clipRects += `<rect x="${X}" y="${Y}" width="${size}" height="${size}" rx="${r1(size * 0.2)}"/>`;
      } else {
        const restLvl = rand() < 0.1 ? 1 : 0;
        grid += sq(X, Y, size, t.sq[restLvl], c.a('pop', appear));
        // starts as a random contribution graph: a coloured square on top that fades once the name lights up
        if (lvl > restLvl) grid += sq(X, Y, size, from, c.a('fadeout', appear, { at: c.tl.q(1.25 + x * 0.03) }), undefined, ' opacity="0"');
      }
    }
  }
  c.add(grid);
  // The soft light that sweeps across the name once it is lit.
  const gridW = cols * pitch, gridH = rows * pitch;
  c.defs.push(
    `<clipPath id="name">${clipRects}</clipPath>`,
    `<linearGradient id="sweep" x1="0" x2="1"><stop offset="0" stop-color="${t.sweep}" stop-opacity="0"/><stop offset=".5" stop-color="${t.sweep}" stop-opacity="${t.sweepOpacity}"/><stop offset="1" stop-color="${t.sweep}" stop-opacity="0"/></linearGradient>`,
  );
  c.add(`<g clip-path="url(#name)"><rect x="${gx - 220}" y="${gy}" width="180" height="${gridH}" fill="url(#sweep)" class="${c.a('slide', 3.05, { dx: gridW + 260, dur: 1.5 })}"/></g>`);

  // Role and location.
  const roleLines = wrap(config.role, 22, panelW, 2);
  let ty = gy + gridH + 44;
  roleLines.forEach((line, i) => {
    c.add(c.text(gx, ty, line, { size: 22, weight: i === 0 ? 700 : 400, cls: c.a('fade', 1.6 + i * 0.12) }));
    ty += 32;
  });
  ty += 10;
  c.add(sq(gx, ty - 12, 12, t.accent, c.a('pop', 1.9), 2.5));
  c.add(c.text(gx + 22, ty, config.location, { size: 17, fill: t.muted, cls: c.a('fade', 1.95) }));
  const handle = `@${config.username}`;
  c.add(c.text(gx + panelW, ty, handle, { size: 17, fill: t.muted, anchor: 'end', cls: c.a('fade', 2.05) }));
  return c;
}

// ---------------------------------------------------------------- 2. about
export function about(ctx, t) {
  const items = ctx.config.about;
  const W = 1280, rowH = 66, top = 112;
  const H = top + (items.length - 1) * rowH + 52;
  const c = new Card({ w: W, h: H, theme: t, period: 12, title: 'About, as a git log', desc: items.map((i) => `${i.message} (${i.date})`).join('. ') });
  c.add(heading(c, 40, 48, 'ABOUT', '$ git log --graph --oneline'));

  const gx = 58;
  let k = 0; // branch squares drawn so far
  let time = 0.25;
  items.forEach((item, i) => {
    const y = top + i * rowH;
    const node = time;
    c.add(sq(gx - 8, y - 14, 16, i === 0 ? t.accent : t.sq[3], c.a('pop', node), 3.5));
    // text: hash, decoration, message, date
    const h = hash7(`${item.message} ${item.date}`);
    let x = 96;
    c.add(c.text(x, y, h, { size: 18, weight: 700, fill: t.accent, cls: c.a('fade', node + 0.05) }));
    x += textWidth(h, 18) + 14;
    if (i === 0) {
      const deco = '(HEAD -> main)';
      c.add(c.text(x, y, deco, { size: 18, weight: 700, fill: t.sq[4], cls: c.a('fade', node + 0.1) }));
      x += textWidth(deco, 18) + 14;
    }
    const dateW = textWidth(item.date, 16);
    c.add(c.text(x, y, clip(item.message, 19, W - 60 - dateW - 40 - x), { size: 19, cls: c.a('fade', node + 0.14) }));
    c.add(c.text(W - 44, y, item.date, { size: 16, fill: t.muted, anchor: 'end', cls: c.a('fade', node + 0.2) }));
    // the branch line down to the next commit, square by square
    if (i < items.length - 1) {
      for (let yy = y + 10; yy < y + rowH - 22; yy += 9) {
        time += 0.045;
        c.add(sq(gx - 2.5, yy, 5, t.sq[2], c.a('pop', time), 1.2));
        k++;
      }
      time += 0.05;
    }
  });
  return c;
}

// ---------------------------------------------------------------- 3. stack
export function stack(ctx, t) {
  const tools = ctx.config.stack.slice(0, 16);
  const perRow = 8, tile = 136, gap = 16, x0 = 40, y0 = 80;
  const rows = Math.ceil(tools.length / perRow);
  const W = 1280, H = y0 + rows * tile + (rows - 1) * gap + 40;
  const c = new Card({ w: W, h: H, theme: t, period: 12, title: 'Stack', desc: `Tools I work with: ${tools.map((x) => x.name).join(', ')}` });
  c.add(heading(c, 40, 48, 'STACK', `${tools.length} tools`));
  tools.forEach((tool, i) => {
    const x = x0 + (i % perRow) * (tile + gap), y = y0 + Math.floor(i / perRow) * (tile + gap);
    const label = clip(tool.name, 14, tile - 14);
    c.add(
      `<g class="${c.a('flip', 0.15 + i * 0.09)}">` +
        `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="12" fill="${t.sq[0]}"/>` +
        drawIcon(tool.icon, x + tile / 2 - 22, y + 26, 44, t.text) +
        c.text(x + tile / 2, y + 108, label, { size: 14, anchor: 'middle' }) +
        `</g>`,
    );
  });
  return c;
}

// ---------------------------------------------------------------- 4. stats
export function stats(ctx, t) {
  const { data } = ctx;
  const W = 630, H = 400;
  const items = [
    ['commits', data.totals.commits],
    ['PRs', data.totals.prs],
    ['issues', data.totals.issues],
    ['stars', data.totals.stars],
    ['repos', data.totals.repos],
  ];
  const c = new Card({ w: W, h: H, theme: t, period: 12, title: 'GitHub stats', desc: items.map(([l, v]) => `${fmt(v)} ${l}`).join(', ') + (data.sample ? ' (sample data)' : '') });
  c.add(heading(c, 34, 48, 'STATS', 'all time'));
  if (data.sample) c.add(c.sampleBadge(W - 30, 30));

  const ground = 326, block = 16, pitch = 19, maxRows = 10;
  const maxV = Math.max(1, ...items.map(([, v]) => v));
  const colW = (W - 60) / items.length;
  // ground: a row of small squares
  for (let x = 34; x < W - 34; x += 8) c.add(sq(x, ground + 6, 5, t.sq[1], null, 1));
  items.forEach(([label, v], i) => {
    const cx = 30 + colW * (i + 0.5);
    // log scale, so a 3 still shows next to a 3000
    const rows = v <= 0 ? 0 : Math.max(1, Math.round((maxRows * Math.log10(v + 1)) / Math.log10(maxV + 1)));
    const left = cx - (3 * pitch - 3) / 2;
    for (let r = 0; r < rows; r++) {
      const fill = r === rows - 1 ? t.sq[4] : r >= rows - 3 ? t.sq[3] : t.sq[2];
      for (let k = 0; k < 3; k++) {
        c.add(sq(left + k * pitch, ground - (r + 1) * pitch + 3, block, fill, c.a('drop', 0.2 + i * 0.16 + r * 0.07 + k * 0.02), 3));
      }
    }
    const done = 0.2 + i * 0.16 + rows * 0.07 + 0.2;
    c.add(c.text(cx, ground - rows * pitch - 10, fmt(v), { size: 22, weight: 700, anchor: 'middle', cls: c.a('rise', done) }));
    c.add(c.text(cx, ground + 44, label, { size: 15, fill: t.muted, anchor: 'middle', cls: c.a('fade', 0.1 + i * 0.08) }));
  });
  return c;
}

// ---------------------------------------------------------------- 5. languages
export function languages(ctx, t) {
  const { data, langs } = ctx;
  const W = 630, H = 400;
  const palette = [t.sq[4], t.sq[3], t.sq[2], mix(t.sq[2], t.sq[1], 0.55), t.sq[1]];
  const other = mix(t.muted, t.bg, 0.45);
  const list = langs.map((l, i) => ({ ...l, color: l.other ? other : palette[Math.min(i, palette.length - 1)] }));
  const c = new Card({ w: W, h: H, theme: t, period: 12, title: 'Languages', desc: list.map((l) => `${l.name} ${l.squares}%`).join(', ') + (data.sample ? ' (sample data)' : '') });
  c.add(heading(c, 34, 48, 'LANGUAGES', '1 square = 1%'));
  if (data.sample) c.add(c.sampleBadge(W - 30, 30));

  const gx = 34, gy = 88, pitch = 26, size = 22;
  const cells = list.flatMap((l, li) => Array(l.squares).fill(li));
  const firstAt = {};
  for (let i = 0; i < 100; i++) {
    const li = cells[i];
    const x = gx + (i % 10) * pitch, y = gy + Math.floor(i / 10) * pitch;
    const start = 0.15 + i * 0.022;
    if (li === undefined) { c.add(sq(x, y, size, t.sq[0], null, 4)); continue; }
    firstAt[li] ??= start;
    c.add(sq(x, y, size, list[li].color, c.a('pop', start), 4));
  }
  const lx = 330;
  list.forEach((l, i) => {
    const y = 112 + i * 40;
    const s = firstAt[i] ?? 0.2;
    c.add(sq(lx, y - 14, 16, l.color, c.a('pop', s), 3.5));
    c.add(c.text(lx + 28, y, clip(l.name, 16, 170), { size: 16, cls: c.a('fade', s) }));
    c.add(c.text(W - 34, y, `${l.squares}%`, { size: 16, weight: 700, anchor: 'end', cls: c.a('fade', s + 0.05) }));
  });
  if (!list.length) c.add(c.text(lx, 112, 'No language data yet', { size: 16, fill: t.muted }));
  const note = data.sample ? 'by code size' : `by code size, ${data.totals.repos} public repos`;
  c.add(c.text(lx, gy + 10 * pitch - 6, note, { size: 13, fill: t.muted, cls: c.a('fade', 2.2) }));
  return c;
}

// ---------------------------------------------------------------- 6. streak
export function streak(ctx, t) {
  const { data, streak: st } = ctx;
  const days = data.calendar.days;
  const W = 1280, H = 296;
  const c = new Card({
    w: W, h: H, theme: t, period: 14,
    title: 'Contributions in the past year',
    desc: `${fmt(data.calendar.total)} contributions in the past year. Current streak ${st.current.length} days, longest streak ${st.longest.length} days.` + (data.sample ? ' (sample data)' : ''),
  });
  c.add(heading(c, 40, 48, 'CONTRIBUTIONS', 'past year'));
  if (data.sample) c.add(c.sampleBadge(W - 40, 30));

  const gx = 40, gy = 104, pitch = 17, size = 14;
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const inLongest = (d) => st.longest.length && d >= st.longest.start && d <= st.longest.end;
  const hi = t.mode === 'dark' ? t.sq[4] : t.sq[3];
  const step = st.longest.length ? Math.min(0.1, 3.2 / st.longest.length) : 0;
  let k = 0, lastMonth = -1, lastLabelX = -100;
  let squares = '', ring = '';
  days.forEach((d, i) => {
    const slot = i + firstDow;
    const col = Math.floor(slot / 7), row = slot % 7;
    const x = gx + col * pitch, y = gy + row * pitch;
    const month = Number(d.date.slice(5, 7)) - 1;
    if (row === 0 || i === 0) {
      if (month !== lastMonth && x - lastLabelX > 40) {
        c.add(c.text(x, gy - 12, MONTHS[month], { size: 12, fill: t.muted }));
        lastLabelX = x;
      }
      lastMonth = month;
    }
    const appear = 0.1 + col * 0.028 + row * 0.012;
    squares += sq(x, y, size, t.sq[d.level ?? 0], c.a('pop', appear), 3);
    if (inLongest(d.date)) {
      // the longest streak lights up one day at a time
      ring += sq(x + 0.75, y + 0.75, size - 1.5, hi, c.a('pop', 1.9 + k * step), 2.6, ` stroke="${t.text}" stroke-width="1.5"`);
      k++;
    }
  });
  c.add(squares + ring);

  // legend
  const ly = gy + 7 * pitch + 34;
  c.add(c.text(gx, ly, 'Less', { size: 12, fill: t.muted }));
  t.sq.forEach((f, i) => c.add(sq(gx + 42 + i * 17, ly - 11, 13, f, null, 3)));
  c.add(c.text(gx + 42 + 5 * 17 + 6, ly, 'More', { size: 12, fill: t.muted }));
  const rx = gx + 42 + 5 * 17 + 70;
  c.add(sq(rx, ly - 11, 13, hi, null, 2.6, ` stroke="${t.text}" stroke-width="1.5"`));
  c.add(c.text(rx + 22, ly, 'longest streak', { size: 12, fill: t.muted }));

  // numbers
  const px = 1000;
  const blocks = [
    ['TOTAL', fmt(data.calendar.total), prettyRange(days[0].date, days[days.length - 1].date)],
    ['CURRENT STREAK', `${st.current.length} ${st.current.length === 1 ? 'day' : 'days'}`, prettyRange(st.current.start, st.current.end)],
    ['LONGEST STREAK', `${st.longest.length} ${st.longest.length === 1 ? 'day' : 'days'}`, prettyRange(st.longest.start, st.longest.end)],
  ];
  blocks.forEach(([label, value, dates], i) => {
    const y = 80 + i * 68;
    const s = 0.6 + i * 0.25;
    c.add(c.text(px, y, label, { size: 12, fill: t.muted, spacing: 1, cls: c.a('fade', s) }));
    c.add(c.text(px, y + 28, value, { size: 26, weight: 700, fill: i === 2 ? t.accent : t.text, cls: c.a('fade', s + 0.08) }));
    c.add(c.text(px, y + 48, dates, { size: 12, fill: t.muted, cls: c.a('fade', s + 0.14) }));
  });
  return c;
}

// ---------------------------------------------------------------- 7. projects
export function projectsHeading(ctx, t) {
  const W = 1280, H = 112;
  const n = ctx.config.projects.length;
  const c = new Card({ w: W, h: H, theme: t, period: 12, title: 'Projects', desc: `${n} projects I'm building` });
  c.add(heading(c, 40, 48, 'PROJECTS', `${n} repos I'm building`));
  const rand = rng(`projects:${ctx.config.username}`);
  for (let x = 40, i = 0; x + 12 <= W - 40; x += 15, i++) {
    c.add(sq(x, 70, 12, t.sq[randomLevel(rand)], c.a('pop', 0.1 + i * 0.022), 2.5));
  }
  return c;
}

export function project(ctx, t, p, index) {
  const W = 630, H = 220;
  const c = new Card({ w: W, h: H, theme: t, period: 12, title: `${p.name}: ${p.description}`, desc: `${p.language}. ${p.tags.join(', ')}` });
  const rand = rng(`project:${p.name}`);
  // a small square pattern of its own in the corner
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 5; x++) c.add(sq(W - 40 - 5 * 15 + x * 15, 26 + y * 15, 12, t.sq[randomLevel(rand)], c.a('pop', 0.05 + (x + y) * 0.06), 2.5));
  c.add(sq(36, 37, 16, t.accent, c.a('pop', 0), 3.5));
  c.add(c.text(64, 52, clip(p.name, 24, W - 200), { size: 24, weight: 700, cls: c.a('fade', 0.1) }));
  wrap(p.description, 16, W - 72, 3).forEach((line, i) =>
    c.add(c.text(36, 98 + i * 25, line, { size: 16, fill: t.muted, cls: c.a('rise', 0.3 + i * 0.12) })),
  );
  const by = 186;
  c.add(sq(36, by - 12, 13, t.accent, c.a('pop', 0.7), 2.5));
  c.add(c.text(58, by, p.language, { size: 15, cls: c.a('fade', 0.72) }));
  let x = 58 + textWidth(p.language, 15) + 24;
  p.tags.slice(0, 3).forEach((tag, i) => {
    const w = textWidth(tag, 13) + 20;
    if (x + w > W - 30) return;
    c.add(`<g class="${c.a('pop', 0.85 + i * 0.1)}"><rect x="${r1(x)}" y="${by - 18}" width="${r1(w)}" height="26" rx="6" fill="${t.sq[0]}" stroke="${t.border}"/>${c.text(x + w / 2, by, tag, { size: 13, anchor: 'middle' })}</g>`);
    x += w + 10;
  });
  return c;
}

// ---------------------------------------------------------------- 8. links
export function link(ctx, t, l) {
  const W = 320, H = 88;
  const c = new Card({ w: W, h: H, theme: t, period: 11, title: l.label, desc: `${l.label}: ${l.url}` });
  c.add(`<g class="${c.a('pop', 0.1)}">${drawIcon(l.icon, 26, 27, 34, t.text)}</g>`);
  c.add(c.text(80, 52, clip(l.label, 21, 160), { size: 21, weight: 700, cls: c.a('fade', 0.2) }));
  // a chevron made of squares
  const chevron = [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4]];
  chevron.forEach(([x, y], i) => c.add(sq(W - 62 + x * 9, 22 + y * 9, 7, t.sq[2 + (x === 2 ? 2 : x)], c.a('pop', 0.3 + x * 0.1 + i * 0.02), 1.5)));
  return c;
}

// ---------------------------------------------------------------- 9. footer
export function footer(ctx, t) {
  const { config } = ctx;
  const W = 1280, H = 232;
  const c = new Card({ w: W, h: H, theme: t, period: 14, timeline: { spread: 0.2 }, title: 'git push origin main: Everything up-to-date', desc: config.footer });
  const x0 = 60;
  const cmd = 'git push origin main';
  const y1 = 72;
  c.add(c.text(x0, y1, '$', { size: 20, weight: 700, fill: t.accent, cls: c.a('show', 0.1) }));
  const cx = x0 + textWidth('$ ', 20);
  const tw = textWidth(cmd, 20);
  const typeDur = cmd.length * 0.055;
  c.add(c.text(cx, y1, cmd, { size: 20, cls: c.a('show', 0.1) }));
  // the cover that slides off the command, letter by letter
  c.style += `.cv{transform-origin:right center}`;
  c.add(`<rect x="${r1(cx - 1)}" y="${y1 - 20}" width="${r1(tw + 2)}" height="28" fill="${t.bg}" opacity="0" class="${c.a('type', 0.4, { n: cmd.length, dur: typeDur })} cv"/>`);
  const typed = 0.4 + typeDur;
  c.add(`<rect x="${r1(cx + tw + 4)}" y="${y1 - 17}" width="11" height="21" rx="2" fill="${t.accent}" class="${c.a('blink', typed)}"/>`);

  const remote = `To github.com/${config.username}/${config.username}.git`;
  c.add(c.text(x0, 110, remote, { size: 16, fill: t.muted, cls: c.a('fade', typed + 0.2) }));

  const bars = 60, pitch = (W - 2 * x0 + 4) / bars, s = pitch - 4;
  const barStart = typed + 0.5;
  for (let i = 0; i < bars; i++) {
    const x = x0 + i * pitch;
    c.add(sq(x, 130, s, t.sq[0], null, 3));
    c.add(sq(x, 130, s, i > bars * 0.85 ? t.sq[4] : t.accent, c.a('pop', barStart + i * 0.025), 3));
  }
  const done = barStart + bars * 0.025 + 0.15;
  c.add(c.text(x0, 192, 'Everything up-to-date', { size: 20, weight: 700, fill: t.accent, cls: c.a('rise', done) }));
  if (config.footer) c.add(c.text(W - x0, 192, config.footer, { size: 15, fill: t.muted, anchor: 'end', cls: c.a('fade', done + 0.15) }));
  return c;
}
