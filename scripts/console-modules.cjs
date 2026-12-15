'use strict';
const path = require('node:path');
const { build } = require('esbuild');

// Every deferred controller runs after main has been evaluated. Express that
// dependency in the production graph so esbuild can keep main's shared code
// together instead of emitting a chunk per combination of consumers.
const workspaceBundles = {
  name: 'workspace-bundles',
  setup(builder) {
    builder.onResolve({ filter: /\.js$/ }, (args) => {
      if (args.kind !== 'dynamic-import') return;
      const file = path.resolve(args.resolveDir, args.path);
      const relative = path.relative(builder.initialOptions.absWorkingDir, file).split(path.sep).join('/');
      if (!relative.startsWith('js/modules/') && relative !== 'js/services/legalMarkdown.js') return;
      return { path: file, namespace: 'workspace' };
    });
    builder.onLoad({ filter: /.*/, namespace: 'workspace' }, ({ path: file }) => ({
      resolveDir: builder.initialOptions.absWorkingDir,
      contents: `import './js/main.js'; export * from ${JSON.stringify(file)};`,
    }));
  },
};
async function consoleModules(root) {
  const result = await build({
    plugins: [workspaceBundles],
    absWorkingDir: root,
    metafile: true,
    define: { SPLIT_CATALOGS: 'true' },
    entryPoints: ['js/core/bootstrap.js', 'js/core/initializer.js', 'js/main.js'].map((file) => path.join(root, file)),
    outbase: root,
    outdir: path.join(root, 'compiled'),
    chunkNames: 'chunks/[name]-[hash]',
    bundle: true,
    splitting: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    write: false,
  });
  const outputs = result.metafile.outputs;
  const visited = new Set();
  const visit = (name) => {
    if (visited.has(name)) return;
    visited.add(name);
    for (const dependency of outputs[name].imports)
      if (!dependency.external && dependency.kind === 'import-statement') visit(dependency.path);
  };
  for (const [name, output] of Object.entries(outputs))
    if (['js/core/bootstrap.js', 'js/core/initializer.js', 'js/main.js'].includes(output.entryPoint)) visit(name);
  const files = result.outputFiles;
  // Give the largest shared downloads a connection in the first round.
  files.preloads = [...visited].sort((a, b) => outputs[b].bytes - outputs[a].bytes);
  // The slowest deep links can fetch their controller while Auth starts.
  // Keep this list small so ordinary startup does not fetch unrelated tools.
  files.workspacePreloads = {};
  for (const id of [
    'origin',
    'legal',
    'directory',
    'teamCards',
    'siteTeam',
    'models',
    'subscriptions',
    'beacons',
    'contributors',
  ]) {
    const output = Object.keys(outputs).find(
      (name) => outputs[name].entryPoint === 'workspace:' + path.join(root, 'js/modules', id + '.js'),
    );
    if (!output) throw Error(`Missing deferred workspace bundle: ${id}`);
    visit(output);
    files.workspacePreloads[id] = [...visited].filter((name) => !files.preloads.includes(name));
    for (const name of files.workspacePreloads[id]) visited.delete(name);
  }
  return files;
}
module.exports = { consoleModules };
