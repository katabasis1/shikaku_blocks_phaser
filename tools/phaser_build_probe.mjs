const flags = { WEBGL_RENDERER: 'true', CANVAS_RENDERER: 'false', FEATURE_SOUND: 'true', WEBGL_DEBUG: 'false', PLUGIN_FBINSTANT: 'false', PLUGIN_CAMERA3D: 'false' };
const re = /typeof (WEBGL_RENDERER|CANVAS_RENDERER|FEATURE_SOUND|WEBGL_DEBUG|PLUGIN_FBINSTANT|PLUGIN_CAMERA3D)\b/g;
const flagPlugin = { name: 'phaser-flags', setup(b) {
  b.onResolve({ filter: /^phaser3spectorjs$/ }, () => ({ path: 'stub', namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'module.exports={}', loader: 'js' }));
  b.onLoad({ filter: /phaser\/src\/.*\.js$/ }, async (a) => {
    const t = await Bun.file(a.path).text();
    return { contents: t.replace(re, (m, k) => flags[k]), loader: 'js' };
  });
}};
const r = await Bun.build({ entrypoints: [process.argv[2]], minify: true, target: 'browser', format: 'iife', plugins: [flagPlugin], outdir: '/tmp/vendor/out' });
console.log(r.success, r.logs.map(String).join('\n'));
