// The shell, Home, reports and access messages are always available.
// A plan includes every controller that can bind on its first route.
export const catalogPlans = {
  shell: [],
  models: ['models'],
  origin: ['origin', 'subscriptions'],
  users: ['directory', 'people', 'account-deletion', 'admin', 'beacons'],
  team: ['team-cards', 'site-team', 'admin'],
  legal: ['legal'],
  contributors: ['contributors'],
  publishing: ['events', 'news', 'notifications', 'chat'],
};

export function initialPlan(panel) {
  if (panel === 'models.origin' || /^(origin|subscriptions)\./.test(panel)) return 'origin';
  if (panel.startsWith('models.')) return 'models';
  if (panel.startsWith('users.')) return 'users';
  if (panel.startsWith('system.')) return 'team';
  if (panel === 'legal.documents') return 'legal';
  if (panel === 'contributors.list') return 'contributors';
  if (panel === 'chat' || /^(events|news|notifications)\./.test(panel)) return 'publishing';
  return 'shell';
}
