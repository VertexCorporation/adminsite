export function translateElements(root, translate) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    if (el.tagName === 'TITLE' || el.tagName === 'META') return;
    const translation = translate(el.getAttribute('data-i18n'));
    if (el.tagName === 'OPTGROUP') el.label = translation;
    else if (translation.includes('<')) el.innerHTML = translation;
    else if (el.childElementCount || el.textContent !== translation) el.textContent = translation;
  });
  for (const attribute of ['placeholder', 'title', 'value', 'aria-label', 'alt']) {
    root.querySelectorAll(`[data-i18n-${attribute}]`).forEach((el) => {
      const value = translate(el.getAttribute(`data-i18n-${attribute}`));
      if (el.getAttribute(attribute) !== value) el.setAttribute(attribute, value);
      if (attribute === 'value' && el.value !== value) el.value = value;
    });
  }
}
