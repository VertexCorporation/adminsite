import { getLang } from '../lang.js';
import { bindScreenControls } from '../utils/dom.js';
import { initFileControls } from '../ui/appearance.js';

const pending = new Map();
let styles;

// On the first cross-screen visit swap in the complete cascade. Keep
// the initial stylesheet active until its replacement is ready.
function completeStyles() {
  const first = document.querySelector('link[data-complete-styles]');
  if (!first) return;
  if (styles) return styles;
  styles = new Promise((resolve, reject) => {
    const link = document.createElement('link');
    const fail = () => {
      clearTimeout(timer);
      link.onload = link.onerror = null;
      link.remove();
      styles = undefined;
      reject(new Error('Workspace styles unavailable'));
    };
    const timer = setTimeout(fail, 15000);
    link.rel = 'stylesheet';
    link.href = first.dataset.completeStyles;
    link.onload = () => {
      clearTimeout(timer);
      first.remove();
      resolve();
    };
    link.onerror = fail;
    first.after(link);
  });
  return styles;
}

async function mount(group, slots) {
  const base = document.querySelector('meta[name="vertex-screens"]').content;
  const lang = getLang();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const url = base + group + '/cards-' + lang + '.json';
    const [response] = await Promise.all([fetch(url, { signal: controller.signal }), completeStyles()]);
    if (!response.ok) throw new Error('Workspace markup unavailable');
    const bundle = await response.json();
    if (bundle.lang !== lang || bundle.group !== group) throw new Error('Wrong workspace bundle');
    if (lang !== getLang()) return mount(group, slots);
    const parts = slots.map((slot) => {
      const body = bundle.cards?.[slot.dataset.screenPart];
      if (typeof body !== 'string') throw new Error('Incomplete workspace bundle');
      const template = document.createElement('template');
      template.innerHTML = body;
      if (!template.content.childElementCount || template.content.querySelector('script'))
        throw new Error('Invalid workspace markup');
      return template.content;
    });
    // Keep permission attributes, hidden state and grid observers on the
    // original cards. Never replace controls belonging to another screen.
    parts.forEach((part, index) => {
      const parent = slots[index].parentElement;
      slots[index].replaceWith(part);
      initFileControls(parent);
    });
    bindScreenControls();
  } finally {
    clearTimeout(timeout);
  }
}

function ensureGroup(group) {
  if (pending.has(group)) return pending.get(group);
  const slots = [...document.querySelectorAll(`template[data-screen-part^="${group}-"]`)];
  if (!slots.length) return;
  const request = mount(group, slots).finally(() => pending.delete(group));
  pending.set(group, request);
  return request;
}

export function prepareScreen(id) {
  // Directory actions synchronously populate the subscription form.
  const groups = id === 'directory' ? ['directory', 'subscriptions'] : [id];
  const requests = groups.map(ensureGroup).filter(Boolean);
  if (requests.length) return Promise.all(requests);
}
