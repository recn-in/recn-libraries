// The trust boundary: validates every set and cleans every SVG.
//   node scripts/check.mjs            fail if anything is invalid or not clean
//   node scripts/check.mjs --fix      write cleaned SVGs back
//   node scripts/check.mjs --base REF also refuse deleted/renamed icons vs REF
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { optimize } from 'svgo';
import config from './svgo.config.mjs';

export const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const LICENSES = ['MIT', 'ISC', 'Apache-2.0', 'CC0-1.0', 'CC-BY-4.0'];
export const MAX_BYTES = 64 * 1024;
const local = (name) => name.slice(name.indexOf(':') + 1).toLowerCase();
const badUrl = (v) => [...v.matchAll(/url\(\s*['"]?([^'")\s]*)/gi)].some((m) => !m[1].startsWith('#'));

export const clean = (svg) => optimize(svg, config).data;

// Reasons an SVG is unsafe, read from svgo's own parse of it.
// `final` adds the rules for the cleaned form: a root viewBox and the size cap.
export function problems(svg, final = true) {
  const out = new Set();
  let viewBox = false;
  const inspect = {
    name: 'inspect',
    fn: () => ({
      element: {
        enter(node, parent) {
          const tag = local(node.name);
          if (['script', 'foreignobject', 'image'].includes(tag)) out.add(`has <${node.name}>`);
          if (tag === 'style') {
            const css = node.children.map((c) => c.value ?? '').join('');
            if (/@import/i.test(css) || badUrl(css)) out.add('has <style> loading an external resource');
          }
          if (parent.type === 'root' && node.attributes.viewBox) viewBox = true;
          for (const [name, value] of Object.entries(node.attributes)) {
            if (local(name).startsWith('on')) out.add(`has ${name} attribute`);
            if (local(name) === 'href' && !value.startsWith('#')) out.add(`has ${name} not starting with #`);
            if (badUrl(value)) out.add(`has ${name} with an external url()`);
          }
        },
      },
    }),
  };
  try {
    optimize(svg, { plugins: [inspect] });
  } catch (e) {
    return [`does not parse: ${e.message.split('\n')[0]}`];
  }
  if (!final) return [...out];
  if (!viewBox) out.add('has no viewBox on the root <svg>');
  if (Buffer.byteLength(svg) > MAX_BYTES) out.add(`is over ${MAX_BYTES / 1024} KB`);
  return [...out];
}

// Cleans one SVG and lists why it is refused (empty when it is fine).
export function verdict(raw) {
  // The cleaned form is svgo's fixed point: a few files need more than one run.
  let cleaned = raw;
  let stable = false;
  try {
    for (let i = 0; i < 5 && !stable; i++) {
      const next = clean(cleaned);
      stable = next === cleaned;
      cleaned = next;
    }
  } catch (e) {
    return { why: [`does not parse: ${e.message.split('\n')[0]}`] };
  }
  const why = new Set([...problems(raw, false), ...problems(cleaned)]);
  if (!stable) why.add('cleaning is not stable; svgo output still changes after 5 runs');
  return { cleaned, why: [...why] };
}

export const setIds = () => (existsSync('sets') ? readdirSync('sets').filter((d) => !d.startsWith('.')).sort() : []);
export const iconNames = (set) =>
  readdirSync(`sets/${set}/icons`).filter((f) => !f.startsWith('.')).sort();

function checkSetJson(set, icons) {
  const errs = [];
  let meta;
  try {
    meta = JSON.parse(readFileSync(`sets/${set}/set.json`, 'utf8'));
  } catch (e) {
    return [`set.json is missing or not valid JSON (${e.message.split('\n')[0]})`];
  }
  const str = (v) => typeof v === 'string' && v.trim() !== '';
  const map = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!ID.test(set)) errs.push('set id does not match ^[a-z0-9]+(-[a-z0-9]+)*$');
  if (!str(meta.name)) errs.push('set.json needs a name');
  if (typeof meta.description !== 'string') errs.push('set.json needs a description');
  if (!LICENSES.includes(meta.license)) errs.push(`licence ${JSON.stringify(meta.license)} is not one of ${LICENSES.join(', ')}`);
  if (!Array.isArray(meta.authors) || !meta.authors.length || !meta.authors.every((a) => map(a) && str(a.name)))
    errs.push('set.json needs authors: [{"name": …}]');
  let https = false;
  try { https = new URL(meta.source).protocol === 'https:'; } catch {}
  if (!https) errs.push('source is not an https URL');
  if (icons.size < 3) errs.push(`has ${icons.size} icons; a set needs at least 3`);
  if (meta.tags !== undefined && !(map(meta.tags) && Object.values(meta.tags).every((t) => Array.isArray(t) && t.every(str))))
    errs.push('tags must map icon names to arrays of strings');
  for (const name of Object.keys(map(meta.tags) ? meta.tags : {}))
    if (!icons.has(name)) errs.push(`tags names ${name}, which is not an icon`);
  if (meta.aliases !== undefined && !map(meta.aliases)) errs.push('aliases must map old names to icon names');
  for (const [from, to] of Object.entries(map(meta.aliases) ? meta.aliases : {})) {
    if (!ID.test(from)) errs.push(`alias ${from} does not match the id rule`);
    if (!icons.has(to)) errs.push(`alias ${from} points at ${to}, which is not an icon`);
  }
  if (meta.deprecated !== undefined && !(Array.isArray(meta.deprecated) && meta.deprecated.every(str)))
    errs.push('deprecated must be an array of icon names');
  for (const name of Array.isArray(meta.deprecated) ? meta.deprecated : [])
    if (!icons.has(name)) errs.push(`deprecated names ${name}, which is not an icon`);
  return errs;
}

// A merged icon may only disappear if set.json now aliases or deprecates it.
function checkPermanence(base) {
  const errs = [];
  const diff = execFileSync('git', ['diff', '--name-status', '--find-renames', `${base}...HEAD`, '--', 'sets'], { encoding: 'utf8' });
  for (const line of diff.split('\n').filter(Boolean)) {
    const [status, path] = line.split('\t');
    const m = path.match(/^sets\/([^/]+)\/icons\/([^/]+)\.svg$/);
    if (!m || !/^[DR]/.test(status)) continue;
    let meta = {};
    try { meta = JSON.parse(readFileSync(`sets/${m[1]}/set.json`, 'utf8')); } catch {}
    const kept = Object.hasOwn(meta.aliases ?? {}, m[2]) || (meta.deprecated ?? []).includes(m[2]);
    if (!kept) errs.push(`${path}: deleted or renamed; add it to aliases or deprecated in sets/${m[1]}/set.json`);
  }
  return errs;
}

function main(args) {
  const fix = args.includes('--fix');
  const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : null;
  const errs = [];
  let count = 0;
  for (const set of setIds()) {
    if (!existsSync(`sets/${set}/icons`)) { errs.push(`sets/${set}: has no icons/ folder`); continue; }
    const files = iconNames(set);
    const icons = new Set();
    for (const file of files) {
      const path = `sets/${set}/icons/${file}`;
      const name = file.replace(/\.svg$/, '');
      if (!file.endsWith('.svg')) { errs.push(`${path}: is not an .svg file`); continue; }
      if (!ID.test(name)) errs.push(`${path}: name does not match ^[a-z0-9]+(-[a-z0-9]+)*$`);
      icons.add(name);
      count++;
      const raw = readFileSync(path, 'utf8');
      const { cleaned, why } = verdict(raw);
      if (why.length) { for (const w of why) errs.push(`${path}: ${w}`); continue; }
      if (cleaned !== raw) {
        if (fix) writeFileSync(path, cleaned);
        else errs.push(`${path}: is not clean; run node scripts/check.mjs --fix`);
      }
    }
    for (const e of checkSetJson(set, icons)) errs.push(`sets/${set}/set.json: ${e}`);
  }
  if (base) errs.push(...checkPermanence(base));
  for (const e of errs) console.log(e);
  console.log(`${errs.length ? 'FAIL' : 'ok'}: ${setIds().length} sets, ${count} icons, ${errs.length} problems`);
  process.exit(errs.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
