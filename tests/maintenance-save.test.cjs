'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const source = readFileSync('js/modules/admin.js', 'utf8');
const maintenance = source
  .slice(source.indexOf('let maintenanceState'), source.indexOf(' * GCS Yedekleme'))
  .replace(/\/\*\*\s*$/, '')
  .replace('export async function', 'async function');

function fixture(writeCode, readState) {
  const events = [];
  const context = vm.createContext({
    dom: { maintenanceActionBtn: {} },
    getEffectivePanelLevel: () => 'write',
    confirmDialog: async () => true,
    setButtonLoading: (_button, busy) => events.push(busy ? 'busy' : 'idle'),
    setServerStatusFn: async ({ maintenanceEnabled }) => {
      events.push(['write', maintenanceEnabled]);
      throw Object.assign(new Error(writeCode), { code: writeCode });
    },
    getServerStatusFn: async () => {
      events.push('read');
      if (readState instanceof Error) throw readState;
      return { data: { isUnderMaintenance: readState } };
    },
    showToast: (_message, kind) => events.push(kind),
    userErrorMessage: (error) => error.code,
    __: (key) => key,
  });
  vm.runInContext(maintenance + '\nmaintenanceState = false;', context);
  return {
    events,
    toggle: () => vm.runInContext('handleMaintenanceToggle()', context),
    state: () => vm.runInContext('maintenanceState', context),
  };
}

test('a lost maintenance write response is confirmed by a read without repeating the write', async () => {
  const app = fixture('functions/unavailable', true);
  await app.toggle();
  assert.equal(app.state(), true);
  assert.deepEqual(app.events, ['busy', ['write', true], 'read', 'idle', 'success']);
});

test('a failed read leaves maintenance status unknown and clears the busy state', async () => {
  const app = fixture('functions/deadline-exceeded', new Error('Status unavailable'));
  await app.toggle();
  assert.equal(app.state(), null);
  assert.deepEqual(app.events, ['busy', ['write', true], 'read', 'idle', 'error']);
});

test('a rejected maintenance write reports the error and retains the last known state', async () => {
  const app = fixture('functions/permission-denied', true);
  await app.toggle();
  assert.equal(app.state(), false);
  assert.deepEqual(app.events, ['busy', ['write', true], 'idle', 'error']);
});
