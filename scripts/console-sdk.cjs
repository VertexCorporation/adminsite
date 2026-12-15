'use strict';
const path = require('node:path');
const { buildSync } = require('esbuild');

// Resolve all compat services in one browser graph so their dependencies
// are shared. Expose the same namespace to the deferred Firestore script.
function consoleSDK() {
  return buildSync({
    stdin: {
      resolveDir: path.resolve(__dirname, '..'),
      contents: `
        import firebase from 'firebase/compat/app';
        import 'firebase/compat/auth';
        import 'firebase/compat/functions';
        import 'firebase/compat/app-check';
        window.firebase = firebase;
      `,
    },
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    bundle: true,
    minify: true,
    legalComments: 'eof',
    write: false,
  }).outputFiles[0].text;
}
module.exports = { consoleSDK };
