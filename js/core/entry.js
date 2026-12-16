import { initialScreen } from './screenPlan.js';
import { initialPlan } from './catalogPlan.js';
import { loadScript } from './loadScript.js';
import tr from '../../l10n/tr/common.js';
import en from '../../l10n/en/common.js';
import trIndex from '../../l10n/tr/ui-index.js';
import enIndex from '../../l10n/en/ui-index.js';

// Sign-in is a public, lightweight surface. The private console and its
// security SDKs start on sign-in intent, or immediately for a returning visit.
// Storage is only a prefetch hint: it never grants access or replaces Auth.
const bootstrapPath = document.querySelector('meta[name="vertex-bootstrap"]')?.content;
const bootstrapURL = bootstrapPath ? new URL(bootstrapPath, location.href) : new URL('./bootstrap.js', import.meta.url);
const login = document.getElementById('login-container');
const loader = document.getElementById('app-loader');
let lang = 'tr',
  returning = false,
  signedOut = false;
try {
  lang = localStorage.getItem('siteLang') === 'en' ? 'en' : 'tr';
  const hint = localStorage.getItem('vertexConsoleSession');
  signedOut = hint === 'signed-out';
  returning = hint === 'active' || (hint === null && localStorage.length > 0);
} catch {
  returning = true; // Preserve automatic session recovery when storage is restricted.
}
const messages =
  typeof COMPILED_LOGIN !== 'undefined' && COMPILED_LOGIN
    ? LOGIN_COPY[lang]
    : lang === 'en'
      ? { ...en, ...enIndex }
      : { ...tr, ...trIndex };
document.documentElement.lang = lang;
document.title = messages['page.title'];
for (const node of login.querySelectorAll('[data-i18n]')) node.textContent = messages[node.dataset.i18n];
for (const attribute of ['aria-label', 'placeholder']) {
  for (const node of login.querySelectorAll(`[data-i18n-${attribute}]`)) {
    node.setAttribute(attribute, messages[node.getAttribute(`data-i18n-${attribute}`)]);
  }
}
document.documentElement.dataset.translationReady = 'true';
document.documentElement.dataset.loginReady = 'true';

let startup,
  ready = false,
  replayPending = false;
