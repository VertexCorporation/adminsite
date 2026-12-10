// One registry for scroll-edge fades. Explicit hooks stay supported, but any
// qualifying internal scroller can opt in automatically as modules evolve.
const SELECTOR = [
  '[data-scroll-fog]',
  '.contributor-table-rows',
  '.vx-drawer-body',
  '.vx-modal-body',
  '.vx-popover-body.is-scrollable',
  '.cert-popover .vx-popover-body',
  '.translation-modal-body',
  '.certificate-person-list',
  '.scrollable-list-box',
  '.scrollable-list-box-small',
  '#admin-list-container',
  '.models-list',
  '.chat-messages',
  '.sidebar-scroll',
  '.dept-perms-table',
  '.permission-panel-nav',
  '.people-table-wrap',
  '.scroll-chips-row',
  '.toolbar-chips',
  '#tab-contributors .filter-chips',
].join(',');
// Look for overflow-capable regions, then inspect computed overflow. Do not
// observe every row of a potentially enormous list just because it exists.
const DISCOVER = [
  '[style*="overflow"]',
  '[role="listbox"]',
  '.app-main [class*="scroll"]',
  '.app-main [class*="list"]',
  '.app-main [class*="table"]',
  '.app-main [class*="wrap"]',
  '.app-sidebar [class*="scroll"]',
  '.vx-drawer [class*="scroll"]',
  '.vx-drawer [class*="body"]',
  '.vx-modal [class*="scroll"]',
  '.vx-modal [class*="body"]',
  '.vx-popover [class*="scroll"]',
  '.vx-popover [class*="body"]',
].join(',');
const EXCLUDE = '.contributor-table-head, .app-main, .tab-panel, html, body';
const scrollable = (value) => /auto|scroll|overlay/.test(value);

export function initScrollEdges() {
  const tracked = new Map();
  const measure = (element) => {
    if (!element.isConnected || element.matches(EXCLUDE) || !element.getClientRects().length) return;
    const style = getComputedStyle(element);
    const horizontal = scrollable(style.overflowX);
    const vertical = scrollable(style.overflowY);
    if (!horizontal && !vertical && !tracked.has(element) && !element.hasAttribute('data-scroll-fog')) return;
    const width = element.clientWidth,
      height = element.clientHeight;
    const maxX = horizontal ? element.scrollWidth - width : 0;
    const maxY = vertical ? element.scrollHeight - height : 0;
    const x = width > 0 && maxX > 2,
      y = height > 0 && maxY > 2;
    const left = element.scrollLeft,
      top = element.scrollTop;
    const physicalLeft = style.direction === 'rtl' ? (left <= 0 ? maxX + left : maxX - left) : left;
    return {
      element,
      x,
      y,
      fogLeft: x && physicalLeft > 2,
      fogRight: x && physicalLeft < maxX - 2,
      fogTop: y && top > 2,
      fogBottom: y && top < maxY - 2,
    };
  };
  const paint = (state) => {
    if (!state) return;
    const { element, x, y } = state;
    element.classList.toggle('scroll-fog-x', x);
    element.classList.toggle('scroll-fog', y);
    for (const key of ['fogLeft', 'fogRight', 'fogTop', 'fogBottom']) {
      const value = String(state[key]);
      if (element.dataset[key] !== value) element.dataset[key] = value;
    }
  };
  const resize = new ResizeObserver((entries) => entries.map(({ target }) => measure(target)).forEach(paint));
  let frame = null;
  const scan = () => {
    frame = null;
    const candidates = document.querySelectorAll(SELECTOR + ',' + DISCOVER);
    // Finish geometry reads before changing any mask classes or attributes.
    const states = Array.from(candidates, measure);
    for (const state of states) {
      if (!state) continue;
      const { element } = state;
      if (!tracked.has(element)) {
        const handler = () => paint(measure(element));
        tracked.set(element, handler);
        element.addEventListener('scroll', handler, { passive: true });
        resize.observe(element);
      }
      paint(state);
    }
    for (const [element, handler] of tracked) {
      if (element.isConnected) continue;
      element.removeEventListener('scroll', handler);
      resize.unobserve(element);
      tracked.delete(element);
    }
  };
  const schedule = () => {
    if (frame === null) frame = requestAnimationFrame(scan);
  };
  // Changes in hidden state, overflow classes and dynamic list contents must
  // update fades without manually registering every new module.
  const observer = new MutationObserver((records) => {
    if (
      records.some(
        (record) => record.type === 'childList' || ['class', 'style', 'hidden'].includes(record.attributeName),
      )
    )
      schedule();
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden'],
  });
  window.addEventListener('resize', schedule, { passive: true });
  document.addEventListener('vertex:workspace', schedule);
  document.addEventListener('vertex:theme', schedule);
  schedule();
}
