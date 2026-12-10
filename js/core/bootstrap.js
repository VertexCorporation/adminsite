import { loadHtmlFragments } from './htmlFragments.js';
import { getLang, translationsReady, translatePage } from '../lang.js';
import { initDataExport } from '../modules/dataExport.js';

await translationsReady;
try {
  const lang = getLang();
  const localized = await loadHtmlFragments(document, lang);
  if (!localized || lang !== getLang()) translatePage();
  initDataExport();
} catch (error) {
  document.documentElement.dataset.startupFailed = 'true';
  document.documentElement.dataset.startupStage = 'markup';
  document.querySelectorAll('#login-container,#admin-panel').forEach((el) => {
    el.style.display = 'none';
  });
  const loader = document.getElementById('app-loader');
  loader.setAttribute('role', 'alert');
  loader.innerHTML =
    '<div class="state-block"><strong data-i18n="init.error"></strong>' +
    `<p data-i18n="init.retry"></p><small>${'CONSOLE/MARKUP'}</small>` +
    '<button class="chrome-btn-outline" data-i18n="common.retry" data-startup-retry></button></div>';
  translatePage();
  const retry = loader.querySelector('[data-startup-retry]');
  retry.onclick = () => location.reload();
  retry.focus();
  console.error('[INIT] HTML bootstrap failed.', error);
}
// DOM bindings in main are safe to evaluate once the fragments exist. Start
// that work while the SDK and stylesheet finish, before interactive startup.
if (document.documentElement.dataset.startupFailed !== 'true') {
  void import('../main.js').catch(() => {});
}
// The shell can mount and translate while the private stylesheet downloads.
// Only initialize interactive modules after both operations succeed.
export function initializeConsole() {
  if (document.documentElement.dataset.startupFailed === 'true') throw new Error('Console markup unavailable');
  return import('./initializer.js');
}
