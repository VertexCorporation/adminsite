import { catalogPlans } from './core/catalogPlan.js';
import { translateElements } from './core/translateElements.js';
import tr from '../l10n/tr.js';
import en from '../l10n/en.js';

const LANG = typeof SPLIT_CATALOGS !== 'undefined' && SPLIT_CATALOGS ? {} : { tr, en };
const supportedLang = (lang) => lang === 'tr' || lang === 'en';
const partial = new Map();
const pending = new Map();
async function loadCatalog(lang, initial = false) {
  const meta = document.querySelector('meta[name="vertex-catalogs"]');
  const plan = initial && meta.dataset?.plan;
  const base = new URL(meta.content, location.href);
  const filename = plan ? lang + '-' + plan : lang;
  const response = await fetch(new URL(filename + '.json', base));
  try {
    if (!response.ok) throw new Error('Console translation download failed');
    LANG[lang] = await response.json();
  } catch (error) {
    // A returning session may see a stale edge HTML fallback at a new
    // screen URL. The complete public catalog is part of the same release.
    if (plan) return loadCatalog(lang);
    throw error;
  }
  if (plan) partial.set(lang, plan);
  else partial.delete(lang);
}

function completeCatalog(lang) {
  if (!pending.has(lang)) {
    const request = loadCatalog(lang).finally(() => pending.delete(lang));
    pending.set(lang, request);
  }
  return pending.get(lang);
}

// An unrelated workspace or language change needs the full dictionary.
// Concurrent controllers share the download. A failed request can be retried.
export function prepareTranslations(id) {
  const plan = partial.get(currentLang);
  if (plan && !catalogPlans[plan].includes(id)) return completeCatalog(currentLang);
}

let currentLang = 'tr';
try {
  const stored = localStorage.getItem('siteLang');
  if (supportedLang(stored)) currentLang = stored;
} catch {
  /* Storage is optional, including in private browsing. */
}
const missingKeys = new Set();

export function __(key) {
  const lang = supportedLang(currentLang) ? currentLang : 'tr';
  const value = Object.hasOwn(LANG[lang], key) ? LANG[lang][key] : undefined;
  if (value !== undefined) return value;
  if (['localhost', '127.0.0.1'].includes(location.hostname) && !missingKeys.has(`${lang}:${key}`)) {
    missingKeys.add(`${lang}:${key}`);
    console.error(`[i18n] missing ${lang}:${key}`);
  }
  return LANG[lang]['common.unavailable'];
}
window.__ = __;
export function getLang() {
  return currentLang;
}
let requestedLanguage;
export async function setLang(lang) {
  const next = supportedLang(lang) ? lang : 'tr';
  requestedLanguage = next;
  if (!LANG[next] || partial.has(next)) await completeCatalog(next);
  if (requestedLanguage !== next) return;
  currentLang = next;
  try {
    localStorage.setItem('siteLang', currentLang);
  } catch {
    /* Keep the session usable. */
  }
  translatePage();
  dispatchLangChange();
}
const langChangeCallbacks = [];
export function onLangChange(callback) {
  langChangeCallbacks.push(callback);
  return () => {
    const i = langChangeCallbacks.indexOf(callback);
    if (i >= 0) langChangeCallbacks.splice(i, 1);
  };
}
function dispatchLangChange() {
  [...langChangeCallbacks].forEach((cb) => {
    try {
      cb(currentLang);
    } catch (e) {
      console.error(e);
    }
  });
}
let lastTranslatedTitle;
export function translatePage() {
  document.documentElement.lang = currentLang;
  const failed = document.documentElement.dataset.startupFailed === 'true';
  const loader = failed && partial.has(currentLang) && document.getElementById('app-loader');
  translateElements(loader || document, __);
  const titleKey = document.querySelector('title')?.getAttribute('data-i18n');
  // A page controller may own the title. Do not overwrite its dynamic title.
  if (
    titleKey &&
    ((lastTranslatedTitle === undefined &&
      (!document.title || ['tr', 'en'].some((lang) => document.title === LANG[lang]?.[titleKey]))) ||
      document.title === lastTranslatedTitle)
  ) {
    document.title = __(titleKey);
    lastTranslatedTitle = document.title;
  }
  const metaDesc = document.querySelector('meta[name="description"][data-i18n]');
  if (metaDesc) metaDesc.content = __(metaDesc.getAttribute('data-i18n'));
  document.documentElement.dataset.translationReady = 'true';
}
// No Firebase, configuration, authentication or feature-module dependency here.
export const translationsReady = new Promise((resolve, reject) => {
  const ready = async () => {
    try {
      if (!LANG[currentLang]) await loadCatalog(currentLang, true);
      translatePage();
      resolve();
    } catch (error) {
      reject(error);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
  else ready();
});

export function formatMessage(key, values = {}) {
  return __(key).replace(/\{([A-Za-z0-9_]+)\}/g, (match, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : match,
  );
}
