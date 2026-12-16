import { showToast, userErrorMessage, __ } from '../../utils/ui.js';
import { updateContributorApplicationFn } from '../../core/firebase.js';

export async function mountGuardianInvitation(host, person, refresh) {
  host.innerHTML = `
    <form class="form-stack" aria-labelledby="guardian-title" aria-busy="true">
      <h4 id="guardian-title" data-i18n="contributors.guardian_details">${__('contributors.guardian_details')}</h4>
      <p class="form-hint" data-decision hidden></p>
      <div class="form-group-field">
        <label for="guardian-name" data-i18n="contributors.guardian_name">${__('contributors.guardian_name')}</label>
        <input id="guardian-name" name="guardianName" autocomplete="off" required maxlength="128" disabled>
      </div>
      <div class="form-group-field">
        <label for="guardian-email" data-i18n="contributors.guardian_email">${__('contributors.guardian_email')}</label>
        <input id="guardian-email" name="guardianEmail" type="email" autocomplete="off" required maxlength="254" disabled>
      </div>
      <label><input name="autoSend" type="checkbox" checked disabled> <span data-i18n="contributors.guardian_auto_send">${__('contributors.guardian_auto_send')}</span></label>
      <p role="status" hidden></p>
      <button type="submit" class="chrome-btn-primary" data-i18n="contributors.save_btn" disabled>${__('contributors.save_btn')}</button>
      <button type="button" class="chrome-btn-outline" data-guardian-send data-i18n="contributors.guardian_resend" hidden>${__('contributors.guardian_resend')}</button>
    </form>`;
  const form = host.querySelector('form');
  const message = form.querySelector('[role=status]');
  const status = form.querySelector('[data-decision]');
  const send = form.querySelector('[data-guardian-send]');
  const submit = form.querySelector('[type=submit]');
  const { guardianName, guardianEmail, autoSend } = form.elements;
  const call = async (action, fields) => {
    const { data } = await updateContributorApplicationFn({ contributorId: person.id, action, ...fields });
    return data;
  };
  let savedEmail,
    savedName,
    decision,
    busy = true;
  const dirty = () =>
    guardianEmail.value.trim().toLowerCase() !== savedEmail || guardianName.value.trim() !== savedName;
  function sync() {
    submit.disabled = busy || !dirty();
    send.hidden = !savedEmail || decision === 'approved';
    send.disabled = busy || dirty();
    const key = {
      pending: 'contributors.guardian_pending',
      approved: 'contributors.guardian_approved',
      declined: 'contributors.guardian_declined',
      expired: 'contributors.guardian_expired',
    }[decision];
    status.hidden = !key;
    if (key) {
      status.dataset.i18n = key;
      status.textContent = __(key);
    }
  }
  function setBusy(value) {
    busy = value;
    form.setAttribute('aria-busy', String(value));
    for (const control of [guardianName, guardianEmail, autoSend]) control.disabled = value;
    sync();
  }
  function showError(text) {
    message.hidden = false;
    message.textContent = text;
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    void apply('updateGuardianInvitation', {
      guardianName: guardianName.value.trim(),
      guardianEmail: guardianEmail.value.trim().toLowerCase(),
      autoSend: autoSend.checked,
    });
  });
  try {
    const details = await call('getGuardianInvitation');
    if (!form.isConnected) return;
    savedName = guardianName.value = details.guardianName || '';
    savedEmail = guardianEmail.value = (details.guardianEmail || '').trim().toLowerCase();
    decision = details.decision || person.guardianConsentStatus;
    setBusy(false);
  } catch (error) {
    if (!form.isConnected) return;
    form.removeAttribute('aria-busy');
    showError(userErrorMessage(error));
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'chrome-btn-outline';
    retry.textContent = __('common.retry');
    retry.onclick = () => void mountGuardianInvitation(host, person, refresh);
    message.after(retry);
    return;
  }
  form.addEventListener('input', sync);
  send.addEventListener('click', () => {
    if (!send.disabled && !send.hidden) void apply('resendGuardianInvitation');
  });
  async function apply(action, fields) {
    if (busy) return;
    setBusy(true);
    message.hidden = true;
    try {
      const result = await call(action, fields);
      if (fields) {
        if (savedEmail !== fields.guardianEmail) decision = 'pending';
        savedName = guardianName.value = fields.guardianName;
        savedEmail = guardianEmail.value = fields.guardianEmail;
      }
      if (result.status === 'delivery-failed') showError(__('contributors.guardian_delivery_failed'));
      else
        showToast(
          () => __(result.status === 'dispatched' ? 'contributors.guardian_resent' : 'contributors.edit_updated'),
          'success',
        );
      await refresh();
    } catch (error) {
      showError(userErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }
}
