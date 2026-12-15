'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { sourceFiles } = require('./source-files.cjs');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '..'),
  out = path.join(root, 'dist'),
  files = sourceFiles(root);
if (fs.existsSync(path.join(root, 'assets/releases')))
  throw Error('Archived release snapshots must not be kept in the source checkout');
const release = require('./release-hash.cjs').releaseHash(root, files),
  prefix = 'assets/runtime/' + release;
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
// Only one generated release per build; generated files never enter Git history.
for (const file of files) {
  const target = path.join(out, prefix, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, file), target);
}
for (const name of [
  'assets',
  '_headers',
  '_redirects',
  'favicon.png',
  'customer-activate.html',
  'firebase-config.json',
]) {
  const source = path.join(root, name);
  if (fs.existsSync(source))
    fs.cpSync(source, path.join(out, name), {
      recursive: true,
      filter: (filename) =>
        !filename.includes(path.sep + 'releases' + path.sep) && !filename.endsWith(path.sep + 'releases'),
    });
}
// Account activation remains a small independent entry point using the same release.
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const { screenBundles, screenStyles } = require('./screen-bundles.cjs');
function writeScreens(entries) {
  for (const [file, contents] of Object.entries(entries)) {
    const target = path.join(out, prefix, 'screens', file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
}
writeScreens(screenStyles(root, html));
const consoleCSS = require('./console-styles.cjs').consoleStyles(root, html);
fs.writeFileSync(path.join(out, prefix, 'console.css'), consoleCSS);
fs.writeFileSync(path.join(out, prefix, 'console-sdk.js'), require('./console-sdk.cjs').consoleSDK());
const catalogDir = path.join(out, prefix, 'catalogs');
fs.mkdirSync(catalogDir, { recursive: true });
for (const lang of ['tr', 'en']) {
  const dictionary = require(path.join(root, 'l10n', lang + '.js')).default;
  fs.writeFileSync(path.join(catalogDir, lang + '.json'), JSON.stringify(dictionary));
}
const compiled = {};
async function finishRelease() {
  const { catalogPlans } = await import('../js/core/catalogPlan.js');
  const { launchCatalog } = require('./launch-catalogs.cjs');
  for (const lang of ['tr', 'en']) {
    const dictionary = require(path.join(root, 'l10n', lang + '.js')).default;
    for (const plan of Object.keys(catalogPlans)) {
      const target = path.join(catalogDir, lang + '-' + plan + '.json');
      fs.writeFileSync(target, JSON.stringify(launchCatalog(dictionary, plan)));
    }
  }
  const modules = await require('./console-modules.cjs').consoleModules(root);
  for (const file of modules) {
    const relative = path.relative(path.join(root, 'compiled'), file.path);
    const target = path.join(out, prefix, 'compiled', relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.contents);
    compiled['compiled/' + relative] = crypto.createHash('sha256').update(file.contents).digest('hex');
  }
  html = html.replace(/(<template id="console-styles">)([\s\S]*?)(<\/template>)/, (_, open, content, close) => {
    const optional = content.replace(/<link rel="stylesheet" href="css\/[^\"]+"\s*\/>/g, '');
    return open + optional + `<link rel="stylesheet" href="/${prefix}/console.css" />` + close;
  });
  const loginCopy = require('./login-copy.cjs');
  const copy = loginCopy(root);
  const escape = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
    );
  html = html.replace(/(<(title|h1|span)\b[^>]*data-i18n="([^"]+)"[^>]*>)(<\/\2>)/g, (match, open, tag, key, close) =>
    copy[key] ? open + escape(copy[key]) + close : match,
  );
  html = html.replace(/<(input|div)\b[^>]*>/g, (tag) => {
    for (const attribute of ['aria-label', 'placeholder']) {
      const key = tag.match(new RegExp('data-i18n-' + attribute + '="([^"]+)"'))?.[1];
      if (key && copy[key])
        tag = tag.replace(new RegExp('(?<![\\w-])' + attribute + '=""'), attribute + '="' + escape(copy[key]) + '"');
    }
    return tag;
  });
  const loginCSS = buildSync({
    entryPoints: [path.join(root, 'css/login.css')],
    bundle: true,
    minify: true,
    write: false,
  }).outputFiles[0].text;
  // Keep only referenced design tokens in the inline sign-in stylesheet.
  // Retain nested references and every theme variant. The full console
  // stylesheet still contains the entire token set.
  const references = new Set(Array.from(loginCSS.matchAll(/var\(\s*(--[\w-]+)/g), (match) => match[1]));
  const criticalCSS = loginCSS.replace(/(--[\w-]+):[^{};]+;?/g, (declaration, name) =>
    references.has(name) ? declaration : '',
  );
  // No stylesheet request chain delays the sign-in surface's first paint.
  html = html.replace('<link rel="stylesheet" href="css/login.css" />', `<style>${criticalCSS}</style>`);
  // Only ship the text used before the private console starts. Derive form keys
  // from its markup so new sign-in controls automatically join both locales.
  const loginMarkup = html.match(/<div id="login-container"[\s\S]*?<div id="admin-panel"/)?.[0];
  if (!loginMarkup) throw Error('Missing login markup');
  const loginKeys = new Set([
    ...Array.from(loginMarkup.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g), (match) => match[1]),
    'page.title',
    'init.error',
    'init.retry',
    'common.retry',
  ]);
  function entryCopy(dictionary) {
    return Object.fromEntries(
      [...loginKeys].map((key) => {
        if (typeof dictionary[key] !== 'string') throw Error('Missing login translation: ' + key);
        return [key, dictionary[key]];
      }),
    );
  }
  const introductions = require('./workspace-intros.cjs').workspaceIntros(root);
  const locales = ['tr', 'en'].map((lang) => require(path.join(root, 'l10n', lang + '.js')).default);
  const keys = [...new Set(Object.values(introductions).flat())];
  const introCopy = {
    routes: Object.fromEntries(
      Object.entries(introductions).map(([id, pair]) => [id, pair.map((key) => keys.indexOf(key))]),
    ),
    strings: locales.map((dict) => keys.map((key) => dict[key])),
  };
  const loginEntry = buildSync({
    entryPoints: [path.join(root, 'js/core/entry.js')],
    bundle: true,
    minify: true,
    format: 'esm',
    write: false,
    define: {
      'import.meta.url': 'entryModuleURL',
      COMPILED_LOGIN: 'true',
      WORKSPACE_INTROS: JSON.stringify(introCopy),
      LOGIN_COPY: JSON.stringify({ tr: entryCopy(copy), en: entryCopy(loginCopy(root, 'en')) }),
    },
    banner: { js: "const entryModuleURL = new URL('./js/core/entry.js', import.meta.url).href;" },
  }).outputFiles[0].text;
  html = html.replace(
    '<script type="module" src="js/core/entry.js"></script>',
    () => '<script type="module">' + loginEntry.replace(/<\/script/gi, '<\\/script') + '</script>',
  );
  // Import-map prefixes cover both existing modules and future modules.
  const imports = Object.fromEntries(
    ['js', 'l10n', 'assets/vendor'].map((dir) => ['/' + dir + '/', '/' + prefix + '/' + dir + '/']),
  );

  const preloadURLs = modules.preloads.map((file) => '/' + prefix + '/' + file);
  const workspacePreloads = Object.fromEntries(
    Object.entries(modules.workspacePreloads).map(([id, files]) => [
      id,
      files.map((file) => '/' + prefix + '/' + file),
    ]),
  );
  const publicConfig = escape(
    JSON.stringify(JSON.parse(fs.readFileSync(path.join(root, 'firebase-config.json'), 'utf8'))),
  );
  const manifest = `<meta name="vertex-catalogs" content="/${prefix}/catalogs/"><meta name="vertex-config" content="${publicConfig}"><meta name="vertex-sdk" content="/${prefix}/console-sdk.js"><meta name="vertex-workspace-preloads" content='${JSON.stringify(workspacePreloads)}'><meta name="vertex-preloads" content='${JSON.stringify(preloadURLs)}'><meta name="vertex-release" content="${release}"><meta name="vertex-bootstrap" content="/${prefix}/compiled/js/core/bootstrap.js"><meta name="vertex-fragments" content="/${prefix}/partials/"><script type="importmap">${JSON.stringify({ imports })}</script>`;
  html = html
    .replace('</head>', manifest + '</head>')
    .replace(/(src|href)="((?:js|css)\/[^"?]+)(?:\?[^" ]*)?"/g, (_, attr, file) => `${attr}="${prefix}/${file}"`);
  // Keep the public entry small. A returning session fetches the immutable
  // workspace markup in parallel with the console code and its stylesheet.
  for (const lang of ['tr', 'en']) {
    const bundle = require('./localized-fragments.cjs').localizedFragments(root, html, lang);
    writeScreens(screenBundles(bundle));
    fs.writeFileSync(path.join(out, prefix, 'fragments-' + lang + '.json'), JSON.stringify(bundle));
  }
  html = html.replace(
    '</head>',
    `<meta name="vertex-screens" content="/${prefix}/screens/"><meta name="vertex-fragment-bundle" content="/${prefix}/fragments-{lang}.json"></head>`,
  );
  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/>\n\s+</g, '><');
  fs.writeFileSync(path.join(out, 'index.html'), html);
  let activation = fs.readFileSync(path.join(root, 'customer-activate.html'), 'utf8');
  activation = activation
    .replace('</head>', manifest + '</head>')
    .replace(/(src|href)="((?:js|css)\/[^"?]+)(?:\?[^" ]*)?"/g, (_, attr, file) => `${attr}="${prefix}/${file}"`);
  fs.writeFileSync(path.join(out, 'customer-activate.html'), activation);
  fs.writeFileSync(
    path.join(out, 'release.json'),
    JSON.stringify({ release, files, prefix, compiled }, null, 2) + '\n',
  );
  console.log('Built release ' + release + ' in dist/');
}
finishRelease().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
