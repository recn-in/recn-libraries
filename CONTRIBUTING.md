# Contributing an icon set

Anyone with a GitHub account can add a set. You need a text editor and SVG
files, not RECN.

1. Fork the repo and add `sets/<set>/set.json` and `sets/<set>/icons/*.svg`
   (see the format in the [README](README.md#formats)).
2. Run `npm ci --omit=optional` and `node scripts/check.mjs --fix`. It cleans
   your SVGs and prints one line for anything it refuses.
3. Open a pull request. CI runs the same check; a maintainer reviews the set
   for taste and merges it. The next release ships it to every app.

To add icons to an existing set, add the SVG files. To rename or retire one,
see [Ids and permanence](README.md#ids-and-permanence): ids never disappear.
The mirrored sets (Lucide, Tabler, Phosphor, Material Symbols, devicon,
Simple Icons) are imported from upstream; send icon changes for those
upstream, not here.

## Guidelines

- **Useful to others.** A set should help people draw something real:
  architecture diagrams, network maps, UI sketches, science, music. Personal
  or one-off icons belong in your own drawings.
- **At least 3 related icons.** A set is a family with one style and one
  subject, not a grab bag.
- **Monochrome where it can be.** Paint with `currentColor` (on the root or
  on the shapes) so the canvas can recolour the icon with the shape's stroke.
  Use colours only when they carry meaning, as in a logo.
- **English names.** Short, lowercase, words joined by hyphens
  (`database-replica`). Set ids and icon names match
  `^[a-z0-9]+(-[a-z0-9]+)*$`. Put other words people might search for in
  `tags`.
- **No copies.** Do not resubmit icons that an existing set already has, or a
  restyle of another set without its author's licence.
- **The licence must allow redistribution.** MIT, ISC, Apache-2.0, CC0-1.0 or
  CC-BY-4.0, named in `set.json`, with the real authors and an https `source`
  where the icons come from. Only submit work you made or may relicense.
- **No trademarks you have no rights to.** Brand logos go in through Simple
  Icons and follow its rules: add them there upstream and they arrive here
  with the next mirror.
- **Cloud vendor icons (AWS, Azure, Google Cloud) are not accepted yet.** Each
  vendor has its own terms for its architecture icons; they go in only after
  those terms have been reviewed for redistribution.
- **Plain, safe SVG.** No scripts, embedded images, external links or fonts.
  Every SVG needs a `viewBox` and must be 64 KB or less once cleaned.
