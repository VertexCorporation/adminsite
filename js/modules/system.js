import { updateGridVisibleCounts } from './views.js';
import { __, onLangChange } from '../utils/ui.js';
import { isPanelAdmin, getEffectivePanelLevel } from './roles.js';
const sections = {
  permissions: ['dept-perms-manager'],
  departments: ['dept-assign-manager', 'dept-users-manager'],
  verification: ['manual-verify-manager'],
  server: ['gcs-backup-status', 'server-status-manager'],
  attributions: ['attributions-manager'],
  export: ['data-exporter-manager', 'attributions-manager'],
};
export function initSystemSections() {
  const system = document.getElementById('tab-system');
  if (!system) return;
  const grid = system.querySelector('.grid-layout');
  const nav = document.createElement('nav');
  nav.className = 'system-sections';
  nav.hidden = true;
  nav.setAttribute('aria-label', __('nav.system'));
  grid.before(nav);
  let selected = 'permissions';
  const titleKeys = {
    permissions: 'subnav.permissions',
    departments: 'catalog.members',
    verification: 'subnav.verification',
    server: 'subnav.server',
    attributions: 'system.attributions',
    export: 'catalog.transfer',
  };
  let revision = 0;
  function render() {
    revision++;
    const active = system.classList.contains('active');
    const visible = Object.keys(sections).filter((key) =>
      sections[key].some((id) => {
        const card = document.getElementById(id);
        return (
          card && (isPanelAdmin() || (card.dataset.panel && getEffectivePanelLevel(card.dataset.panel) !== 'none'))
        );
      }),
    );
    if (!visible.includes(selected)) selected = visible[0];
    const heading = system.querySelector('.panel-section-title h2');
    if (heading) {
      heading.dataset.i18n = titleKeys[selected] || 'catalog.system';
      heading.textContent = __(heading.dataset.i18n);
    }
    const intro = system.querySelector('.panel-section-title p');
    if (intro) intro.hidden = selected !== 'server';
    nav.innerHTML = visible
      .map(
        (key) =>
          `<button type="button" class="filter-chip ${selected === key ? 'active' : ''}" data-section="${key}" aria-pressed="${selected === key}">${__('system.' + key)}</button>`,
      )
      .join('');
    const selectedIds = new Set(sections[selected] || []);
    const entering = [];
    for (const id of new Set(Object.values(sections).flat())) {
      const card = document.getElementById(id);
      if (card) {
        const show = selectedIds.has(id);
        const changed = card.hidden;
        card.hidden = !show;
        if (active && show && changed) {
          card.classList.remove('workspace-enter');
          entering.push(card);
        }
      }
    }
    document.querySelectorAll('[data-nav-module=system] .sidebar-sub-btn').forEach((button) => {
      if (
        button.dataset.navAction === selected ||
        (button.dataset.navAction === 'export' && selected === 'attributions')
      )
        button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    system.dataset.activeSection = selected || '';
    if (active) {
      // Commit all card visibility changes before measuring the final grid.
      // This also establishes the animation start state in a single layout.
      updateGridVisibleCounts(system);
      for (const card of entering) card.classList.add('workspace-enter');
      document.dispatchEvent(
        new CustomEvent('vertex:workspace', {
          detail: {
            keys: (sections[selected] || []).map((id) => document.getElementById(id)?.dataset.panel).filter(Boolean),
          },
        }),
      );
      document.dispatchEvent(new CustomEvent('vertex:system-page', { detail: selected }));
    }
    nav.querySelectorAll('button').forEach(
      (button) =>
        (button.onclick = () => {
          selected = button.dataset.section;
          document.querySelector(`[data-nav-action="${selected}"]`)?.click();
          render();
        }),
    );
  }
  document.addEventListener('vertex:system-section', (event) => {
    if (sections[event.detail]) selected = event.detail;
    render();
  });
  onLangChange(render);
  document.addEventListener('vertex:departments', () => {
    const before = revision;
    queueMicrotask(() => {
      if (revision === before) render();
    });
  });
  render();
}
