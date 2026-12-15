'use strict';

// Opt in only feature-specific namespaces. The shared UI can also use
// individual strings from those namespaces (permissions, errors, navigation).
const families = {
  models: ['models'],
  origin: ['origin', 'models'],
  users: ['customer', 'resetAccount', 'deleteAccount', 'beacons'],
  team: ['team_cards', 'team_profile', 'weekly_stars'],
  legal: ['legal'],
  contributors: ['email_templates', 'manual_application', 'roster', 'rosterCopy', 'template'],
  publishing: [
    'events',
    'eventEditor',
    'news',
    'notif',
    'notification',
    'chat',
    'beacons',
    'deleteAccount',
    'weekly_stars',
  ],
};
const shared = new Set([
  'origin.title',
  'origin.members',
  'origin.applications',
  'origin.payments',
  'origin.finance',
  'legal.title',
  'legal.documents',
  'legal.description',
  'legal.restricted',
]);
const deferred = new Set(Object.values(families).flat());
function launchCatalog(dictionary, plan) {
  const allowed = new Set(families[plan]);
  return Object.fromEntries(
    Object.entries(dictionary).filter(([key]) => {
      const family = key.split('.')[0];
      if (shared.has(key)) return true;
      return !deferred.has(family) || allowed.has(family);
    }),
  );
}
module.exports = { launchCatalog };
