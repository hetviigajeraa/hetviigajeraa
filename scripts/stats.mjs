// Saves the numbers shown in the profile: node stats.mjs USERNAME
// Contributions come from the public contribution calendar. Languages come from GitHub's API:
// bytes of code in public repositories that are not archived or forked.
import fs from 'node:fs';
import path from 'node:path';

const user = process.argv[2];
const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
const page = await (await get(`https://github.com/users/${user}/contributions`)).text();
const contributions = Number(page.match(/([\d,]+)\s+contributions?\s+in the last year/)[1].replace(/,/g, ''));
const cells = [...page.matchAll(/data-date="([\d-]+)" id="contribution-day-component-(\d)-(\d+)" data-level="(\d)"/g)];
if (cells.length < 360) throw new Error(`only ${cells.length} days found, the page layout may have changed`);
const days = cells.map(([, date, day, week, level]) => ({ date, day: +day, week: +week, level: +level })).sort((a, b) => a.date.localeCompare(b.date));

const repos = await (await get(`https://api.github.com/users/${user}/repos?per_page=100`)).json();
const bytes = {};
for (const map of await Promise.all(repos.filter((r) => !r.archived && !r.fork).map(async (r) => (await get(r.languages_url)).json())))
  for (const [name, n] of Object.entries(map)) bytes[name] = (bytes[name] ?? 0) + n;
const total = Object.values(bytes).reduce((a, b) => a + b, 0);
const languages = Object.entries(bytes).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, n]) => [name, Math.round(n / total * 1000) / 10]);
languages.push(['Other', Math.round((100 - languages.reduce((a, [, v]) => a + v, 0)) * 10) / 10]);
fs.writeFileSync(path.join(import.meta.dirname, 'stats.json'), JSON.stringify({ date: days.at(-1).date, contributions, repos: repos.length, languages, days }) + '\n');
console.log(JSON.stringify({ contributions, repos: repos.length, languages }));
