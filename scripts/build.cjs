'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let runtime = fs.readFileSync(path.join(root, 'src/runtime.js'), 'utf8').replace(/\r\n/g, '\n');
// Inline the fragments in the same closure, preserving declaration order.
for (const name of ['hero', 'focus', 'settings', 'backdrop']) {
    const slot = '    /* ATVP_MODULE:' + name + ' */\n';
    if (runtime.split(slot).length !== 2) throw Error('Expected one module marker: ' + name);
    const source = fs.readFileSync(path.join(root, 'src/runtime-' + name + '.js'), 'utf8').replace(/\r\n/g, '\n');
    if (!source.trim()) throw Error('Empty module: ' + name);
    runtime = runtime.replace(slot, () => source);
}
if (runtime.includes('ATVP_MODULE:')) throw Error('Unknown module marker');
const css = fs.readFileSync(path.join(root, 'src/theme.css'), 'utf8').replace(/\r\n/g, '\n').trim();
const marker = 'var css = /* ATVP_THEME_CSS */ "";';
if (runtime.split(marker).length !== 2) throw new Error('Expected exactly one theme marker');
const compat = fs.readFileSync(path.join(root, 'src/noshots-compat.js'), 'utf8').replace(/\r\n/g, '\n');
// Install compatibility handlers only after the previous runtime has detached.
if (runtime.split('    /* ATVP_COMPAT */').length !== 2) throw Error('Expected one compatibility marker');
const output = runtime.replace(marker, () => 'var css = ' + JSON.stringify(css) + ';').replace('    /* ATVP_COMPAT */', () => compat);
fs.writeFileSync(path.join(root, 'apple.js'), output);
console.log('Built apple.js: ' + Buffer.byteLength(output) + ' bytes; no runtime dependencies');
