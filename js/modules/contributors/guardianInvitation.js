import { openDrawer, closeDrawer } from '../shell.js';
import { showToast, userErrorMessage, __ } from '../../utils/ui.js';
import { updateContributorApplicationFn } from '../../core/firebase.js';

export async function openGuardianInvitation(person, fetchContributorsData) {
  const card = openDrawer({
    title: __('contributors.guardian_consent'),
    titleKey: 'contributors.guardian_consent',
    footerHTML: `<button type="submit" form="guardian-invitation-form" class="chrome-btn-primary" disabled>${__('contributors.save_btn')}</button>`,
  });
  const submit = card.closest('.vx-drawer').querySelector('button[type="submit"]');
  card.innerHTML = `
      <form id="guardian-invitation-form" class="form-stack">
        <p role="status" data-guardian-message>${__('contributors.guardian_loading')}</p>
        <div class="form-group-field">
          <label for="guardian-name">${__('contributors.guardian_name')}</label>
          <input id="guardian-name" name="guardianName" required maxlength="128" disabled>
        </div>
        <div class="form-group-field">
          <label for="guardian-email">${__('contributors.guardian_email')}</label>
          <input id="guardian-email" name="guardianEmail" type="email" required maxlength="254" disabled>
        </div>
        <label><input name="autoSend" type="checkbox" checked disabled> ${__('contributors.guardian_auto_send')}</label>
        <button type="button" class="chrome-btn-outline" data-guardian-send hidden>${__('contributors.guardian_resend')}</button>
      </form>`;
  const form = card.querySelector('form');
  const message = form.querySelector('[data-guardian-message]');
  const send = form.querySelector('[data-guardian-send]');
  const { guardianName, guardianEmail, autoSend } = form.elements;
  const call = async (action, fields) => {
    const { data } = await updateContributorApplicationFn({ contributorId: person.id, action, ...fields });
    return data;
  };
  let savedEmail, savedName;
  const dirty = () => guardianEmail.value !== savedEmail || guardianName.value !== savedName;
  form.addEventListener('input', () => {
    send.disabled = submit.disabled || dirty();
  });
  try {
    const details = await call('getGuardianInvitation');
    savedName = guardianName.value = details.guardianName || '';
    savedEmail = guardianEmail.value = details.guardianEmail || '';
    send.hidden = !details.guardianEmail || details.decision === 'approved';
    for (const control of [guardianName, guardianEmail, autoSend, submit]) control.disabled = false;
    message.textContent = '';
  } catch (error) {
    message.textContent = userErrorMessage(error);
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'chrome-btn-outline';
    retry.textContent = __('common.retry');
    retry.onclick = () => {
      retry.disabled = true;
      void openGuardianInvitation(person, fetchContributorsData);
    };
    message.after(retry);
    return;
  }
  const apply = async (action, fields) => {
    if (submit.disabled || (action === 'resendGuardianInvitation' && dirty())) return;
    submit.disabled = send.disabled = true;
    try {
      const result = await call(action, fields);
      if (result.status === 'delivery-failed') {
        if (fields) {
          savedEmail = fields.guardianEmail;
          savedName = fields.guardianName;
        }
        message.textContent = __('contributors.guardian_delivery_failed');
        send.hidden = false;
      } else {
        if (form.isConnected) closeDrawer();
        showToast(
          () => (result.status === 'dispatched' ? __('contributors.guardian_resent') : __('contributors.edit_updated')),
          'success',
        );
      }
      await fetchContributorsData();
    } catch (error) {
      message.textContent = userErrorMessage(error);
    } finally {
      submit.disabled = false;
      send.disabled = dirty();
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void apply('updateGuardianInvitation', {
      guardianName: guardianName.value,
      guardianEmail: guardianEmail.value,
      autoSend: autoSend.checked,
    });
  });
  send.addEventListener('click', () => void apply('resendGuardianInvitation'));
}
