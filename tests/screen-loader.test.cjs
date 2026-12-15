'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { harness, root } = require('./helpers/module-harness.cjs');
const { consoleStyles } = require('../scripts/console-styles.cjs');
const fs = require('node:fs');
const path = require('node:path');

test('events pagination styles are present without the models screen', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(consoleStyles(root, html, ['events']), /\.ui-pager\s*\{/);
});

test('concurrent workspace visits share a load, reject partial data and retry in the current language', async (t) => {
  let lang = 'en';
  let bindings = 0;
  const calls = [];
  const h = harness(
    '<meta name="vertex-screens" content="/screens/">' +
      '<div><template data-screen-part="models-0"></template></div>' +
      '<div><template data-screen-part="models-1"></template></div>',
    {
      'js/lang.js': { getLang: () => lang },
      'js/utils/dom.js': { bindScreenControls: () => bindings++ },
      'js/ui/appearance.js': { initFileControls: () => {} },
    },
  );
  t.after(() => h.close());
  h.window.fetch = async (url) => {
    calls.push(url);
    const cards = { 'models-0': '<form></form>' };
    const bundle = { cards, group: 'models', lang };
    if (calls.length > 1) cards['models-1'] = '<p>' + lang + '</p>';
    if (calls.length === 2) lang = 'tr';
    return { ok: true, json: async () => bundle };
  };
  const { prepareScreen } = await h.load('js/core/screenLoader.js');
  await assert.rejects(prepareScreen('models'), /Incomplete workspace/);
  assert.equal(h.document.querySelector('form'), null);
  assert.equal(bindings, 0);
  await Promise.all([prepareScreen('models'), prepareScreen('models')]);
  await prepareScreen('models');
  assert.deepEqual(calls, ['en', 'en', 'tr'].map((code) => '/screens/models/cards-' + code + '.json'));
  assert.equal(bindings, 1);
  assert.equal(h.document.querySelectorAll('form').length, 1);
  assert.equal(h.document.querySelector('p').textContent, 'tr');
});

test('the launch stylesheet survives a failed switch until a successful retry', async (t) => {
  const h = harness(
    '<meta name="vertex-screens" content="/screens/">' +
      '<link rel="stylesheet" href="/home.css" data-complete-styles="/full.css">' +
      '<div><template data-screen-part="news-0"></template></div>',
    {
      'js/lang.js': { getLang: () => 'en' },
      'js/utils/dom.js': { bindScreenControls: () => {} },
      'js/ui/appearance.js': { initFileControls: () => {} },
    },
  );
  t.after(() => h.close());
  h.window.fetch = async () => ({
    ok: true,
    json: async () => ({ group: 'news', lang: 'en', cards: { 'news-0': '<form></form>' } }),
  });
  const { prepareScreen } = await h.load('js/core/screenLoader.js');
  const launch = h.document.querySelector('link');
  const first = prepareScreen('news');
  launch.nextElementSibling.onerror();
  await assert.rejects(first, /styles unavailable/);
  assert.ok(launch.isConnected);
  assert.equal(h.document.querySelector('form'), null);
  const retry = prepareScreen('news');
  launch.nextElementSibling.onload();
  await retry;
  assert.equal(launch.isConnected, false);
  assert.equal(h.document.querySelectorAll('link').length, 1);
  assert.equal(h.document.querySelector('link').getAttribute('href'), '/full.css');
  assert.ok(h.document.querySelector('form'));
});
