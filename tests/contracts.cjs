'use strict';
// Static contracts for the built bundle and its sources.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const { source: intermediate, compactCss } = require('../scripts/build.cjs');
const bundle = read('apple.js'), css = read('src/theme.css'), runtime = intermediate.replace(/^    var css = .*$/m, '');
for (const name of ['hero','focus','settings','ratings','backdrop']) {
    const source = read('src/runtime-' + name + '.js').replace(/\r\n/g,'\n');
    assert.ok(source.trim() && intermediate.split(source).length === 2, name + ' embedded once');
}

const poster = css.split('.card .card__img {')[1].split('}')[0];
assert.match(poster,/transition: opacity .2s ease !important/);
assert.doesNotMatch(poster,/opacity:|will-change|filter:|shadow:/);
assert.ok(!bundle.includes('TV+'));
assert.doesNotMatch(css,/\.head__logo-icon::?after/);
require('acorn').parse(bundle, {ecmaVersion: 5});
assert.doesNotMatch(bundle, /\.replaceAll\(|Object\.hasOwn\(/);
assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g,''), /(?:outline(?:-offset)?|gap|inset|(?<!-)aspect-ratio)\s*:|:has\(|color-mix\(|scale\(|\bmin\(/);
assert.doesNotMatch(runtime, /drawImage|background_image|createElement\('canvas'/);
new vm.Script(bundle, { filename: 'apple.js' });                       // valid syntax
const embedded = JSON.parse(intermediate.match(/var css = (".*");\n/)[1]);   // CSS embedded in the bundle
assert.equal(embedded, css.replace(/\r\n/g, '\n').trim(), 'apple.js embeds the current theme.css (run node scripts/build.cjs)');
for (const [name, text] of [['css', embedded], ['runtime', runtime]]) {
    assert.ok(!/#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{4}\b/.test(text.replace(/\/\*[\s\S]*?\*\//g, '')), name + ': no 4/8-digit hex colours');
}
assert.ok(!/mask-image|mask-composite/.test(embedded), 'no mask-image/mask-composite');
assert.ok(!/backdrop-filter\s*:\s*(?!none)\S/.test(embedded), 'backdrop-filter only ever disabled');
assert.ok(!/filter\s*:\s*[^;]*blur\(/.test(embedded), 'no blur filters');
assert.ok(!/transition[^;{}]*box-shadow/.test(embedded), 'no box-shadow transitions');
assert.ok(!/animation[^;{}]*box-shadow/.test(embedded), 'no box-shadow animations');
assert.ok(!/will-change\s*:\s*(?!auto)\S/.test(embedded), 'no persistent will-change');
assert.ok(!/head__time-(?:now|date|week)/.test(embedded), 'no dead clock css');
assert.ok(!/\.atvp-hero__eyebrow\s*\{[^}]*display:\s*none/.test(embedded), 'eyebrow is alive');
const allowedWrites = /Lampa\.Storage\.set\(['"]atvp_(?:hidden_menu['"]|rating_['"]\s*\+\s*\w+|['"]\s*\+\s*\w+\s*\+\s*['"]_key['"])/g;
for(const code of [runtime,bundle]){
    assert.equal((code.match(allowedWrites)||[]).length,3);
    assert.doesNotMatch(code.replace(allowedWrites,''),/Storage\s*\.\s*set\b/);
}
assert.ok(!/Storage\s*\.\s*(?:add|remove|cache)\s*\(/.test(runtime), 'no other storage mutations');
assert.ok(!/localStorage|sessionStorage/.test(runtime), 'no browser storage');
assert.ok(!/setInterval\s*\(/.test(runtime), 'no setInterval polling');
const subtrees = runtime.split('\n').filter((l) => /subtree:\s*true/.test(l));
assert.equal(subtrees.length, 4, 'focused card, bootstrap and bounded detail handoff and rating line');
assert.ok(subtrees.every((l) => /watch\.observe\(line|state\.cardObserver\.observe\(card|state\.entryObserver\.observe\(root|state\.homeObserver\.observe\(root/.test(l)), 'subtree observers are the whitelisted ones');
assert.ok(!/Lampa\.(?:Controller|Player)\s*\.\w+\s*=/.test(runtime), 'no native API replacement');
assert.match(runtime, /VERSION = '1\.7\.3'/);
assert.ok(bundle.includes('__atvp_noshots_compat'), 'No Shots compat bundled');
assert.match(runtime, /w1280/); assert.match(runtime, /w780/);
assert.ok(intermediate.includes(read('src/noshots-compat.js').replace(/\r\n/g,'\n')));
assert.match(css,/\.layer--wheight\s*\{[^}]*position: relative;[^}]*z-index: 0;/);
assert.doesNotMatch(bundle,/setInterval\s*\(|localStorage|sessionStorage/);
for(const transition of ['entering','previewing']){
    const selector='.activity--load.atvp-'+transition+' > .activity__loader';
    assert.ok(embedded.includes(selector));
    assert.match(embedded.slice(embedded.indexOf(selector)).split('}')[0],/display: none !important/);
}
assert.doesNotMatch(embedded,/\.full-start-new__body\s*\{[^}]*align-items: center/);


assert.doesNotMatch(bundle,/AppleTVPlusUI|coverTimer/);
for(const text of [bundle,embedded]){
    assert.doesNotMatch(text,/scale\s*\(/i);
    for(const [prop,allowed] of [['backdrop-filter','none'],['box-shadow','none'],['will-change','auto']]){
        const values=Array.from(text.matchAll(new RegExp(prop+'\\s*:\\s*([^;}]+)','gi')),m=>m[1].replace(/\s*!important\s*$/i,'').trim());
        assert.ok(values.length && values.every(v=>v===allowed),prop+' reset only: '+values);
    }
}
for(const key of ['theme_enabled','palette','poster_size','head_clock','top_nav','hide_shots','ratings_enabled','ratings_config','menu_config','dim_backdrop'])assert.ok(runtime.includes(key));
assert.equal(bundle.split('\n')[0], '/* Horizon 1.7.3 | MIT | https://github.com/DanielFadeeev/lampa */');
assert.doesNotMatch(bundle, /setInterval|localStorage|sessionStorage/);
for (const key of ['__apple_tv_plus_ui','__atvp_noshots_compat','atvp_hero_enabled','atvp_perf_mode']) assert.ok(bundle.includes(key), key);
assert.ok(Buffer.byteLength(bundle) < Buffer.byteLength(intermediate));
for(const name of ['card-watched','time-line','atvp-dim','atvp-progress','atvp-finish','atvp-menu-hidden'])assert.ok(css.includes('.'+name));
assert.equal(compactCss('/* test */ .a .b { width: calc(10px + env(safe-area-inset-left, 0px)) !important; content: "a  b"; }'),
    '.a .b{width:calc(10px + env(safe-area-inset-left, 0px))!important;content:"a  b"}');
assert.match(css,/body\.atvp-ui\.atvp-oled \.background.*opacity: 0 !important/);
assert.doesNotMatch(runtime,/css\.replace/);
assert.match(runtime,/cover.complete && cover.naturalWidth/);
assert.ok(!bundle.includes('#{atvp_'));
assert.match(css,/\.atvp-oled \.activitys > \.activity\.activity--active:not\(\.atvp-entering\)/);
assert.ok(!read('src/noshots-compat.js').includes('outerHTML'));
assert.match(runtime,/if \(!state.light\) void image.offsetWidth/);
assert.equal(JSON.parse(read('package.json')).version,'1.7.3');

assert.doesNotMatch(read('src/runtime-ratings.js'),/corsproxy|allorigins|koyeb|wikimedia|setInterval/i);
console.log('PASS contracts');
