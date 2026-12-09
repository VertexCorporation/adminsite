import { getEffectivePanelLevel } from './roles.js';
import { reducedMotion } from '../ui/motion.js';

// Commit workspace visibility in a single synchronous update. Previous
// outgoing-card crossfades rendered the old page on top of the requested one.
export function showWorkspace(tab, keys, action = '') {
  if (!tab || tab.id === 'tab-system') return;
  const cards = [...tab.querySelectorAll('.panel-card[data-panel]')];
  const selected = keys.filter((key) => getEffectivePanelLevel(key) !== 'none');
  const next = selected.join(',') + ':' + action;
  const changed = !!tab.dataset.workspace && tab.dataset.workspace !== next;
  const enteringTab = tab.classList.contains('ui-tab-entering');
  for (const card of cards) {
    card.classList.remove('workspace-enter');
    card.hidden = !(
      selected.includes(card.dataset.panel) &&
      (!card.dataset.workspaceAction || card.dataset.workspaceAction === action) &&
      card.style.display !== 'none'
    );
  }
  updateGridVisibleCounts(tab);
  tab.dataset.workspace = next;
  if (changed && !enteringTab && !reducedMotion() && tab.classList.contains('active')) {
    for (const card of cards) {
      if (!card.hidden && card.getClientRects().length)
        card.animate(
          [
            { opacity: 0.84, transform: 'translateY(3px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          { duration: 170, easing: 'cubic-bezier(.2,.8,.2,1)' },
        );
    }
  }
  document.dispatchEvent(new CustomEvent('vertex:workspace', { detail: { keys: selected, action } }));
}

/** Every grid records its actual number of visible panels. */
export function updateGridVisibleCounts(scope) {
  measureGrids((scope || document).querySelectorAll('.grid-layout'));
}

function measureGrids(grids) {
  // Measure the entire group before writing any columns. Interleaving reads
  // and writes forces another layout for each grid during a resize.
  const layouts = [...grids].map((grid) => {
    const visible = [...grid.children].filter((el) => !el.hidden && getComputedStyle(el).display !== 'none').length;
    const width = grid.getBoundingClientRect().width || window.innerWidth;
    const maximum = Math.max(1, Math.floor((width + 16) / 316));
    return { grid, visible: String(visible), columns: String(Math.max(1, Math.min(visible, maximum))) };
  });
  layouts.forEach(({ grid, visible, columns }) => {
    if (grid.dataset.visiblePanels !== visible) grid.dataset.visiblePanels = visible;
    if (grid.style.getPropertyValue('--panel-columns') !== columns) grid.style.setProperty('--panel-columns', columns);
  });
}

let adaptiveGridsInitialized = false;
export function initAdaptiveGrids() {
  if (adaptiveGridsInitialized) return;
  adaptiveGridsInitialized = true;
  let frame = null;
  const changed = new Set();
  let resized = false;
  const schedule = () => {
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (resized) updateGridVisibleCounts();
      else measureGrids(changed);
      changed.clear();
      resized = false;
    });
  };
  const cardOptions = { attributes: true, attributeFilter: ['hidden', 'style'] };
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const grid = record.target.closest('.grid-layout');
      if (grid) changed.add(grid);
      if (record.type === 'childList') {
        for (const card of record.addedNodes) {
          if (card.nodeType === 1) observer.observe(card, cardOptions);
        }
      }
    }
    schedule();
  });
  for (const grid of document.querySelectorAll('.grid-layout')) {
    observer.observe(grid, { childList: true });
    for (const card of grid.children) observer.observe(card, cardOptions);
  }
  window.addEventListener(
    'resize',
    () => {
      resized = true;
      schedule();
    },
    { passive: true },
  );
  updateGridVisibleCounts();
}
