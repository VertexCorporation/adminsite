'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {launchCatalog} = require('../scripts/launch-catalogs.cjs');
const {catalogPlans, initialPlan} = require('../js/core/catalogPlan.js');
const {PERMISSION_CATEGORIES} = require('../js/core/permissionCatalog.js');
for (const lang of ['en','tr']) {
  test('all launch catalogs include permissions and selected workspace copy: '+lang, () => {
    const full = require('../l10n/'+lang+'.js').default;
    for (const plan of Object.keys(catalogPlans)) {
      const copy = launchCatalog(full,plan);
      for (const category of PERMISSION_CATEGORIES) {
        for (const entry of [category,...category.screens]) {
          assert.equal(copy[entry.key],full[entry.key],plan+' '+entry.key);
        }
      }
      assert.ok(JSON.stringify(copy).length < JSON.stringify(full).length);
    }
    for (const [route, family] of [['models.library','models'],['models.origin','origin'],['subscriptions.assign','origin'],['legal.documents','legal'],['users.status,users.deleteAccount','customer'],['events.list','events'],['contributors.list','email_templates'],['system.teamLog','team_cards']]) {
      const copy = launchCatalog(full,initialPlan(route));
      for(const key of Object.keys(full).filter(key=>key.startsWith(family+'.')))assert.equal(copy[key],full[key]);
    }
  });
}
