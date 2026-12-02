# RECN libraries

The icon sets behind the RECN canvas library panel (Margin, Work and
draw.recn.in). Every icon is one cleaned SVG file; every merge to `main`
publishes a GitHub Release that the apps download. There is no server and no
third-party CDN: the repo is the source, the releases are the delivery.

## Layout

```
sets/<set>/set.json          the set's name, licence, authors, source, tags, aliases
sets/<set>/icons/<icon>.svg  one icon, already cleaned
scripts/check.mjs            the validator and cleaner (CI runs it on every PR)
scripts/build.mjs            writes dist/index.json and dist/<set>.json
scripts/mirror.mjs           imports the open upstream sets from npm
```

The open sets (Lucide, Tabler, Phosphor, Material Symbols, devicon, Simple
Icons) are imported by the `mirror` workflow from pinned npm versions; it runs
weekly and pushes a `mirror/<date>` branch when upstream has moved. Anything
else arrives as a pull request: see [CONTRIBUTING.md](CONTRIBUTING.md).

## How the apps read it

1. `https://github.com/recn-in/recn-libraries/releases/latest/download/index.json`
   always redirects to the newest release's index. No GitHub API call, so no
   rate limit.
2. The index names its `tag`. A set bundle is then read from that same tag,
   `https://github.com/recn-in/recn-libraries/releases/download/<tag>/<set>.json`,
   so one session never mixes two releases.

Releases are tagged `YYYY.MM.DD-<run>` (e.g. `2026.12.02-1`). GitHub's release
downloads carry no CORS header, so draw.recn.in reads both through its own
Worker; the native apps fetch them directly and keep the last copy on disk.

## Formats

`sets/<set>/set.json`:

```json
{
  "name": "Lucide",
  "description": "…",
  "license": "ISC",
  "authors": [{ "name": "Lucide Contributors", "url": "https://lucide.dev" }],
  "source": "https://github.com/lucide-icons/lucide",
  "tags": { "server": ["rack", "hardware"] },
  "aliases": {},
  "deprecated": []
}
```

`tags` (icon name → search words), `aliases` (old icon name → new icon name)
and `deprecated` (icon names) are optional.

`index.json` (every set and icon name, for search):

```json
{
  "format": 1,
  "tag": "2026.12.02-1",
  "sets": [{
    "id": "lucide", "name": "Lucide", "description": "…", "license": "ISC",
    "authors": [{ "name": "Lucide Contributors", "url": "https://lucide.dev" }],
    "source": "https://github.com/lucide-icons/lucide",
    "count": 1500, "aliases": {}, "deprecated": [],
    "icons": { "server": ["rack", "hardware"], "cloud": [] }
  }]
}
```

`<set>.json` (every icon of one set):

```json
{
  "format": 1, "set": "lucide", "tag": "2026.12.02-1",
  "icons": {
    "server": { "svg": "<svg …>…</svg>", "hash": "<sha256 hex>", "viewBox": "0 0 24 24", "monochrome": true }
  }
}
```

- `hash` is the SHA-256 (hex) of the cleaned SVG's UTF-8 bytes, so
  `lucide/server@<hash>` names one exact drawing of an icon.
- `monochrome` is true when the SVG paints with no colour other than
  `currentColor` or `none`; the canvas then recolours it with the shape's
  stroke. Multicolour icons draw as they are.
- Keys are sorted, so a release's output is deterministic.

## Ids and permanence

- An icon's id is `<set>/<icon>`, e.g. `lucide/server`. Both parts match
  `^[a-z0-9]+(-[a-z0-9]+)*$`.
- Ids are permanent. CI refuses a pull request that deletes or renames a
  merged icon unless its old name is added to `aliases` (renamed) or
  `deprecated` (retired) in the set's `set.json`. A deprecated icon stays in
  the repo and in every release, so drawings that use it keep working.

## What CI checks

Every SVG is cleaned with SVGO using `scripts/svgo.config.mjs`. Committed files
must already be in their cleaned form (`node scripts/check.mjs --fix` writes
it). An SVG is refused if it has `<script>`, `<foreignObject>`, `<image>`, a
`<style>` with `@import` or an external `url(…)`, any `on*` attribute, any
`href`/`xlink:href` that is not a `#fragment`, or an external `url(…)` in an
attribute; it needs a `viewBox` on its root and must be 64 KB or less once
cleaned. A set needs a valid `set.json`, a licence from MIT, ISC, Apache-2.0,
CC0-1.0 or CC-BY-4.0, an https `source`, at least 3 icons, and aliases that
point at real icons. The RECN apps apply the same SVG rules when they decode an
icon, because a drawing from a peer or a paste is a trust boundary too.

```sh
npm ci --omit=optional
node scripts/check.mjs          # what CI runs
node scripts/check.mjs --fix    # clean the SVGs in place
```

## Licence

The tooling is MIT ([LICENSE](LICENSE)). Each set keeps its own licence,
named in its `set.json`. Brand logos (devicon, Simple Icons) are trademarks of
their owners.
