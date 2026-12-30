'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const runtime = fs.readFileSync(path.join(root, 'src/runtime.js'), 'utf8').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(root, 'src/theme.css'), 'utf8').replace(/\r\n/g, '\n').trim();
const marker = 'var css = /* ATVP_THEME_CSS */ "";';
if (runtime.split(marker).length !== 2) throw new Error('Expected exactly one theme marker');
const compat = fs.readFileSync(path.join(root, 'src/noshots-compat.js'), 'utf8').replace(/\r\n/g, '\n');
// Install compatibility handlers only after the previous runtime has detached.
if (runtime.split('    /* ATVP_COMPAT */').length !== 2) throw Error('Expected one compatibility marker');
const output = runtime.replace(marker, () => 'var css = ' + JSON.stringify(css) + ';').replace('    /* ATVP_COMPAT */', () => compat);
fs.writeFileSync(path.join(root, 'apple.js'), output);
console.log('Built apple.js: ' + Buffer.byteLength(output) + ' bytes; no runtime dependencies');
