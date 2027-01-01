'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
let runtime = fs.readFileSync(path.join(root, 'src/runtime.js'), 'utf8').replace(/\r\n/g, '\n');
// Inline the fragments in the same closure, preserving declaration order.
for (const name of ['hero', 'focus', 'settings', 'ratings', 'backdrop']) {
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

function compactCss(text) {
    const sheet = require('postcss').parse(text);
    sheet.walkComments(comment => comment.remove());
    sheet.walk(node => {
        node.raws.before = '';
        if (node.nodes) {
            node.raws.after = '';
            node.raws.between = '';
            node.raws.semicolon = false;
        }
        if (node.type === 'decl') {
            node.raws.between = ':';
            if (node.important) node.raws.important = '!important';
        }
    });
    return sheet.toString().trim();
}

function assemble(styles) {
    return runtime.replace(marker, () => 'var css = ' + JSON.stringify(styles) + ';')
        .replace('    /* ATVP_COMPAT */', () => compat);
}

const banner = '/* Horizon ' + require('../package.json').version + ' | MIT | https://github.com/DanielFadeeev/lampa */';
module.exports = { source: assemble(css), compactCss };

if (require.main === module) {
    const { code } = require('terser').minify_sync(assemble(compactCss(css)), {
        ecma: 5,
        mangle: true,
        format: { comments: false, preamble: banner }
    });
    require('acorn').parse(code, { ecmaVersion: 5 });
    const output = code + '\n';
    fs.writeFileSync(path.join(root, 'apple.js'), output);
    console.log('Built apple.js: ' + Buffer.byteLength(output) + ' bytes; no runtime dependencies');
}
