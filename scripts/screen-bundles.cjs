'use strict';
const { JSDOM } = require('jsdom');
const { screenPlans } = require('../js/core/screenPlan.js');
const { consoleStyles } = require('./console-styles.cjs');

// Navigation, the permission-bearing card elements, account setup and
// always-bound controllers stay in the shell. Only card bodies are deferred.
function owner(card) {
  const panel = card.dataset.panel;
  if (card.id === 'tab-chat') return 'chat';
  if (panel === 'models.origin' || card.querySelector('#origin-assignment')) return 'origin';
  if (panel === 'system.teamLog') return card.dataset.workspaceAction === 'honor' ? 'site-team' : 'team-cards';
  if (panel === 'users.beacons') return 'beacons';
  if (panel === 'users.directory' || panel === 'users.statistics') return 'directory';
  if (panel === 'users.deleteAccount') return 'account-deletion';
  if (/^system\.(serverStatus|deptAssign|deptUsers|manualVerify)$/.test(panel)) return 'admin';
  const group = panel.split('.')[0];
  if (['models', 'subscriptions', 'contributors', 'events', 'news', 'notifications', 'legal', 'origin'].includes(group))
    return group;
}

function screenBundles({ lang, fragments }) {
  const dom = new JSDOM();
  try {
    const groups = new Map();
    const shell = {};
    for (const [name, html] of Object.entries(fragments)) {
      const template = dom.window.document.createElement('template');
      template.innerHTML = html;
      for (const card of template.content.querySelectorAll('.panel-card[data-panel], #tab-chat')) {
        const group = owner(card);
        if (!group) continue;
        if (!groups.has(group)) groups.set(group, {});
        const cards = groups.get(group);
        const key = group + '-' + Object.keys(cards).length;
        cards[key] = card.innerHTML;
        card.innerHTML = '<template data-screen-part="' + key + '"></template>';
      }
      shell[name] = template.innerHTML;
    }
    const files = {};
    for (const [group, cards] of groups) {
      files[group + '/cards-' + lang + '.json'] = JSON.stringify({ lang, group, cards });
    }
    for (const [screen, ids] of Object.entries(screenPlans)) {
      const bodies = {};
      for (const id of ids) {
        if (!groups.has(id)) throw Error('Missing screen group: ' + id);
        Object.assign(bodies, groups.get(id));
      }
      const selected = {};
      for (const [name, markup] of Object.entries(shell)) {
        selected[name] = markup.replace(
          /<template data-screen-part="([^"]+)"><\/template>/g,
          (slot, key) => bodies[key] ?? slot,
        );
      }
      files[screen + '/fragments-' + lang + '.json'] = JSON.stringify({ lang, fragments: selected });
    }
    return files;
  } finally {
    dom.window.close();
  }
}

function screenStyles(root, html) {
  const files = {};
  for (const [screen, ids] of Object.entries(screenPlans)) {
    files[screen + '/console.css'] = consoleStyles(root, html, ids);
  }
  return files;
}
module.exports = { screenBundles, screenStyles };
