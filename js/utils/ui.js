import { showToast } from '../ui/toast.js';
import { __, getLang } from '../lang.js';
export { showToast, dismissToasts } from '../ui/toast.js';
// js/utils/ui.js

// Re-export translation functions from lang.js
export { __, getLang, setLang, onLangChange, translatePage } from '../lang.js';

/**
 * Sanitizes a string to prevent XSS attacks by replacing HTML special characters.
 * This should be used before inserting any dynamic data into .innerHTML.
 * @param {string} str The string to sanitize.
 * @returns {string} The sanitized, HTML-safe string.
 */
/** HTML özel karakterlerini kaçırır (güvenli string interpolasyonu için). */
export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHTML(str) {
  if (str === null || typeof str === 'undefined') {
    return '';
  }
  const temp = document.createElement('div');
  temp.textContent = str;
  return temp.innerHTML;
}

/**
 * Creates a simple, non-crypto hash of a string to track changes.
 * Must be identical to the one in the supervisor worker.
 * @param {string} str The string to hash.
 * @returns {string} A simple hash string.
 */
export function simpleHash(str) {
  if (!str) return 'h0';
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return 'h' + hash.toString(36);
}

/**
 * A helper function to get the current user's ID token.
 * Throws an error if the user is not signed in or token fails to generate.
 * @param {object} auth - The Firebase auth service instance.
 * @returns {Promise<string>} The user's ID token.
 */
export async function getAuthToken(auth) {
  const user = auth.currentUser;
  if (!user) throw Object.assign(new Error('No active session'), { code: 'auth/user-token-expired' });
  const token = await user.getIdToken();
  if (auth.currentUser?.uid !== user.uid)
    throw Object.assign(new Error('Session changed'), { code: 'auth/user-token-expired' });
  return token;
}
/** Keep remote diagnostics out of user-facing errors. */
export function userErrorMessage(error, context = '') {
  const code = String(error?.code || '')
    .replace('functions/', '')
    .replace('auth/', '');
  const reason = error?.details?.reason;
  const membershipMessages = {
    'Guardian approval is required before approving or emailing this applicant.': 'contributors.certificate_guardian',
    'Guardian approval is required before activating this applicant.': 'contributors.activation_guardian',
    'Applicants must have reached their 14th birthday.': 'contributors.activation_age',
    'Birth date needs review.': 'contributors.activation_birth',
    'Membership changed. Refresh this application.': 'contributors.activation_stale',
  };
  if (code === 'failed-precondition' && Object.hasOwn(membershipMessages, error.message))
    return __(membershipMessages[error.message]);
  const subscriptionReasons = {
    'subscription-account-missing': 'subs.account_missing',
    'subscription-profile-missing': 'subs.profile_missing',
    'subscription-invalid-email': 'subs.invalid_email',
    'subscription-invalid-tier': 'subs.required',
    'subscription-invalid-expiry': 'subs.invalid_date',
    'subscription-expiry-past': 'subs.expires_past',
    'subscription-expiry-limit': 'subs.max_one_year',
  };
  if (subscriptionReasons[reason]) return __(subscriptionReasons[reason]);
  // Compatibility with deployed subscription endpoints predating reason codes.
  const subscriptionMessages = {
    'The user has an active store-managed subscription; it can only end through the store.': 'subs.store_managed',
    'An active Vertex sponsorship cannot be replaced through promotional grants.': 'subs.vertex_managed',
    'Anonymous accounts cannot hold subscriptions.': 'subs.anonymous',
    'User document does not exist.': 'subs.profile_missing',
  };
  if (subscriptionMessages[error?.message]) return __(subscriptionMessages[error.message]);
  if (reason === 'contributor-linked-email') return __('contributors.ui.linkedEmail');
  if (reason === 'contributor-linked-department') return __('contributors.ui.linkedDepartment');
  if (reason === 'contributor-email-conflict') return __('contributors.ui.emailConflict');
  if (reason === 'contributor-core-required') return __('contributors.ui.emailCoreOnly');
  if (reason === 'personnel-rollout-pending') return __('errors.personnel_rollout');
  if (reason === 'personnel-membership-review') return __('errors.personnel_membership');
  if (reason === 'personnel-version-conflict') return __('errors.personnel_stale');
  if (reason === 'certificate-delivery-not-ready') {
    const blockers = {
      'expansion-disabled': 'cert.delivery_expansion_disabled',
      'contract-version-mismatch': 'cert.delivery_contract_mismatch',
      'webhook-not-configured': 'cert.delivery_webhook_missing',
      'webhook-invalid': 'cert.delivery_webhook_invalid',
      'signing-secret-not-configured': 'cert.delivery_signing_missing',
      'transport-not-ready': 'cert.delivery_transport_unavailable',
    };
    const detail = blockers[error?.details?.blocker];
    return detail ? __('cert.delivery_not_ready') + ' ' + __(detail) : __('cert.delivery_not_ready');
  }
  if (error?.reason === 'app-check-unavailable' || reason === 'app-check-unavailable')
    return __('errors.security_verification');
  if (error?.reason === 'authentication-unavailable' || reason === 'authentication-unavailable')
    return __('errors.auth');
  if (reason === 'permission-revision-conflict' || code === 'aborted') return __('errors.record_conflict');
  const keys = {
    'permission-denied': 'errors.permission',
    'insufficient-permission': 'auth.denied',
    unauthenticated: 'errors.auth',
    'user-token-expired': 'auth.session_expired',
    'invalid-user-token': 'auth.session_expired',
    'resource-exhausted': 'errors.capacity',
    'too-many-requests': 'errors.capacity',
    'invalid-argument': 'errors.validation',
    'failed-precondition': 'errors.precondition',
    'not-found': 'errors.not_found',
    unavailable: 'errors.network',
    'deadline-exceeded': 'errors.network',
    'network-request-failed': 'errors.network',
    'invalid-credential': 'auth.credentials',
    'wrong-password': 'auth.credentials',
    'user-not-found': 'auth.credentials',
    'invalid-email': 'auth.credentials',
    'user-disabled': 'auth.denied',
  };
  return __(keys[code] || 'errors.service');
}
