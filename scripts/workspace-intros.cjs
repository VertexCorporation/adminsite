'use strict';
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');

// Only public UI copy. Never echo a deep link or include account data.
function workspaceIntros(root) {
  const nav = new JSDOM(fs.readFileSync(path.join(root, 'partials/navigation.html'), 'utf8'));
  const dictionary = ['tr', 'en'].map((lang) => require(path.join(root, 'l10n', lang + '.js')).default);
  const result = {};
  const summaries = {
    'origin.members': 'origin.membersHint',
    'subscriptions.list': 'subs.desc',
    'users.directory': 'catalog.directory_desc',
    'users.statistics': 'catalog.statistics_hint',
    'users.beacons': 'beacons.org_hint',
    'users.status,users.deleteAccount': 'customer.timing',
    'models.origin': 'origin.financeHint',
    'subscriptions.assign': 'origin.assignHint',
    'legal.documents': 'legal.description',
    'reports.workspace': 'reports.fixedPolicy',
    'system.teamLog': 'homeCopy.modules.scene.1',
    contributors: 'contributors.desc',
    models: 'models.desc',
    system: 'system.desc',
    events: 'homeCopy.modules.publications.1',
  };
  function add(route, title, summary) {
    for (const d of dictionary) {
      if (!d[title] || !d[summary]) throw Error('Missing introduction for ' + route + ': ' + title + ', ' + summary);
    }
    result[route] = [title, summary];
  }
  try {
    add('home', 'catalog.home', 'homeCopy.intro');
    add('chat', 'chat.title', 'chat.desc');
    add('profile', 'profile.title', 'profile.desc');
    add('system.exporter,system.attributions/attributions', 'system.attributions', 'system.attributions_desc');
    for (const button of nav.window.document.querySelectorAll('[data-nav-panel]')) {
      const { navPanel: panel, navAction: action, i18n: title } = button.dataset;
      const group = panel.split('.')[0];
      const summary =
        {
          moderators: 'team.moderators_hint',
          honor: 'team.desc',
          chefs: 'team_cards.desc',
          stars: 'weekly_stars.desc',
        }[action] ||
        summaries[panel] ||
        summaries[group] ||
        'homeCopy.modules.' + group + '.1';
      add(panel + (action ? '/' + action : ''), title, summary);
    }
    for (const view of ['overview', 'people', 'weekly', 'tasks', 'daily'])
      add(
        'reports.workspace/' + view,
        'reports.view.' + view,
        view === 'weekly'
          ? 'reports.weekMetricsHint'
          : view === 'tasks'
            ? 'reports.taskListHint'
            : 'reports.fixedPolicy',
      );
    return result;
  } finally {
    nav.window.close();
  }
}
module.exports = { workspaceIntros };
