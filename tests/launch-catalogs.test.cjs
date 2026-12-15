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

test('expanding a launch catalog shares downloads and retries after failure',async()=>{
  const {harness}=require('./helpers/module-harness.cjs');
  const h=harness('<meta name="vertex-catalogs" content="/catalogs/" data-plan="models"><main></main>',{
    'l10n/en.js':{default:{}}, 'l10n/tr.js':{default:{}},
  });
  try {
    h.window.SPLIT_CATALOGS=true;
    const urls=[];
    h.window.fetch=async url=>{
      urls.push(url.pathname);
      if(urls.length===2)return {ok:false};
      const full=require('../l10n/'+url.pathname.slice(10,12)+'.js').default;
      return {ok:true,json:async()=>urls.length===1?launchCatalog(full,'models'):full};
    };
    const lang=await h.load('js/lang.js');
    await lang.translationsReady;
    await lang.prepareTranslations('models');
    assert.deepEqual(urls,['/catalogs/tr-models.json']);
    await assert.rejects(lang.prepareTranslations('legal'), /download failed/);
    await Promise.all([lang.prepareTranslations('legal'),lang.prepareTranslations('chat')]);
    assert.equal(urls.length,3);
    await lang.setLang('en');
    await lang.setLang('tr');
    assert.equal(urls.length,4);
    assert.equal(lang.getLang(),'tr');
    const full=require('../l10n/tr.js').default;
    for(const key of Object.keys(full))assert.equal(lang.__(key),full[key]);
  }finally{h.close();}
});
