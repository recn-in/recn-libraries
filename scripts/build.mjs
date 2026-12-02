// Writes dist/index.json and dist/<set>.json from sets/ (run after check.mjs).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { iconNames, setIds } from './check.mjs';

const tag = process.env.RELEASE_TAG;
if (!tag) throw new Error('RELEASE_TAG is not set');

// Every colour value in attributes or CSS; monochrome if all are currentColor or none.
const COLOR = /\b(?:fill|stroke|stop-color|flood-color|lighting-color|color)\s*[=:]\s*["']?\s*([^"';}>\s]+)/gi;
const monochrome = (svg) => [...svg.matchAll(COLOR)].every((m) => ['currentcolor', 'none'].includes(m[1].toLowerCase()));

const sortKeys = (v) =>
  Array.isArray(v) ? v.map(sortKeys)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]))
  : v;
const write = (file, data) => writeFileSync(`dist/${file}`, JSON.stringify(sortKeys(data)));

const sets = setIds();
rmSync('dist', { recursive: true, force: true });
if (!sets.length) {
  console.log('no sets; nothing to build');
  process.exit(0);
}
mkdirSync('dist');
const index = { format: 1, tag, sets: [] };
for (const id of sets) {
  const meta = JSON.parse(readFileSync(`sets/${id}/set.json`, 'utf8'));
  const names = iconNames(id).map((f) => f.replace(/\.svg$/, ''));
  const icons = {};
  for (const name of names) {
    const svg = readFileSync(`sets/${id}/icons/${name}.svg`, 'utf8');
    icons[name] = {
      svg,
      hash: createHash('sha256').update(svg, 'utf8').digest('hex'),
      viewBox: svg.match(/^<svg\b[^>]*?\sviewBox="([^"]*)"/)[1],
      monochrome: monochrome(svg),
    };
  }
  write(`${id}.json`, { format: 1, set: id, tag, icons });
  index.sets.push({
    id,
    name: meta.name,
    description: meta.description,
    license: meta.license,
    authors: meta.authors,
    source: meta.source,
    count: names.length,
    aliases: meta.aliases ?? {},
    deprecated: meta.deprecated ?? [],
    icons: Object.fromEntries(names.map((n) => [n, meta.tags?.[n] ?? []])),
  });
}
write('index.json', index);
console.log(`built ${tag}: ${sets.map((s, i) => `${s} ${index.sets[i].count}`).join(', ')}`);
