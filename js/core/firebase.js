let updateNewsArticleFn,
  listNewsRevisionsFn,
  restoreNewsRevisionFn,
  getNotificationDeliveryStatusFn,
  reconcileNotificationQueueFn,
  previewNotificationAudienceFn,
  markConsoleChatReadFn;
// js/core/firebase.js

// These will be populated by the initFirebase function
let auth, db, storage, functions, appCheck;
let firestoreSDK;
function loadFirestoreSDK() {
  if (typeof firebase.firestore === 'function') return Promise.resolve(firebase.firestore());
  if (firestoreSDK) return firestoreSDK;
  const attempt = () =>
    new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => {
        script.remove();
        reject(new Error('Firestore SDK timed out'));
      }, 10000);
      script.async = true;
      script.src = 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore-compat.js';
      script.onload = () => {
        clearTimeout(timer);
        if (typeof firebase.firestore !== 'function') reject(new Error('Firestore SDK unavailable'));
        else resolve(firebase.firestore());
      };
      script.onerror = () => {
        clearTimeout(timer);
        script.remove();
        reject(new Error('Firestore SDK unavailable'));
      };
      document.head.appendChild(script);
    });
  // On initial navigation let the browser paint the authorized view before
  // it competes with the realtime SDK. A read after startup starts immediately.
  const afterPaint = new Promise((resolve) => {
    if (!document.getElementById('app-loader')) return resolve();
    const deadline = setTimeout(resolve, 250);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clearTimeout(deadline);
        resolve();
      }),
    );
  });
  firestoreSDK = afterPaint
    .then(attempt)
    .catch(() => attempt())
    .catch((error) => {
      firestoreSDK = null;
      throw error;
    });
  return firestoreSDK;
}
// References remain synchronous, while the first read/listener loads the SDK.
// Auth and App Check continue to be initialized before protected operations.
export function createDeferredFirestore(load) {
  const reference = (steps) => {
    const resolve = async () => {
      let result = await load();
      for (const [method, args] of steps) result = result[method](...args);
      return result;
    };
    const chain = {};
    for (const method of ['collection', 'doc', 'where', 'orderBy', 'limit'])
      chain[method] = (...args) => reference([...steps, [method, args]]);
    chain.get = async (...args) => (await resolve()).get(...args);
    chain.onSnapshot = (...args) => {
      let cancelled = false,
        unsubscribe;
      void resolve()
        .then((target) => {
          if (!cancelled) unsubscribe = target.onSnapshot(...args);
        })
        .catch((error) => {
          if (!cancelled && typeof args[1] === 'function') args[1](error);
        });
      return () => {
        cancelled = true;
        unsubscribe?.();
      };
    };
    return chain;
  };
  return reference([]);
}
let sendTargetedNotificationFn, scheduleNotificationFn, listScheduledNotificationsFn;
let cancelScheduledNotificationFn, getServerStatusFn, setServerStatusFn, blockOnlineModelFn;
let updateModelsListFn, createNewsArticleFn, deleteNewsArticleFn;
let getModelImageUploadUrlFn, getCoverUploadUrlFn, triggerAttributionsUpdateFn;
let getVertexContributorsFn, toggleContributorVerificationFn, deleteVertexContributorFn;
let verifyUserEmailFn;
let updateContributorApplicationFn, createManualVertexContributorFn;
let toggleVertexStatusFn, setUserDepartmentFn, setUserDepartmentsFn, listDepartmentUsersFn, saveDepartmentPermissionsFn;
let setUserSubscriptionFn,
  removeUserSubscriptionFn,
  listUserSubscriptionsFn,
  bulkSetUserSubscriptionsFn,
  previewBulkUserSubscriptionsFn;
let listConsoleChatChannelsFn,
  createConsoleChatChannelFn,
  updateConsoleChatChannelFn,
  postConsoleChatMessageFn,
  listConsoleChatMessagesFn,
  updateConsoleChatTaskStatusFn,
  deleteConsoleChatMessageFn,
  deleteConsoleChatChannelFn,
  listConsoleChatDirectoryFn;
let getPanelPermissionsFn;
let listSiteTeamFn, setSiteTeamEntryFn, deleteSiteTeamEntryFn, translateTeamBiographyFn;
let prepareModelImageCleanupFn, confirmModelImageCleanupFn;

/**
 * Initializes the Firebase app and all its services.
 * This function must be called once with the secure config.
 * @param {object} firebaseConfig The configuration object from the server.
 */
/**
 * Callable cagrilari dogrudan Cloud Run URL'lerine yapar —
 * cloudfunctions.net alias'i kota/revizyon sorunlarinda kiriliyor;
 * run.app URL'leri bagimsiz calisir ve CORS basliklariyla doner.
 */
