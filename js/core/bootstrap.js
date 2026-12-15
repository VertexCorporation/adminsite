import { loadHtmlFragments } from './htmlFragments.js';
import { getLang, translationsReady, translatePage } from '../lang.js';
import { initDataExport } from '../modules/dataExport.js';

const lang = getLang();
// Parse the prelocalized bundle off-DOM during catalog loading. Do not
// attach any nodes until the initial document translation has finished.
const markup = loadHtmlFragments(document, lang, translationsReady);
void markup.catch(() => {});
await translationsReady;
try {
  const localized = await markup;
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
// The shell can mount and translate while the private stylesheet downloads.
// Only initialize interactive modules after both operations succeed.
export async function initializeConsole(sdkReady) {
  if (document.documentElement.dataset.startupFailed === 'true') throw new Error('Console markup unavailable');
  const { initializeApplication } = await import('./initializer.js');
  await initializeApplication(sdkReady);
}
