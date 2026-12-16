const {test} = require('node:test');
const assert = require('node:assert/strict');
const {harness} = require('./helpers/module-harness.cjs');
const tick = () => new Promise(resolve => setTimeout(resolve,0));

async function setup(read) {
  const calls = [];
  const h = harness('<section></section>',{
    'js/core/firebase.js':{updateContributorApplicationFn:async data=>{
      calls.push(data);
      if(data.action==='getGuardianInvitation')return {data:await read()};
      return {data:{status:'saved'}};
    }},
    'js/utils/ui.js':{showToast(){},userErrorMessage:()=> 'failed',__:key=>key},
  });
  const {mountGuardianInvitation}=await h.load('js/modules/contributors/guardianInvitation.js');
  const host=h.document.querySelector('section');
  const ready=mountGuardianInvitation(host,{id:'demo'},async()=>{});
  return {h,host,ready,calls};
}

test('empty guardian form appears immediately and only explicit submission updates the applicant',async()=>{
  let resolve;
  const {h,host,ready,calls}=await setup(()=>new Promise(r=>{resolve=r;}));
  try{
    const form=host.querySelector('form');
    assert.ok(form.elements.guardianEmail.disabled);
    assert.doesNotMatch(host.textContent,/guardian_loading/);
    resolve({guardianName:'',guardianEmail:''});
    await ready;
    assert.equal(form.elements.guardianName.disabled,false);
    assert.equal(form.elements.guardianEmail.value,'');
    assert.equal(calls.length,1);
    form.elements.guardianName.value='Example Parent';
    form.elements.guardianEmail.value='Parent@example.invalid';
    form.elements.autoSend.checked=false;
    form.dispatchEvent(new h.window.Event('input'));
    form.requestSubmit();
    await tick();
    assert.equal(calls.length,2);
    assert.equal(calls[1].guardianEmail,'parent@example.invalid');
    assert.equal(calls[1].autoSend,false);
    assert.equal(calls[1].action,'updateGuardianInvitation');
    assert.ok(host.isConnected);
    const resend=form.querySelector('[data-guardian-send]');
    assert.equal(resend.hidden,false);
    resend.click();
    await tick();
    assert.equal(calls[2].action,'resendGuardianInvitation');
  }finally{h.close();}
});

test('stored guardian fields populate safely, approved records cannot be resent',async()=>{
  const {h,host,ready,calls}=await setup(()=>({guardianName:'A <b>Test</b>',guardianEmail:'parent@example.invalid',decision:'approved'}));
  try{
    await ready;
    assert.equal(host.querySelector('#guardian-name').value,'A <b>Test</b>');
    assert.equal(host.querySelector('b'),null);
    assert.equal(host.querySelector('#guardian-email').value,'parent@example.invalid');
    assert.ok(host.querySelector('[data-guardian-send]').hidden);
    assert.ok(host.querySelector('[type=submit]').disabled);
    assert.equal(calls.length,1);
  }finally{h.close();}
});

test('a failed read cannot overwrite a stored address and can be retried inline',async()=>{
  let tries=0;
  const {h,host,ready,calls}=await setup(()=>{if(!tries++)throw Error();return {guardianEmail:'saved@example.invalid'};});
  try{
    await ready;
    assert.equal(host.querySelector('#guardian-email').disabled,true);
    host.querySelector('[role=status] + button').click();
    await tick();
    assert.equal(host.querySelector('#guardian-email').value,'saved@example.invalid');
    assert.deepEqual(calls.map(x=>x.action),['getGuardianInvitation','getGuardianInvitation']);
  }finally{h.close();}
});
