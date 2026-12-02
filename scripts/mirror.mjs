// Imports the open icon sets from the npm packages pinned in package.json
// (optionalDependencies) into sets/. Never deletes a merged icon: one that
// upstream dropped is listed in deprecated instead.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ID, verdict } from './check.mjs';

const pkg = (p) => `node_modules/${p}`;
const json = (p) => JSON.parse(readFileSync(pkg(p), 'utf8'));
const svgs = (dir) => readdirSync(pkg(dir)).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));
const BRANDS = 'Brand logos are trademarks of their owners.';

// Each source yields [upstream name, file under node_modules, tags[]].
const SOURCES = [
  {
    id: 'lucide',
    meta: { name: 'Lucide', description: 'Clean, consistent outline icons on a 24 px grid.', license: 'ISC',
      authors: [{ name: 'Lucide Contributors', url: 'https://lucide.dev' }], source: 'https://github.com/lucide-icons/lucide' },
    icons() {
      const tags = existsSync(pkg('lucide-static/tags.json')) ? json('lucide-static/tags.json') : {};
      return svgs('lucide-static/icons').map((n) => [n, `lucide-static/icons/${n}.svg`, tags[n]]);
    },
  },
  {
    id: 'tabler',
    meta: { name: 'Tabler Icons', description: 'Outline icons on a 24 px grid with a 2 px stroke.', license: 'MIT',
      authors: [{ name: 'Paweł Kuna', url: 'https://tabler.io/icons' }], source: 'https://github.com/tabler/tabler-icons' },
    icons() {
      const meta = json('@tabler/icons/icons.json');
      return svgs('@tabler/icons/icons/outline').map((n) => [n, `@tabler/icons/icons/outline/${n}.svg`, meta[n]?.tags]);
    },
  },
  {
    id: 'phosphor',
    meta: { name: 'Phosphor', description: 'A flexible icon family, regular weight.', license: 'MIT',
      authors: [{ name: 'Phosphor Icons', url: 'https://phosphoricons.com' }], source: 'https://github.com/phosphor-icons/core' },
    async icons() {
      const { icons } = await import('@phosphor-icons/core');
      const tags = Object.fromEntries(icons.map((i) => [i.name, i.tags.filter((t) => !t.startsWith('*'))]));
      return svgs('@phosphor-icons/core/assets/regular').map((n) => [n, `@phosphor-icons/core/assets/regular/${n}.svg`, tags[n]]);
    },
  },
  {
    id: 'material-symbols',
    currentColor: true,
    meta: { name: 'Material Symbols', description: "Google's Material Symbols, outlined, unfilled, weight 400.", license: 'Apache-2.0',
      authors: [{ name: 'Google', url: 'https://fonts.google.com/icons' }], source: 'https://github.com/google/material-design-icons' },
    icons: () =>
      svgs('@material-symbols/svg-400/outlined').filter((n) => !n.endsWith('-fill'))
        .map((n) => [n, `@material-symbols/svg-400/outlined/${n}.svg`, []]),
  },
  {
    id: 'devicon',
    meta: { name: 'devicon', description: `Logos of programming languages and development tools, in colour. ${BRANDS}`, license: 'MIT',
      authors: [{ name: 'devicon contributors', url: 'https://devicon.dev' }], source: 'https://github.com/devicons/devicon' },
    icons() {
      const meta = Object.fromEntries(json('devicon/devicon.json').map((i) => [i.name, [...(i.tags ?? []), ...(i.altnames ?? [])]]));
      return readdirSync(pkg('devicon/icons'))
        .filter((n) => existsSync(pkg(`devicon/icons/${n}/${n}-original.svg`)))
        .map((n) => [n, `devicon/icons/${n}/${n}-original.svg`, meta[n]]);
    },
  },
  {
    id: 'simple-icons',
    currentColor: true,
    meta: { name: 'Simple Icons', description: `Logos of popular brands, one colour. ${BRANDS}`, license: 'CC0-1.0',
      authors: [{ name: 'Simple Icons Collaborators', url: 'https://simpleicons.org' }], source: 'https://github.com/simple-icons/simple-icons' },
    icons() {
      const meta = Object.fromEntries(json('simple-icons/data/simple-icons.json').map((i) => [i.slug, [i.title, ...(i.aliases?.aka ?? [])]]));
      return svgs('simple-icons/icons').map((n) => [n, `simple-icons/icons/${n}.svg`, meta[n]]);
    },
  },
];

const toId = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const normTags = (tags = []) => [...new Set(tags.map((t) => String(t).toLowerCase().trim()).filter(Boolean))].sort();
// Icons without a fill paint black; give the root currentColor so they stay monochrome.
const withCurrentColor = (svg) => svg.replace(/<svg\b([^>]*)>/, (m, a) => (/\sfill\s*=/.test(a) ? m : `<svg${a} fill="currentColor">`));

for (const src of SOURCES) {
  const dir = `sets/${src.id}`;
  mkdirSync(`${dir}/icons`, { recursive: true });
  const old = existsSync(`${dir}/set.json`) ? JSON.parse(readFileSync(`${dir}/set.json`, 'utf8')) : {};
  const tags = {};
  const written = new Set();
  let dropped = 0;
  for (const [upstream, file, upTags] of await src.icons()) {
    const name = toId(upstream);
    const drop = (why) => { console.log(`${src.id}: dropped ${upstream}: ${why}`); dropped++; };
    if (!ID.test(name)) { drop('name does not map to an id'); continue; }
    if (written.has(name)) { drop(`maps to ${name}, already taken`); continue; }
    let raw = readFileSync(pkg(file), 'utf8');
    if (src.currentColor) raw = withCurrentColor(raw);
    const { cleaned, why } = verdict(raw);
    if (why.length) { drop(why.join('; ')); continue; }
    writeFileSync(`${dir}/icons/${name}.svg`, cleaned);
    written.add(name);
    const t = normTags([...(upTags ?? []), ...(old.tags?.[name] ?? [])]);
    if (t.length) tags[name] = t;
  }
  const gone = readdirSync(`${dir}/icons`).map((f) => f.replace(/\.svg$/, '')).filter((n) => !written.has(n));
  for (const n of gone) if (old.tags?.[n]) tags[n] = old.tags[n];
  const aliases = old.aliases ?? {};
  const deprecated = [...new Set([...(old.deprecated ?? []), ...gone])].sort();
  const sortedTags = Object.fromEntries(Object.keys(tags).sort().map((k) => [k, tags[k]]));
  writeFileSync(`${dir}/set.json`, `${JSON.stringify({ ...src.meta, tags: sortedTags, aliases, deprecated }, null, 2)}\n`);
  console.log(`${src.id}: ${written.size} icons, ${dropped} dropped, ${gone.length} kept as deprecated`);
}
