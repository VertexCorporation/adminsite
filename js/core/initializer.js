import { translationsReady, translatePage } from '../lang.js';
import { fetchFirebaseConfig } from './appConfig.js';

// Localization is ready before any network or feature initialization begins.
await translationsReady;
const STARTUP_TIMEOUT = 45000;
let startupFailed = false;
let startupStage = 'dependencies';
const showFailure = (error) => {
  if (startupFailed) return;
  startupFailed = true;
  document.documentElement.dataset.startupFailed = 'true';
  // A stable, non-sensitive stage code makes mobile-only failures diagnosable.
  document.documentElement.dataset.startupStage = startupStage;
  console.error('[INIT] Application failed to initialize.', error);
  document.querySelectorAll('#login-container,#admin-panel').forEach((el) => {
    el.style.display = 'none';
  });
  let loader = document.getElementById('app-loader');
  if (!loader) {
    loader = document.createElement('div');
    loader.id = 'app-loader';
    loader.className = 'vx-app-loader';
    document.body.appendChild(loader);
  }
  loader.classList.remove('is-leaving');
  loader.setAttribute('role', 'alert');
  loader.setAttribute('data-i18n-aria-label', 'init.error');
  loader.innerHTML =
    '<div class="state-block"><strong data-i18n="init.error"></strong><p data-i18n="init.retry"></p><small data-startup-code></small><button class="chrome-btn-outline" data-i18n="common.retry" data-startup-retry></button></div>';
  loader.querySelector('[data-startup-code]').textContent = 'CONSOLE/' + startupStage.toUpperCase();
  translatePage();
  loader.querySelector('[data-startup-retry]').onclick = () => location.reload();
  loader.querySelector('[data-startup-retry]').focus();
};
// Also bound authentication/feature startup: a silent dependency must not leave an endless sweep.
const deadline = setTimeout(() => showFailure(new Error('Startup timed out')), STARTUP_TIMEOUT);
const observer = new MutationObserver(() => {
  if (
    !document.getElementById('app-loader') ||
    document.getElementById('app-loader').classList.contains('is-leaving')
  ) {
    clearTimeout(deadline);
    observer.disconnect();
  }
});
observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
// Mobile networks can intermittently fail one of the Firebase CDN requests.
// Retry the affected SDK asset once, instead of failing the whole console.
const loadScriptOnce = (url) =>
  new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      script.onload = script.onerror = null;
      script.remove();
      reject(new Error('SDK load timed out'));
    }, 10000);
    script.src = url;
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      reject(new Error('SDK could not load'));
    };
    document.head.appendChild(script);
  });
const loadScript = async (url) => {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await loadScriptOnce(url);
      return;
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw lastError;
};
// Public configuration can load alongside SDK bytes. Observe rejection immediately
// so a slow SDK cannot turn a configuration failure into an unhandled promise.
const configuration = (async () => {
  const embedded = document.querySelector('meta[name="vertex-config"]')?.content;
  if (embedded) return JSON.parse(embedded);
  let config;
  try {
    config = JSON.parse(sessionStorage.getItem('firebaseConfig'));
  } catch {
    /* Cache is optional. */
  }
  if (!config?.apiKey) {
    config = await fetchFirebaseConfig();
    try {
      sessionStorage.setItem('firebaseConfig', JSON.stringify(config));
    } catch {
      /* Cache is optional. */
    }
  }
  return config;
})();
void configuration.catch(() => {});
// DOM references are safe after the fragments have mounted. Evaluate the UI
// while the SDK is loading. Only startApp binds services and checks access.
const application = import('../main.js');
void application.catch(() => {});
try {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  startupStage = 'sdk-core';
  const bundledSDK = document.querySelector('meta[name="vertex-sdk"]')?.content;
  if (bundledSDK) {
    await loadScript(bundledSDK);
  } else {
    await loadScript('https://www.gstatic.com/firebasejs/11.0.0/firebase-app-compat.js');
    if (typeof firebase === 'undefined') throw new Error('Firebase core SDK unavailable');
    startupStage = 'sdk-services';
    await Promise.all(
      ['auth', 'functions', 'app-check'].map((service) =>
        loadScript(`https://www.gstatic.com/firebasejs/11.0.0/firebase-${service}-compat.js`),
      ),
    );
  }
  startupStage = 'configuration';
  const config = await configuration;
  if (typeof firebase.functions !== 'function') throw new Error('Firebase Functions SDK unavailable');
  // Keep feature module fetch/evaluation errors inside the bootstrap error boundary.
  startupStage = 'application';
  const { startApp } = await application;
  if (!startupFailed) await startApp(config);
  startupStage = 'authentication';
} catch (error) {
  clearTimeout(deadline);
  observer.disconnect();
  showFailure(error);
}