// Firebase Functions SDK owns endpoint discovery, Auth and App Check headers,
// CORS and HTTP error decoding. No hard-coded Cloud Run service names.
const CALLABLE_TIMEOUT_MS = 20000;
// Translation's 20-second server execution can follow a cold start or queue.
// The client deadline must allow both; this remains a single, non-retried call.
const BIOGRAPHY_TRANSLATION_TIMEOUT_MS = 60000;
const callableCache = new Map();
const RETRYABLE_READS = new Set([
  'listConsoleUsers',
  'getConsoleUser',
  'getConsoleUserStatistics',
  'getVertexContributors',
  'listConsoleChatChannels',
  'listConsoleChatMessages',
  'listConsoleChatDirectory',
  'getPanelPermissions',
  'getMyConsoleAccess',
  'listUserSubscriptions',
  'listDepartmentUsers',
  'listSiteTeam',
  'listTeamCards',
  'getServerStatus',
  'getVertexCertificateDetails',
  'getVertexCertificateEmailTemplates',
  'getBackupHealthStatus',
  'getTeamProfile',
  'getWeeklyStars',
  'previewContributorRoster',
  'getNotificationDeliveryStatus',
  'listNewsRevisions',
  'previewBulkUserSubscriptions',
]);
const TRANSIENT_CODES = new Set([
  'functions/unavailable',
  'functions/deadline-exceeded',
  'functions/resource-exhausted',
  'functions/internal',
]);
function retryDelay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function normalizeCallableError(error) {
  if (error?.code?.startsWith('functions/')) {
    if (
      error.code === 'functions/failed-precondition' &&
      error.message === 'Expanded issuance awaits certificate assets and verified Zapier configuration.'
    ) {
      error.details ||= { reason: 'certificate-delivery-not-ready' };
    }
    return error;
  }
  const code = String(error?.code || '');
  const failed = new Error(error?.message || 'Could not connect to Vertex services.');
  failed.code = code.startsWith('app-check/')
    ? 'functions/failed-precondition'
    : code.startsWith('auth/')
      ? 'functions/unauthenticated'
      : ['AbortError', 'TimeoutError'].includes(error?.name)
        ? 'functions/deadline-exceeded'
        : 'functions/unavailable';
  failed.reason = code.startsWith('app-check/')
    ? 'app-check-unavailable'
    : code.startsWith('auth/')
      ? 'authentication-unavailable'
      : 'network-unavailable';
  return failed;
}
let appCheckActivated = false;
function ensureAppCheck() {
  if (appCheckActivated || !appCheck) return;
  appCheck.activate('6LfPxncrAAAAANROpBb3E7q-gIf52Py-AePSGfJG', true);
  appCheckActivated = true;
}

function getCallable(name) {
  if (!functions?.httpsCallable) {
    const err = new Error('Firebase Functions SDK is not initialized.');
    err.code = 'functions/unavailable';
    throw err;
  }
  let fn = callableCache.get(name);
  if (!fn) {
    fn = functions.httpsCallable(name, {
      timeout: ['sendConsolePasswordResets', 'bulkSetUserSubscriptions', 'sendTargetedNotification'].includes(name)
        ? 540000
        : name === 'createConsoleCustomerAccount'
          ? 150000
          : ['setUserSubscription', 'removeUserSubscription', 'previewBulkUserSubscriptions'].includes(name)
            ? 120000
            : name === 'translateLegalDocument'
              ? 120000
              : name === 'translateTeamBiography'
                ? BIOGRAPHY_TRANSLATION_TIMEOUT_MS
                : CALLABLE_TIMEOUT_MS,
    });
    callableCache.set(name, fn);
  }
  return fn;
}
async function callCallableOnce(name, data) {
  try {
    ensureAppCheck();
    const result = await getCallable(name)(data ?? {});
    if (!result || !Object.hasOwn(result, 'data')) {
      const error = new Error('Invalid callable response.');
      error.code = 'functions/internal';
      throw error;
    }
    return result;
  } catch (error) {
    throw normalizeCallableError(error);
  }
}
let requestSequence = 0;
function classifyCallableError(error) {
  const code = String(error?.code || '').replace(/^functions\//, '');
  if (['permission-denied', 'unauthenticated'].includes(code)) return 'authorization';
  if (['invalid-argument', 'failed-precondition'].includes(code)) return 'validation';
  if (['unavailable', 'deadline-exceeded', 'resource-exhausted'].includes(code)) return 'transport';
  if (['unimplemented', 'not-found'].includes(code)) return 'missing-function';
  return 'server';
}
async function callCallable(name, data) {
  const started = Date.now(),
    requestId = Date.now().toString(36) + '-' + (++requestSequence).toString(36);
  const attempts = RETRYABLE_READS.has(name) ? 3 : 1;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await callCallableOnce(name, data);
    } catch (error) {
      // Mutations are NEVER blindly resent: the server may have committed
      // even when a response times out.
      if (attempt === attempts - 1 || !TRANSIENT_CODES.has(error.code) || !auth?.currentUser) {
        console.error('[CONSOLE_OPERATION]', {
          operation: 'firebase.callable',
          function: name,
          code: error.code,
          category: classifyCallableError(error),
          durationMs: Math.max(0, Date.now() - started),
          release: globalThis.document?.querySelector?.('meta[name="vertex-release"]')?.content || 'development',
          requestId,
        });
        // No request body, user identity, credentials or remote technical message.
        error.requestId = requestId;
        throw error;
      }
      await retryDelay(attempt === 0 ? 450 : 1200);
    }
  }
}
// httpsCallable yerine gecen sarmalayici: cagrilinca callCallable'i isletir
// (initFirebase'de binding'e Promise degil FONKSIYON atanir).
const pendingReads = new Map();
const callable = (name) => (data) => {
  if (!RETRYABLE_READS.has(name)) return callCallable(name, data);
  const key = JSON.stringify([auth?.currentUser?.uid || null, name, data ?? {}]);
  if (pendingReads.has(key)) return pendingReads.get(key);
  const request = callCallable(name, data).finally(() => {
    if (pendingReads.get(key) === request) pendingReads.delete(key);
  });
  pendingReads.set(key, request);
  return request;
};

