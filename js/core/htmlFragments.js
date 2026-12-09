// Resolve against this module so HTML and JavaScript always share a release.
const fragmentPath = document.querySelector('meta[name="vertex-fragments"]')?.content;
const fragmentRoot = fragmentPath ? new URL(fragmentPath, location.href) : new URL('../../partials/', import.meta.url);

export async function loadHtmlFragments(root = document) {
  const slots = [...root.querySelectorAll('template[data-fragment]')];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const bundleURL = document.querySelector('meta[name="vertex-fragment-bundle"]')?.content;
    let bundle;
    if (bundleURL) {
      const response = await fetch(bundleURL, { signal: controller.signal });
      if (!response.ok) throw new Error('Workspace markup unavailable');
      bundle = await response.json();
    }
    const fragments = await Promise.all(
      slots.map(async (slot) => {
        const name = slot.dataset.fragment;
        if (!/^[a-z]+(?:\/[a-z-]+)*$/.test(name)) throw new Error('Invalid HTML fragment name.');
        let content = slot.content;
        if (slot.dataset.embeddedFragment !== 'true') {
          let markup;
          if (bundleURL) {
            markup = bundle?.[name];
            if (typeof markup !== 'string') throw new Error('Missing HTML fragment: ' + name);
          } else {
            const response = await fetch(new URL(name + '.html', fragmentRoot), { signal: controller.signal });
            if (!response.ok) throw new Error('HTML fragment unavailable: ' + name);
            markup = await response.text();
          }
          const template = document.createElement('template');
          template.innerHTML = markup;
          content = template.content;
        }
        if (!content.childElementCount || content.querySelector('script')) {
          throw new Error('Invalid HTML fragment: ' + name);
        }
        return { slot, content };
      }),
    );
    // Do not mount a partially fetched application or start its controllers.
    for (const { slot, content } of fragments) slot.replaceWith(content);
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}