function loadStyles(screenRoot) {
  const template = document.getElementById('console-styles');
  if (!template) return Promise.resolve();
  const pending = [...template.content.querySelectorAll('link')].map((source) => {
    const link = source.cloneNode(true);
    if (screenRoot && link.href.endsWith('/console.css')) {
      link.dataset.completeStyles = link.href;
      link.href = screenRoot + 'console.css';
    }
    // Third-party typography is optional; an unavailable font must never
    // prevent session recovery or leave the sign-in action waiting.
    if (link.rel !== 'stylesheet' || new URL(link.href, location.href).origin !== location.origin) {
      document.head.append(link);
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Console stylesheet timed out')), 15000);
      link.onload = () => {
        clearTimeout(timeout);
        resolve();
      };
      link.onerror = () => {
        if (link.dataset.completeStyles) {
          const fallback = link.dataset.completeStyles;
          delete link.dataset.completeStyles;
          link.href = fallback;
          return;
        }
        clearTimeout(timeout);
        reject(new Error('Console stylesheet unavailable'));
      };
      document.head.append(link);
    });
  });
  template.remove();
  return Promise.all(pending);
}
function showFailure(stage) {
  if (!loader.isConnected) document.body.append(loader);
  loader.hidden = false;
  if (document.querySelector('[data-startup-retry]')) return;
  document.documentElement.dataset.startupFailed = 'true';
  login.style.display = 'none';
  loader.hidden = false;
  loader.setAttribute('role', 'alert');
  loader.replaceChildren();
  const block = document.createElement('div');
  block.className = 'state-block';
  const title = document.createElement('strong'),
    detail = document.createElement('p'),
    retry = document.createElement('button');
  title.textContent = messages['init.error'];
  detail.textContent = messages['init.retry'];
  retry.textContent = messages['common.retry'];
  retry.className = 'chrome-btn-outline';
  retry.dataset.startupRetry = '';
  retry.onclick = () => location.reload();
  const code = document.createElement('small');
  code.textContent = 'CONSOLE/' + stage;
  block.append(title, detail, code, retry);
  loader.append(block);
  retry.focus();
}
function startConsole(blocking = false) {
  if (startup) return startup;
  if (!loader.isConnected) document.body.append(loader);
  // Preparing while someone types must not cover or replace the sign-in form.
  loader.hidden = !blocking;
  // The bundled SDK can register its services during markup preparation.
  // Authentication and all protected calls still start in the initializer.
  const sdk = document.querySelector('meta[name="vertex-sdk"]');
  const sdkReady =
    sdk &&
    loadScript(sdk.content).then(() => {
      sdk.dataset.loaded = 'true';
    });
  if (sdk) {
    sdk.ready = sdkReady;
    void sdkReady.catch(() => {});
  } else {
    for (const service of ['app', 'auth', 'functions', 'app-check']) {
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = `https://www.gstatic.com/firebasejs/11.0.0/firebase-${service}-compat.js`;
      document.head.append(link);
    }
  }
  // Download and parse modules while the private stylesheet loads. Preload
  // does not evaluate feature modules before their HTML has been mounted.
  const catalog = document.querySelector('meta[name="vertex-catalogs"]');
  const params = new URLSearchParams(location.search);
  const panel = params.get('panel') || '';
  const action = params.get('view');
  const plan = initialPlan(panel);
  const screens = document.querySelector('meta[name="vertex-screens"]')?.content;
  const screenRoot = screens && screens + initialScreen(panel, action) + '/';
  if (catalog) catalog.dataset.plan = plan;
  if (blocking && typeof WORKSPACE_INTROS !== 'undefined') {
    const view = panel === 'reports.workspace' ? action?.split(':').pop() : action;
    const route = (panel || 'home') + (view ? '/' + view : '');
    const { routes, strings } = WORKSPACE_INTROS;
    if (Object.hasOwn(routes, route)) {
      const [title, summary] = routes[route];
      const copy = strings[lang === 'en' ? 1 : 0];
      const intro = document.createElement('p');
      intro.className = 'workspace-intro';
      const heading = document.createElement('strong');
      heading.textContent = copy[title];
      intro.append(heading, document.createElement('br'), copy[summary]);
      loader.append(intro);
    }
  }
  const fragments = document.querySelector('meta[name="vertex-fragment-bundle"]');
  if (screenRoot && fragments) fragments.content = screenRoot + 'fragments-{lang}.json';
  const fragmentBundle = fragments?.content;
  for (const url of [
    catalog && new URL(lang + '-' + plan + '.json', new URL(catalog.content, location.href)),
    fragmentBundle?.replace('{lang}', lang),
  ]) {
    if (!url) continue;
    const preload = document.createElement('link');
    preload.rel = 'preload';
    preload.as = 'fetch';
    preload.crossOrigin = 'anonymous';
    preload.href = url;
    document.head.append(preload);
  }
  const preloadManifest = document.querySelector('meta[name="vertex-preloads"]')?.content;
  const modules = preloadManifest ? JSON.parse(preloadManifest) : ['./bootstrap.js', './initializer.js', '../main.js'];
  const sharedCount = modules.length;
  if (blocking) {
    let feature;
    if (panel.startsWith('origin.') || panel === 'models.origin') feature = 'origin';
    if (panel === 'models.library' || panel === 'models.manage') feature = 'models';
    if (panel.startsWith('subscriptions.')) feature = 'subscriptions';
    if (panel === 'legal.documents') feature = 'legal';
    if (panel === 'users.statistics' || panel === 'users.directory') feature = 'directory';
    if (panel === 'users.beacons') feature = 'beacons';
    if (panel === 'contributors.list') feature = 'contributors';
    if (panel === 'system.teamLog') {
      if (action === 'stars' || action === 'chefs') feature = 'teamCards';
      if (action === 'honor') feature = 'siteTeam';
    }
    const workspaceManifest = document.querySelector('meta[name="vertex-workspace-preloads"]')?.content;
    if (feature && workspaceManifest) {
      const manifest = JSON.parse(workspaceManifest);
      const dependencies = new Set(manifest[feature] || []);
      if (panel === 'subscriptions.assign') {
        for (const file of manifest.origin || []) dependencies.add(file);
      }
      modules.push(...dependencies);
    }
  }
  for (const [index, module] of modules.entries()) {
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    if (index >= sharedCount) link.fetchPriority = 'low';
    link.href = new URL(module, bootstrapURL).href;
    document.head.append(link);
  }
  let stage = 'BOOTSTRAP';
  const styles = loadStyles(screenRoot).catch((error) => {
    stage = 'STYLES';
    throw error;
  });
  startup = Promise.all([styles, import(bootstrapURL.href)])
    .then(([, bootstrap]) => {
      stage = 'INITIALIZER';
      return bootstrap.initializeConsole();
    })
    .then(() => {
      if (document.documentElement.dataset.startupFailed === 'true') throw new Error('Console startup failed');
      ready = true;
    })
    .catch((error) => {
      const cause =
        error?.name === 'SyntaxError'
          ? 'SYNTAX'
          : error?.name === 'TypeError'
            ? 'LOAD'
            : error?.name === 'ReferenceError'
              ? 'REFERENCE'
              : 'FAILED';
      showFailure(stage + '-' + cause);
      throw error;
    });
  return startup;
}
const warm = () => {
  void startConsole().catch(() => {});
};
const restore = () => {
  void startConsole(true).catch(() => {});
};
window.addEventListener('storage', (event) => {
  if (event.key === 'vertexConsoleSession' && event.newValue === 'active') restore();
});
login.addEventListener('focusin', warm, { once: true });
login.addEventListener('pointerdown', warm, { once: true });
async function replay(event, target) {
  if (ready) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (replayPending) return;
  replayPending = true;
  target.setAttribute('aria-busy', 'true');
  try {
    await startConsole();
    target.removeAttribute('aria-busy');
    if (target.tagName === 'FORM') target.requestSubmit();
    else target.click();
  } catch {
    target.removeAttribute('aria-busy');
    /* The explicit startup error owns recovery. Never replay a failed initialization. */
  } finally {
    replayPending = false;
  }
}
document
  .getElementById('login-form')
  .addEventListener('submit', (event) => void replay(event, event.currentTarget), true);
for (const id of ['google-login-btn', 'apple-login-btn']) {
  document.getElementById(id).addEventListener('click', (event) => void replay(event, event.currentTarget), true);
}

// Existing Firebase sessions can use IndexedDB without a preference in
// localStorage. Inspect database presence only, never credentials or tokens.
if (signedOut) loader.remove();
else if (returning) restore();
else if (typeof window.indexedDB?.databases === 'function') {
  indexedDB
    .databases()
    .then((databases) => {
      if (databases.some((database) => database.name)) restore();
      else if (!startup) loader.remove();
    })
    .catch(restore);
} else restore();
