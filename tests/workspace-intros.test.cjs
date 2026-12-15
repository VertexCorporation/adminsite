'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { workspaceIntros } = require('../scripts/workspace-intros.cjs');
const { launchCatalog } = require('../scripts/launch-catalogs.cjs');
const { initialPlan } = require('../js/core/catalogPlan.js');

test('workspace introductions need only public text from the requested launch catalog', () => {
  const routes = workspaceIntros(process.cwd());
  for (const lang of ['tr', 'en']) {
    const dictionary = require('../l10n/' + lang + '.js').default;
    for (const [route, keys] of Object.entries(routes)) {
      const catalog = launchCatalog(dictionary, initialPlan(route.split('/')[0]));
      for (const key of keys) {
        assert.equal(typeof catalog[key], 'string', lang + ' ' + route + ' ' + key);
        assert.doesNotMatch(catalog[key], /\{\w+\}/);
      }
    }
  }
});
