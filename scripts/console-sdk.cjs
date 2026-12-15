'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Keep the official compat distributions in dependency order, including their
// licenses. Firestore is still fetched only when a listener or query needs it.
function consoleSDK() {
  const root = path.dirname(require.resolve('firebase/package.json'));
  return ['app', 'auth', 'functions', 'app-check']
    .map((service) =>
      fs
        .readFileSync(path.join(root, `firebase-${service}-compat.js`), 'utf8')
        .replace(/^\/\/# sourceMappingURL=.*$/gm, ''),
    )
    .join('\n;\n');
}
module.exports = { consoleSDK };
