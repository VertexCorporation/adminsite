'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { hydrateIcons } = require('../js/utils/icons.js');
const { translateElements } = require('../js/core/translateElements.js');

function localizedFragments(root, html, lang) {
  const catalog = require(path.join(root, 'l10n', lang + '.js')).default;
  const dom = new JSDOM();
  try {
    const fragments = {};
    for (const [, name] of html.matchAll(/<template data-fragment="([a-z/-]+)">\s*<\/template>/g)) {
      const template = dom.window.document.createElement('template');
      template.innerHTML = fs.readFileSync(path.join(root, 'partials', name + '.html'), 'utf8');
      if (!template.content.childElementCount || template.content.querySelector('script'))
        throw Error('Invalid workspace fragment: ' + name);
      translateElements(template.content, (key) => {
        if (!Object.hasOwn(catalog, key)) throw Error('Missing ' + lang + ' translation: ' + key);
        return catalog[key];
      });
      hydrateIcons(template.content);
      fragments[name] = template.innerHTML;
    }
    return { lang, fragments };
  } finally {
    dom.window.close();
  }
}
module.exports = { localizedFragments };
