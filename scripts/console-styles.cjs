'use strict';
const path = require('node:path');
const { buildSync } = require('esbuild');
const fs = require('node:fs');
const owners = {
  'css/certificates.css': 'contributors',
  'css/modules/contributors.css': 'contributors',
  'css/modules/contributor-status.css': 'contributors',
  'css/modules/chat.css': 'chat',
  'css/modules/models.css': 'models',
  'css/modules/events.css': 'events',
  'css/modules/events-base.css': 'events',
  'css/modules/beacons.css': 'beacons',
  'css/modules/origin.css': 'origin',
  'css/legal.css': 'legal',
};
// Keep the exact source order: the last matching rule still wins.
function consoleStyles(root, html, ids) {
  const template = html.match(/<template id="console-styles">([\s\S]*?)<\/template>/)[1];
  const paths = [...template.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)"\s*\/>/g)].map((match) => match[1]);
  if (!paths.length) throw Error('Console styles missing');
  const selected = ids
    ? paths
        .flatMap((file) => {
          if (file !== 'css/modules.css') return [file];
          const source = fs.readFileSync(path.join(root, file), 'utf8');
          const rules = source.replace(/\/\*[\s\S]*?\*\//g, '');
          const imports = /@import url\('\.\/([^']+)'\);/g;
          if (rules.replace(imports, '').trim()) throw Error('Unexpected rule in ' + file);
          return Array.from(rules.matchAll(imports), (match) => 'css/' + match[1]);
        })
        .filter((file) => !owners[file] || ids.includes(owners[file]))
    : paths;
  return buildSync({
    stdin: { contents: selected.map((file) => `@import '${file}';`).join('\n'), resolveDir: root, loader: 'css' },
    outfile: path.join(root, 'console.css'),
    loader: { '.ttf': 'file', '.woff2': 'file', '.woff': 'file' },
    assetNames: 'assets/fonts/[name]',
    bundle: true,
    minify: true,
    write: false,
    absWorkingDir: path.resolve(root),
  }).outputFiles.find((file) => file.path.endsWith('/console.css')).text;
}
module.exports = { consoleStyles };