function initFirebase(firebaseConfig) {
  // Reuse an existing app while always binding this module's service handles.

  if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);

  // Initialize services
  appCheck = firebase.appCheck();
  auth = firebase.auth();
  pendingReads.clear();
  auth.onAuthStateChanged((user) => {
    pendingReads.clear();
    if (user) {
      try {
        ensureAppCheck();
      } catch (error) {
        console.error('[APP_CHECK] Activation failed', error.code);
      }
    }
  });
  db = typeof firebase.firestore === 'function' ? firebase.firestore() : createDeferredFirestore(loadFirestoreSDK);
  // Uploads use signed URLs; the unused Storage SDK is not a startup dependency.
  storage = typeof firebase.storage === 'function' ? firebase.storage() : null;
  functions = firebase.app().functions(firebaseConfig.functionsRegion || 'europe-west1');

  // The SDK and server enforcement remain active for every protected call.
  // A signed-out, idle landing page has no protected data request to attest.
  if (auth.currentUser) ensureAppCheck();

  // Initialize Cloud Functions with the correct region
  callableCache.clear();
  sendTargetedNotificationFn = callable('sendTargetedNotification');
  scheduleNotificationFn = callable('scheduleNotification');
  listScheduledNotificationsFn = callable('listScheduledNotifications');
  cancelScheduledNotificationFn = callable('cancelScheduledNotification');
  getServerStatusFn = callable('getServerStatus');
  setServerStatusFn = callable('setServerStatus');
  blockOnlineModelFn = callable('blockOnlineModel');
  updateModelsListFn = callable('updateModelsList');
  createNewsArticleFn = callable('createNewsArticle');
  updateNewsArticleFn = callable('updateNewsArticle');
  listNewsRevisionsFn = callable('listNewsRevisions');
  restoreNewsRevisionFn = callable('restoreNewsRevision');
  getNotificationDeliveryStatusFn = callable('getNotificationDeliveryStatus');
  reconcileNotificationQueueFn = callable('reconcileNotificationQueue');
  previewNotificationAudienceFn = callable('previewNotificationAudience');
  markConsoleChatReadFn = callable('markConsoleChatRead');

  deleteNewsArticleFn = callable('deleteNewsArticle');
  getModelImageUploadUrlFn = callable('getModelImageUploadUrl');
  getCoverUploadUrlFn = callable('getCoverUploadUrl');
  triggerAttributionsUpdateFn = callable('triggerAttributionsUpdate');
  getVertexContributorsFn = callable('getVertexContributors');
  toggleContributorVerificationFn = callable('toggleContributorVerification');
  verifyUserEmailFn = callable('verifyUserEmail');
  deleteVertexContributorFn = callable('deleteVertexContributor');
  updateContributorApplicationFn = callable('updateContributorApplication');
  createManualVertexContributorFn = callable('createManualVertexContributor');
  toggleVertexStatusFn = callable('toggleVertexStatus');
  setUserDepartmentFn = callable('setUserDepartment');
  setUserDepartmentsFn = callable('setUserDepartments');
  listDepartmentUsersFn = callable('listDepartmentUsers');
  saveDepartmentPermissionsFn = callable('saveDepartmentPermissions');
  setUserSubscriptionFn = callable('setUserSubscription');
  removeUserSubscriptionFn = callable('removeUserSubscription');
  listUserSubscriptionsFn = callable('listUserSubscriptions');
  bulkSetUserSubscriptionsFn = callable('bulkSetUserSubscriptions');
  previewBulkUserSubscriptionsFn = callable('previewBulkUserSubscriptions');
  listConsoleChatChannelsFn = callable('listConsoleChatChannels');
  createConsoleChatChannelFn = callable('createConsoleChatChannel');
  updateConsoleChatChannelFn = callable('updateConsoleChatChannel');
  postConsoleChatMessageFn = callable('postConsoleChatMessage');
  listConsoleChatMessagesFn = callable('listConsoleChatMessages');
  updateConsoleChatTaskStatusFn = callable('updateConsoleChatTaskStatus');
  getPanelPermissionsFn = callable('getPanelPermissions');
  deleteConsoleChatMessageFn = callable('deleteConsoleChatMessage');
  deleteConsoleChatChannelFn = callable('deleteConsoleChatChannel');
  listConsoleChatDirectoryFn = callable('listConsoleChatDirectory');
  translateTeamBiographyFn = callable('translateTeamBiography');
  listSiteTeamFn = callable('listSiteTeam');
  setSiteTeamEntryFn = callable('setSiteTeamEntry');
  deleteSiteTeamEntryFn = callable('deleteSiteTeamEntry');
  prepareModelImageCleanupFn = callable('prepareModelImageCleanup');
  confirmModelImageCleanupFn = callable('confirmModelImageCleanup');
}

