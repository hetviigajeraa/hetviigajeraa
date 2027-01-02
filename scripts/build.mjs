// Draws every image used in README.md.
//   npm install                        (in this folder)
//   node build.mjs FONTS PORTRAIT.json SCREENSHOTS
// FONTS holds archivo.ttf (Expanded Black), body.ttf (Archivo Medium), mono.ttf and monob.ttf (JetBrains Mono).
// PORTRAIT.json comes from ascii_portrait.py. SCREENSHOTS holds one image per project, named like the project id.
// Words are drawn as outlines, because images on GitHub cannot load web fonts. The portrait stays real text.
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';
import sharp from 'sharp';

const [fontDir, portraitFile, shots] = process.argv.slice(2);
const HERE = import.meta.dirname;
const OUT = path.join(path.dirname(HERE), 'assets');
const C = { sage: '#A3B899', mist: '#C5CDBB', ink: '#141513', white: '#F1ECDF', moss: '#647558', line: '#3A4036' };
const load = (n) => { const b = fs.readFileSync(path.join(fontDir, n + '.ttf')); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const F = { big: load('archivo'), body: load('body'), mono: load('mono'), monob: load('monob') };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const width = (f, s, size) => F[f].getAdvanceWidth(s, size);
const fit = (f, s, w, max) => Math.min(max, w / width(f, s, 1));
const t = (f, s, x, y, size, fill, anchor = 'start') => {
  const x0 = anchor === 'end' ? x - width(f, s, size) : anchor === 'middle' ? x - width(f, s, size) / 2 : x;
  return `<path fill="${fill}" d="${F[f].getPath(s, x0, y, size).toPathData(1)}"/>`;
};
const rect = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
// Breaks a list of pieces into lines that fit the width.
const flow = (f, parts, glue, size, w) => parts.reduce((lines, part) => {
  const last = lines.at(-1), next = last ? last + glue + part : part;
  if (last && width(f, next, size) > w) lines.push(part); else lines[lines.length - 1] = next;
  return lines;
}, ['']);
// Eight-point asterisk, the mark used across the profile.
const star = (x, y, r, fill) => `<g stroke="${fill}" stroke-width="${r * 0.34}">` + [0, 45, 90, 135].map((a) => `<path d="M${x - r} ${y}H${x + r}" transform="rotate(${a} ${x} ${y})"/>`).join('') + '</g>';
const BLINK = '<style>@keyframes b{50%{opacity:0}}.c{animation:b 1.2s steps(1) infinite}@media(prefers-reduced-motion:reduce){.c{animation:none}}</style>';
const svg = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><title>${esc(title)}</title>${body}</svg>\n`;
const save = (n, s) => { fs.writeFileSync(path.join(OUT, n), s); console.log(n, Math.round(s.length / 1024) + ' KB'); };

// ---------------------------------------------------------------- portrait
const P = JSON.parse(fs.readFileSync(portraitFile, 'utf8'));
const PW = Math.max(...P.lines.map((l) => l.length)) * 6, PH = P.lines.length * 10;
// The slight opacity turns off coloured text smoothing on Windows.
const portrait = (x, y, w) => {
  let out = `<g transform="translate(${x} ${y}) scale(${(w / PW).toFixed(4)})" font-family="ui-monospace,'JetBrains Mono',Consolas,Menlo,'DejaVu Sans Mono',monospace" font-size="10" font-weight="700" opacity=".99" xml:space="preserve" style="white-space:pre">`;
  P.colours.forEach((colour, tone) => {
    out += `<g fill="${colour}">`;
    P.lines.forEach((line, row) => {
      // Short gaps stay inside one text element; long gaps start a new one, which keeps every column in place.
      const layer = [...line].map((c, i) => (P.levels[row][i] === tone ? c : ' ')).join('');
      for (const m of layer.matchAll(/\S(?:(?! {4}).)*/g)) {
        const s = m[0].trimEnd().replaceAll(' ', '\u00a0'); // ordinary spaces would collapse
        out += `<text x="${m.index * 6}" y="${row * 10 + 8}"${s.length > 1 ? ` textLength="${s.length * 6}"` : ''}>${esc(s)}</text>`;
      }
    });
    out += '</g>';
  });
  return out + '</g>';
};
fs.writeFileSync(path.join(OUT, 'ascii-portrait.txt'), P.lines.join('\n') + '\n');
save('ascii-portrait.svg', svg(PW + 60, PH + 60, 'ASCII portrait of Hetvi Gajera', rect(0, 0, PW + 60, PH + 60, C.ink) + portrait(30, 30, PW)));

// ---------------------------------------------------------------- hero
const facts = [['role', 'creative developer /'], ['', 'software engineer'], ['study', 'BSc Information Technology'], ['base', 'India'], ['code', 'front end, full stack'], ['also', 'AI apps, UI/UX, visual design'], ['status', 'always experimenting']];
const card = (x, y, w, size) => {
  const lh = size * 1.72, h = 52 + facts.length * lh + size * 1.3;
  return { h, s: rect(x + 12, y + 12, w, h, C.white) + rect(x, y, w, h, C.sage) + rect(x, y, w, 40, C.ink) + rect(x, y, w, h, 'none', `stroke="${C.ink}" stroke-width="4"`)
    + t('monob', 'hetvi@developer', x + 20, y + 27, 18, C.white) + t('monob', '[*]', x + w - 20, y + 27, 18, C.sage, 'end')
    + facts.map(([k, v], i) => t('mono', k, x + 20, y + 52 + (i + 1) * lh, size, C.ink) + t('monob', v, x + 20 + size * 4.9, y + 52 + (i + 1) * lh, size, C.ink)).join('') };
};
const LINE = 'I build digital products at the intersection of engineering, design and technology.'.split(' ');
const HERO = 'ASCII portrait of Hetvi Gajera drawn in text characters, next to the name and an identity card';
{
  const W = 1280, H = 800, X = 660;
  const name = fit('big', 'GAJERA', W - X - 60, 200), y1 = 48 + name * 0.7, y2 = y1 + name * 0.84;
  const says = 'building digital experiences';
  let b = BLINK + rect(0, 0, W, H, C.ink) + portrait(-14, 62, 690) + rect(X, 0, W - X, 372, C.white);
  b += t('big', 'HETVI', X + 28, y1, name, C.ink) + t('big', 'GAJERA', X + 28, y2, name, C.ink);
  flow('body', LINE, ' ', 29, 570).forEach((l, i) => { b += t('body', l, X + 34, y2 + 58 + i * 37, 29, C.ink); });
  b += card(X + 64, 416, 520, 21).s + star(X, 372, 46, C.sage);
  b += t('monob', '$ whoami', 28, 38, 19, C.sage) + t('mono', `${PW / 6} x ${PH / 10} characters, 0 pixels`, X - 26, 38, 16, C.mist, 'end');
  b += t('monob', '>', 28, H - 24, 20, C.sage) + t('mono', says, 52, H - 24, 20, C.white) + rect(60 + width('mono', says, 20), H - 41, 12, 22, C.sage, 'class="c"');
  save('hero.svg', svg(W, H, HERO, b));
}
{
  const W = 720, name = fit('big', 'GAJERA', W - 64, 240), y1 = 40 + name * 0.7, y2 = y1 + name * 0.84, lines = flow('body', LINE, ' ', 36, W - 80);
  const top = Math.round(y2 + 40 + lines.length * 46 + 24), cy = Math.round(top + 76 + W * PH / PW - 20);
  const k = card(32, cy, W - 76, 25), H = Math.round(cy + k.h + 44);
  const b = BLINK + rect(0, 0, W, H, C.ink) + rect(0, 0, W, top, C.white) + t('big', 'HETVI', 28, y1, name, C.ink) + t('big', 'GAJERA', 28, y2, name, C.ink)
    + lines.map((l, i) => t('body', l, 34, y2 + 58 + i * 46, 36, C.ink)).join('') + t('monob', '$ whoami', 32, top + 50, 24, C.sage)
    + rect(44 + width('monob', '$ whoami', 24), top + 29, 14, 26, C.sage, 'class="c"') + portrait(0, top + 76, W) + k.s + star(W - 70, top, 44, C.sage);
  save('hero-mobile.svg', svg(W, H, HERO, b));
}

// ---------------------------------------------------------------- section titles, one per theme
for (const [id, n, title] of [['about', '01', 'About'], ['arsenal', '02', 'Technical arsenal'], ['projects', '03', 'Selected projects'], ['numbers', '04', 'In numbers'], ['exploring', '05', 'Exploring now'], ['connect', '06', 'Connect']])
  for (const [mode, ink] of [['light', C.ink], ['dark', C.white]]) {
    const w = Math.ceil(74 + width('big', title, 46) + 44);
    save(`title-${id}-${mode}.svg`, svg(w, 56, title, rect(0, 6, 56, 42, C.sage) + t('monob', n, 28, 36, 25, C.ink, 'middle') + t('big', title, 74, 44, 46, ink) + star(w - 18, 18, 11, C.sage)));
  }

// ---------------------------------------------------------------- technical arsenal
const STACK = [
  ['Languages', ['JavaScript', 'TypeScript', 'Java', 'Python', 'SQL', 'HTML', 'CSS']], ['Front end', ['React', 'Next.js', 'Vite', 'Tailwind CSS', 'GSAP', 'Motion']],
  ['Back end', ['Node.js', 'Express', 'FastAPI', 'Flask', 'Spring Boot']], ['Databases', ['PostgreSQL', 'Supabase', 'Neon', 'MongoDB', 'MySQL']],
  ['AI', ['Agentic apps', 'LangGraph', 'Gemini', 'Computer vision']], ['Tools', ['Git', 'GitHub', 'Vercel', 'Cloudflare', 'Antigravity']],
  ['Design', ['Figma', 'Illustrator', 'Photoshop', 'Canva']],
];
for (const [file, W, label, size, small] of [['arsenal.svg', 1280, 270, 31, 20], ['arsenal-mobile.svg', 720, 0, 37, 24]]) {
  let y = 0, b = '';
  STACK.forEach(([group, items], i) => {
    const left = 36 + label, lines = flow('body', items, '  /  ', size, W - left - 30), lh = size * 1.35;
    const h = Math.round((label ? 34 : 72) + lines.length * lh);
    b += rect(0, y, W, h, i % 2 ? '#E4E5D7' : C.white) + (i ? rect(0, y, W, 2, C.ink) : '');
    b += t('monob', String.fromCharCode(97 + i) + ')', 36, y + 26 + small, small, C.moss) + t('monob', group, 36 + small * 2, y + 26 + small, small, C.ink);
    lines.forEach((l, j) => { b += t('body', l, left, y + (label ? 13 : 56) + (j + 1) * lh - 6, size, C.ink); });
    y += h;
  });
  save(file, svg(W, y, STACK.map(([g, i]) => `${g}: ${i.join(', ')}`).join('. '), b + rect(0, 0, 10, y, C.sage) + rect(1, 1, W - 2, y - 2, 'none', `stroke="${C.ink}" stroke-width="2"`)));
}

// ---------------------------------------------------------------- numbers
const S = JSON.parse(fs.readFileSync(path.join(HERE, 'stats.json'), 'utf8'));
const MARK = ['\u00b7', '+', 'x', '#', '@'], TONE = ['#5A6353', C.moss, C.mist, C.white, C.sage];
const shares = S.languages, LC = [C.sage, C.mist, C.white, C.moss, '#8A8F86', '#5A6353', C.line];
const when = new Date(S.date + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const statTitle = `${S.contributions} contributions in the last year and ${S.repos} public repositories on ${when}. Languages: ${shares.map(([n, v]) => `${n} ${v}%`).join(', ')}`;
const grid = (x, y, cell, size, weeks) => {
  const from = Math.max(...S.days.map((d) => d.week)) + 1 - weeks;
  return S.days.filter((d) => d.week >= from).map((d) => t('monob', MARK[d.level], x + (d.week - from) * cell + cell / 2, y + d.day * cell + size, size, TONE[d.level], 'middle')).join('');
};
const bar = (x, y, w, h) => { let at = x; return shares.map(([, v], i) => { const q = v / 100 * w, s = rect(at.toFixed(1), y, Math.max(2, q - 3).toFixed(1), h, LC[i]); at += q; return s; }).join(''); };
const legend = (x, y, size) => t('mono', 'quiet', x, y, size, C.mist) + MARK.map((m, i) => t('monob', m, x + size * (4 + i * 1.3), y, size * 1.15, TONE[i], 'middle')).join('') + t('mono', 'busy', x + size * 10.2, y, size, C.mist);
{
  const W = 1280, H = 584;
  let b = rect(0, 0, W, H, C.ink) + t('monob', '$ git log --since="1 year ago"', 40, 52, 20, C.sage) + legend(W - 260, 52, 17);
  b += grid(38, 78, 22.7, 21, 53) + rect(40, 262, W - 80, 2, C.line);
  b += t('big', String(S.contributions), 36, 372, 104, C.white) + t('body', 'contributions in the last year', 42, 408, 23, C.mist);
  b += t('big', String(S.repos), 36, 508, 84, C.sage) + t('body', 'public repositories', 42, 543, 23, C.mist);
  b += t('monob', '$ languages --public', 470, 312, 20, C.sage) + bar(470, 334, W - 510, 58);
  shares.forEach(([n, v], i) => { const x = 470 + (i % 4) * 196, y = 434 + Math.floor(i / 4) * 44; b += rect(x, y - 15, 14, 14, LC[i]) + t('body', n, x + 24, y, 20, C.white) + t('mono', v + '%', x + 31 + width('body', n, 20), y, 16, C.mist); });
  save('numbers.svg', svg(W, H, statTitle, b + t('mono', `counted on ${when}`, W - 40, 543, 17, C.mist, 'end')));
}
{
  const W = 720, H = 670 + shares.length * 46;
  let b = rect(0, 0, W, H, C.ink) + t('monob', '$ git log', 36, 58, 27, C.sage) + legend(W - 316, 58, 22) + grid(34, 88, 25, 23, 26) + t('mono', 'last six months', 36, 300, 23, C.mist);
  b += t('big', String(S.contributions), 34, 430, 120, C.white) + t('body', 'contributions, last year', 38, 470, 28, C.mist) + t('big', String(S.repos), 430, 430, 120, C.sage) + t('body', 'public repositories', 434, 470, 28, C.mist);
  b += t('monob', '$ languages --public', 36, 548, 27, C.sage) + bar(36, 572, W - 72, 58);
  shares.forEach(([n, v], i) => { const y = 684 + i * 46; b += rect(36, y - 21, 20, 20, LC[i]) + t('body', n, 72, y, 30, C.white) + t('mono', v + '%', W - 36, y, 26, C.mist, 'end'); });
  save('numbers-mobile.svg', svg(W, H, statTitle, b));
}

// ---------------------------------------------------------------- project cards
const PROJECTS = [
  ['safesos', ['SafeSOS'], 'live', 'emergency response'], ['la-joie', ['La Joie'], 'web design', 'a dessert truck, by scroll'],
  ['kandid', ['Kandid', 'Photobooth'], 'client, live', 'photo strips in the browser', 'Kandid Photobooth'], ['serp-ai', ['SERP AI'], 'research', 'agentic SEO audits'],
  ['designer-diary', ['Designer', 'Diary'], 'e-commerce', 'fashion, via WhatsApp'], ['campus-bite', ['Campus', 'Bite'], '2nd, hackathon', 'food without the queue', 'CampusBite'],
  ['fruit-fury', ['Fruit', 'Fury'], 'browser game', 'slice it with a finger', 'Fruit Fury'], ['portfolio', ['Port', 'folio'], 'live', '26 projects, one thread', 'Portfolio'],
  ['vellard', ['Vellard'], '3D, concept', 'a tower you can walk through'], ['crime-portal', ['Crime', 'Analytics'], 'academic', 'case management'],
];
const shot = (id, w, h) => sharp(path.join(shots, fs.readdirSync(shots).find((n) => path.parse(n).name === id))).resize(w, h, { fit: 'cover', position: id === 'crime-portal' ? 'left top' : 'top' }).png().toBuffer();
for (const [i, [id, words, tag, note, joined]] of PROJECTS.entries()) for (const mobile of [false, true]) {
  const W = mobile ? 720 : 1280, H = mobile ? 730 : 520, iw = mobile ? 720 : 800, ih = mobile ? 450 : 520;
  const left = !mobile && i % 2 === 1, x0 = mobile ? 34 : left ? iw + 46 : 36, room = mobile ? 650 : 398;
  const title = mobile ? [joined ?? words.join(' ')] : words;
  const size = Math.min(...title.map((w) => fit('big', w, room, mobile ? 92 : 96)));
  const ty = mobile ? ih + 68 : 62, ts = mobile ? 26 : 19;
  let b = rect(0, 0, W, H, C.ink) + (mobile ? rect(0, ih, W, 10, C.sage) : rect(left ? iw : W - iw - 10, 0, 10, H, C.sage));
  b += t('monob', String(i + 1).padStart(2, '0'), x0, ty, mobile ? 30 : 24, C.sage) + rect(x0 + 60, ty - ts - 5, width('monob', tag, ts) + 24, ts + 16, C.sage) + t('monob', tag, x0 + 72, ty - 1, ts, C.ink);
  title.forEach((w, j) => { b += t('big', w, x0 - 3, mobile ? ih + 175 : H - 84 - (title.length - 1 - j) * size * 0.92, size, C.white); });
  b += t('mono', note, x0, mobile ? H - 42 : H - 36, mobile ? 28 : 20, C.mist);
  await sharp(Buffer.from(svg(W, H, id, b))).composite([{ input: await shot(id, iw, ih), left: mobile || left ? 0 : W - iw, top: 0 }]).webp({ quality: 82 }).toFile(path.join(OUT, `project-${id}${mobile ? '-mobile' : ''}.webp`));
}

// ---------------------------------------------------------------- signature
save('signature.svg', svg(1280, 170, 'Hetvi Gajera, signing off', rect(0, 0, 1280, 170, C.white) + `<path d="M0 122C190 20 330 150 520 96S800 30 900 92S1130 150 1280 58" fill="none" stroke="${C.sage}" stroke-width="7"/>`
  + t('big', 'hetvi', 34, 116, 116, C.ink) + star(34 + width('big', 'hetvi', 116) + 40, 52, 26, C.ink) + t('monob', '$ exit', 1244, 142, 22, C.ink, 'end') + t('mono', 'engineering | design | AI', 1244, 40, 22, C.ink, 'end')));
