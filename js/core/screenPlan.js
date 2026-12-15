// Share a payload when a controller binds several cards at once.
export const screenPlans = {
  shell: [],
  models: ['models'],
  origin: ['origin'],
  subscriptions: ['subscriptions'],
  assignment: ['subscriptions', 'origin'],
  directory: ['directory', 'subscriptions'],
  accounts: ['directory', 'subscriptions', 'account-deletion', 'admin'],
  beacons: ['beacons'],
  contributors: ['contributors'],
  events: ['events'],
  news: ['news'],
  notifications: ['notifications'],
  chat: ['chat'],
  legal: ['legal'],
  admin: ['admin'],
  honor: ['site-team'],
  team: ['team-cards'],
};

export function initialScreen(panel, action) {
  if (panel === 'models.origin' || panel.startsWith('origin.')) return 'origin';
  if (panel.startsWith('models.')) return 'models';
  if (panel === 'subscriptions.assign') return 'assignment';
  if (panel === 'subscriptions.list') return 'subscriptions';
  if (panel === 'users.beacons') return 'beacons';
  if (panel === 'users.directory' || panel === 'users.statistics' || panel === 'contributors.users') return 'directory';
  if (panel.startsWith('users.status') || panel === 'users.deleteAccount' || panel === 'contributors.vertexStatus')
    return 'accounts';
  if (panel === 'contributors.list') return 'contributors';
  if (panel === 'system.teamLog') return action === 'honor' || action === 'verification' ? 'honor' : 'team';
  if (/^system\.(serverStatus|deptAssign|deptUsers|manualVerify)/.test(panel)) return 'admin';
  if (panel === 'legal.documents') return 'legal';
  if (panel === 'chat') return 'chat';
  for (const name of ['news', 'events', 'notifications']) {
    if (panel.startsWith(name + '.')) return name;
  }
  return 'shell';
}