// Export the initializer function and all the service variables
export {
  initFirebase,
  auth,
  db,
  storage,
  functions,
  appCheck,
  sendTargetedNotificationFn,
  scheduleNotificationFn,
  listScheduledNotificationsFn,
  cancelScheduledNotificationFn,
  getServerStatusFn,
  setServerStatusFn,
  blockOnlineModelFn,
  updateModelsListFn,
  createNewsArticleFn,
  updateNewsArticleFn,
  listNewsRevisionsFn,
  restoreNewsRevisionFn,
  getNotificationDeliveryStatusFn,
  reconcileNotificationQueueFn,
  previewNotificationAudienceFn,
  markConsoleChatReadFn,
  deleteNewsArticleFn,
  getModelImageUploadUrlFn,
  getCoverUploadUrlFn,
  triggerAttributionsUpdateFn,
  getVertexContributorsFn,
  toggleContributorVerificationFn,
  verifyUserEmailFn,
  deleteVertexContributorFn,
  updateContributorApplicationFn,
  createManualVertexContributorFn,
  toggleVertexStatusFn,
  setUserDepartmentFn,
  setUserDepartmentsFn,
  listDepartmentUsersFn,
  saveDepartmentPermissionsFn,
  setUserSubscriptionFn,
  removeUserSubscriptionFn,
  listUserSubscriptionsFn,
  bulkSetUserSubscriptionsFn,
  previewBulkUserSubscriptionsFn,
  listConsoleChatChannelsFn,
  createConsoleChatChannelFn,
  updateConsoleChatChannelFn,
  postConsoleChatMessageFn,
  listConsoleChatMessagesFn,
  updateConsoleChatTaskStatusFn,
  deleteConsoleChatMessageFn,
  deleteConsoleChatChannelFn,
  listConsoleChatDirectoryFn,
  translateTeamBiographyFn,
  listSiteTeamFn,
  setSiteTeamEntryFn,
  deleteSiteTeamEntryFn,
  prepareModelImageCleanupFn,
  confirmModelImageCleanupFn,
  getPanelPermissionsFn,
};

export const issueVertexCertificateFn = callable('issueVertexCertificate');
export const getVertexCertificateDetailsFn = callable('getVertexCertificateDetails');
export const revokeVertexCertificateFn = callable('revokeVertexCertificate');

export const setVertexContributorJoiningDateFn = callable('setVertexContributorJoiningDate');

export const getVertexCertificateEmailTemplatesFn = callable('getVertexCertificateEmailTemplates');
export const saveVertexCertificateEmailTemplateFn = callable('saveVertexCertificateEmailTemplate');
export const previewVertexCertificateEmailTemplateFn = callable('previewVertexCertificateEmailTemplate');

export const listTeamCardsFn = callable('listTeamCards');
export const setTeamCardFn = callable('setTeamCard');
export const deleteTeamCardFn = callable('deleteTeamCard');
export const getTeamProfileFn = callable('getTeamProfile');
export const setTeamProfileFn = callable('setTeamProfile');
export const getWeeklyStarsFn = callable('getWeeklyStars');
export const setWeeklyStarsFn = callable('setWeeklyStars');
export const getBackupHealthStatusFn = callable('getBackupHealthStatus');

export const previewContributorRosterFn = callable('previewContributorRoster');
export const applyContributorRosterFn = callable('applyContributorRoster');
export const setContributorVertexStatusFn = callable('setContributorVertexStatus');

export const consolePeopleCall = (name, data) => callCallable(name, data);
export const eventCallable = (name, data) => callCallable(name, data);
