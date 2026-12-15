// js/utils/dom.js

// App containers
export const appLoader = document.getElementById('app-loader');
export const loginContainer = document.getElementById('login-container');
export const adminPanel = document.getElementById('admin-panel');

// Buttons
export const loginBtn = document.getElementById('login-btn');
export const logoutBtn = document.getElementById('logout-btn');

// Live bindings are refreshed only when new screen bodies are mounted.
export let newsForm;
export let modelForm;
export let notificationForm;
export let maintenanceActionBtn;
export let maintenanceStatusIndicator;
export let articlesListContainer;
export let modelTypeSwitch;
export let roleplayFields;
export let offlineFields;
export let modelIdInput;
export let modelSizeInput;
export let modelRamInput;
export let modelSubmitBtn;
export let modelCancelBtn;
export let manualModelsListContainer;
export let allModelsListContainer;
export let notificationTemplateSelector;
export let notificationScheduleSwitch;
export let scheduleDateTimePicker;
export let notificationTargetType;
export let targetUidInput;
export let targetLevelInput;
export let scheduledTasksListContainer;
export let subscriptionForm;
export let subscriptionsList;

export function bindScreenControls() {
  // Forms
  newsForm = document.getElementById('news-form');
  modelForm = document.getElementById('model-form');
  notificationForm = document.getElementById('notification-form');

  // Admin Management & Server Status
  maintenanceActionBtn = document.getElementById('maintenance-action-btn');
  maintenanceStatusIndicator = document.getElementById('maintenance-status-indicator');

  // News Management
  articlesListContainer = document.getElementById('articles-list-container');

  // Model Management
  modelTypeSwitch = document.getElementById('model-type-switch');
  roleplayFields = document.getElementById('roleplay-fields');
  offlineFields = document.getElementById('offline-fields');
  modelIdInput = document.getElementById('model-id');
  modelSizeInput = document.getElementById('model-size');
  modelRamInput = document.getElementById('model-ram');
  modelSubmitBtn = document.getElementById('model-submit-btn');
  modelCancelBtn = document.getElementById('model-cancel-btn');
  manualModelsListContainer = document.getElementById('manual-models-list-container');
  allModelsListContainer = document.getElementById('all-models-list-container');

  // Notification Management
  notificationTemplateSelector = document.getElementById('notification-template-selector');
  notificationScheduleSwitch = document.getElementById('notification-schedule-switch');
  scheduleDateTimePicker = document.getElementById('schedule-datetime-picker');
  notificationTargetType = document.getElementById('notification-target-type');
  targetUidInput = document.getElementById('target-uid-input');
  targetLevelInput = document.getElementById('target-level-input');
  scheduledTasksListContainer = document.getElementById('scheduled-tasks-list-container');

  // Subscription Management
  subscriptionForm = document.getElementById('subscription-form');
  subscriptionsList = document.getElementById('subscriptions-list');
}
bindScreenControls();
