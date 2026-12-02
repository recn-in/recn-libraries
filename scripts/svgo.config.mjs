// One fixed config: check.mjs and mirror.mjs clean every SVG with it, and the
// apps decode against the same rules. svgo 4's preset-default keeps viewBox.
export default {
  multipass: true,
  plugins: ['preset-default', 'removeDimensions', 'removeScripts'],
};
