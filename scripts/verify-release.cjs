'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { sourceFiles } = require('./source-files.cjs');
const root = path.resolve(__dirname, '..'),
  out = path.join(root, 'dist'),
  files = sourceFiles(root);
const release = require('./release-hash.cjs').releaseHash(root, files),
  manifest = JSON.parse(fs.readFileSync(path.join(out, 'release.json'), 'utf8'));
if (manifest.release !== release) throw Error('Release manifest differs from source');
if (
  fs.readFileSync(path.join(out, manifest.prefix, 'console-sdk.js'), 'utf8') !==
  require('./console-sdk.cjs').consoleSDK()
)
  throw Error('Stale Firebase SDK bundle');
async function finishRelease() {
  const modules = await require('./console-modules.cjs').consoleModules(root);
  for (const file of modules) {
    const relative = 'compiled/' + path.relative(path.join(root, 'compiled'), file.path);
    const expected = crypto.createHash('sha256').update(file.contents).digest('hex');
    const actual = crypto
      .createHash('sha256')
      .update(fs.readFileSync(path.join(out, manifest.prefix, relative)))
      .digest('hex');
    if (actual !== expected || manifest.compiled?.[relative] !== expected)
      throw Error('Stale compiled module: ' + relative);
  }
  const consoleCSS = require('./console-styles.cjs').consoleStyles(
    root,
    fs.readFileSync(path.join(root, 'index.html'), 'utf8'),
  );
  if (fs.readFileSync(path.join(out, manifest.prefix, 'console.css'), 'utf8') !== consoleCSS)
    throw Error('Stale console stylesheet bundle');
  for (const file of files) {
    if (!fs.readFileSync(path.join(root, file)).equals(fs.readFileSync(path.join(out, manifest.prefix, file))))
      throw Error('Stale release asset: ' + file);
  }
  if (
    !fs
      .readFileSync(path.join(root, 'firebase-config.json'))
      .equals(fs.readFileSync(path.join(out, 'firebase-config.json')))
  )
    throw Error('Missing or stale root startup configuration');
  for (const file of ['index.html', 'customer-activate.html']) {
    const html = fs.readFileSync(path.join(out, file), 'utf8');
    if (!html.includes(`name="vertex-release" content="${release}"`)) throw Error('Wrong HTML release');
    const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
    for (const module of files.filter((file) => file.endsWith('.js'))) {
      const name = '/' + module;
      const prefix = Object.keys(map)
        .filter((key) => key === name || (key.endsWith('/') && name.startsWith(key)))
        .sort((a, b) => b.length - a.length)[0];
      if (!prefix || map[prefix] + name.slice(prefix.length) !== '/' + manifest.prefix + name)
        throw Error('Missing release import: ' + module);
    }
  }
  const { screenBundles, screenStyles } = require('./screen-bundles.cjs');
  function verifyScreens(entries) {
    for (const [file, expected] of Object.entries(entries)) {
      const actual = fs.readFileSync(path.join(out, manifest.prefix, 'screens', file), 'utf8');
      if (actual !== expected) throw Error('Stale screen asset: ' + file);
    }
  }
  verifyScreens(screenStyles(root, fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
  const builtHTML = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  for (const lang of ['tr', 'en']) {
    const expected = JSON.stringify(require(path.join(root, 'l10n', lang + '.js')).default);
    const { catalogPlans } = await import('../js/core/catalogPlan.js');
    const { launchCatalog } = require('./launch-catalogs.cjs');
    for (const plan of Object.keys(catalogPlans)) {
      const target = path.join(out, manifest.prefix, 'catalogs', lang + '-' + plan + '.json');
      const packed = JSON.stringify(launchCatalog(JSON.parse(expected), plan));
      if (fs.readFileSync(target, 'utf8') !== packed) throw Error('Stale launch catalog: ' + plan);
    }
    const file = path.join(out, manifest.prefix, 'catalogs', lang + '.json');
    if (fs.readFileSync(file, 'utf8') !== expected) throw Error('Stale translation catalog: ' + lang);
  }
  if (!builtHTML.includes(`name="vertex-catalogs" content="/${manifest.prefix}/catalogs/"`))
    throw Error('Missing translation catalog URL');
  const workspacePreloads = Object.fromEntries(
    Object.entries(modules.workspacePreloads).map(([id, files]) => [
      id,
      files.map((file) => '/' + manifest.prefix + '/' + file),
    ]),
  );
  if (!builtHTML.includes(`name="vertex-workspace-preloads" content='${JSON.stringify(workspacePreloads)}'`))
    throw Error('Stale workspace preload manifest');
  const preloadURLs = modules.preloads.map((file) => '/' + manifest.prefix + '/' + file);
  if (!builtHTML.includes(`name="vertex-preloads" content='${JSON.stringify(preloadURLs)}'`))
    throw Error('Stale console preload manifest');
  if (!builtHTML.includes(`name="vertex-fragment-bundle" content="/${manifest.prefix}/fragments-{lang}.json"`))
    throw Error('Missing localized markup bundle URL');
  for (const lang of ['tr', 'en']) {
    const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const bundle = require('./localized-fragments.cjs').localizedFragments(root, source, lang);
    verifyScreens(screenBundles(bundle));
    const packed = fs.readFileSync(path.join(out, manifest.prefix, 'fragments-' + lang + '.json'), 'utf8');
    if (packed !== JSON.stringify(bundle)) throw Error('Stale markup bundle: ' + lang);
    for (const name of Object.keys(bundle.fragments))
      if (!builtHTML.includes(`<template data-fragment="${name}">`)) throw Error('Missing fragment slot: ' + name);
  }

  console.log('Verified generated release ' + release);
}
finishRelease().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
