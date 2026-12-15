'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {screenPlans,initialScreen}=require('../js/core/screenPlan.js');
const {screenBundles}=require('../scripts/screen-bundles.cjs');
const {localizedFragments}=require('../scripts/localized-fragments.cjs');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const lang of ['en','tr']){
  test('all '+lang+' launch variants reconstruct the original localized DOM without losing controls',()=>{
    const source=localizedFragments(root,html,lang);
    const files=screenBundles(source);
    const dom=new JSDOM();
    try {
      const template=dom.window.document.createElement('template');
      for(const [name,groups] of Object.entries(screenPlans)){
        const launch=JSON.parse(files[name+'/fragments-'+lang+'.json']);
        assert.equal(launch.lang,lang);
        assert.ok(JSON.stringify(launch).length < JSON.stringify(source).length);
        for(const [fragment,markup] of Object.entries(launch.fragments)){
          template.innerHTML=markup;
          for(const slot of template.content.querySelectorAll('template[data-screen-part]')){
            const key=slot.dataset.screenPart;
            const group=key.replace(/-\d+$/,'');
            assert.ok(!groups.includes(group),name+' did not inline '+key);
            const bundle=JSON.parse(files[group+'/cards-'+lang+'.json']);
            const body=dom.window.document.createElement('template');
            body.innerHTML=bundle.cards[key];
            assert.ok(body.content.childElementCount);
            slot.replaceWith(body.content);
          }
          assert.equal(template.innerHTML,source.fragments[fragment],name+' '+fragment);
        }
      }
      template.innerHTML=source.fragments.navigation;
      for(const link of template.content.querySelectorAll('[data-nav-panel]')){
        const id=initialScreen(link.dataset.navPanel,link.dataset.navAction);
        assert.ok(files[id+'/fragments-'+lang+'.json']);
      }
      const home=files['shell/fragments-'+lang+'.json'];
      assert.ok(!home.includes('model-format-template')&&!home.includes('cover-image-tr'));
      assert.ok(files['models/fragments-'+lang+'.json'].includes('model-format-template'));
      assert.ok(files['directory/fragments-'+lang+'.json'].includes('sub-user-email'));
    }finally{dom.window.close();}
  });
}
