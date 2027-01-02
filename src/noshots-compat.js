/*
 * Compatibility repair for and7ey/lampa/noshots.js.
 * Its PlayerPanel.render wrapper schedules removeShotsPlayerButton(), which
 * calls render again and creates a multiplying 10 ms timer chain. The native
 * Lampa render contract is a pure getter for the initialized player-panel DOM.
 * Repair only that exact known wrapper; leave every other plugin untouched.
 */
(function () {
    'use strict';
    if (window.__atvp_noshots_compat) {
        window.__atvp_noshots_compat.check();
        return;
    }
    var state = { version: 2, destroyed: false, repairs: 0, panel: null, rawRender: null, lastChecked: null, bound: false };
    window.__atvp_noshots_compat = state;

    state.hasNoShots = function () {
        if (state.repairs) return true;
        try {
            var plugins = window.Lampa && window.Lampa.Plugins;
            return !!(plugins && plugins.get && plugins.get().some(function (item) {
                return item && (typeof item === 'string' || item.status === undefined || Number(item.status) === 1) &&
                    /(?:^|\/)noshots\.js(?:[?#]|$)/i.test(item.url || item);
            }));
        } catch (ignore) { return false; }
    };
    function isShots(item) {
        if (!item || item.name === 'atvp_hide_shots' ||
            /^\s*(?:hide|скрыть|приховати|схаваць)\s+shots\s*$/i.test(item.title || item.name)) return false;
        if (item.component === 'shots' || item.action === 'shots' || /^\s*shots(?:$|[\s:—–(-])/i.test(item.title)) return true;
        var button = item.button;
        var node = button && (button.nodeType ? button : button[0]);
        return [item['class'], item.name, item.template, node && node.className,
            node && node.getAttribute && node.getAttribute('data-action'),
            node && node.getAttribute && node.getAttribute('data-component')].some(function (value) {
            return typeof value === 'string' && /(^|[^a-z0-9])shots([^a-z0-9]|$)/i.test(value);
        });
    }
    var selectHook;
    function updateSelect(hide) {
        var api = hide && window.Lampa && window.Lampa.Select;
        if (selectHook) {
            if (selectHook.api === api) return;
            if (selectHook.api.show === selectHook.show) selectHook.api.show = selectHook.original;
            selectHook = null;
        }
        if (!api || typeof api.show !== 'function') return;
        var original = api.show;
        function show(params) {
            if (selectHook && selectHook.show === show && params && Array.isArray(params.items) &&
                document.body && document.body.classList.contains('atvp-hide-shots') && !state.hasNoShots()) {
                var items = params.items.filter(function (item) { return !isShots(item); });
                if (items.length !== params.items.length) {
                    var copy = {};
                    Object.keys(params).forEach(function (key) { copy[key] = params[key]; });
                    copy.items = items;
                    var args = Array.prototype.slice.call(arguments);
                    args[0] = copy;
                    return original.apply(this, args);
                }
            }
            return original.apply(this, arguments);
        }
        selectHook = {api:api, original:original, show:show};
        api.show = show;
    }
    var controls = [], menuWatch, observedLists = [];
    function watchMenu(hide) {
        if (!hide || !window.MutationObserver || !window.document) {
            if (menuWatch) menuWatch.disconnect();
            observedLists = [];
            menuWatch = null;
            return;
        }
        if (!menuWatch) menuWatch = new MutationObserver(function () {
            if (!state.destroyed && document.body.classList.contains('atvp-hide-shots')) state.markControl(true);
        });
        var lists = document.querySelectorAll('.menu__list');
        if (lists.length === observedLists.length && observedLists.every(function (list,i) { return list === lists[i]; })) return;
        menuWatch.disconnect();
        observedLists = Array.prototype.slice.call(lists);
        for (var i = 0; i < lists.length; i++) menuWatch.observe(lists[i],{childList:true});
    }
    function restoreControl(node) {
        node.classList.remove('atvp-shots-control');
        if (!node.classList.contains('atvp-menu-hidden') && node.classList.contains('atvp-restore-selector')) {
            node.classList.remove('atvp-restore-selector');
            node.classList.add('selector');
        }
    }
    state.markControl = function (hide) {
        updateSelect(hide);
        watchMenu(hide);
        if (!hide && !controls.length) return;
        var next = [];
        if (hide && window.document) {
            var nodes = document.querySelectorAll('.menu__item, .player-panel [data-controller="player_panel"]');
            for (var i = 0; i < nodes.length; i++) {
                var node = nodes[i];
                if (node.classList.contains('menu__item')) {
                    if (node.getAttribute('data-action') !== 'shots' && node.getAttribute('data-component') !== 'shots' &&
                        !/^\s*shots(?:$|[\s:—–(-])/i.test((node.querySelector('.menu__text') || node).textContent)) continue;
                } else if (!node.querySelector('svg circle[fill="#FF0707"], svg circle[fill="#ff0707"]')) continue;
                next.push(node);
                node.classList.add('atvp-shots-control');
                if (node.classList.contains('selector')) {
                    node.classList.add('atvp-restore-selector');
                    node.classList.remove('selector');
                }
            }
        }
        controls.forEach(function (node) { if (next.indexOf(node) < 0) restoreControl(node); });
        controls = next;
        if (state.sidebarChanged) state.sidebarChanged(true);
    };
    function validPanel(panel) {
        return panel && typeof panel.find === 'function' && panel[0] &&
            panel[0].nodeType === 1 && panel[0].classList && panel[0].classList.contains('player-panel');
    }
    function getter() { return state.panel; }
    function check(event) {
        if (state.destroyed) return;
        if ((!event || /^(start|ready|open|launch|create|play)$/.test(event.type)) &&
            window.document && document.body && document.body.classList.contains('atvp-hide-shots')) {
            state.markControl(true);
        }
        var lampa = window.Lampa;
        var api = lampa && lampa.PlayerPanel;
        if (!api || typeof api.render !== 'function' || api.render === getter) return;
        var wrapped = api.render;
        if (wrapped === state.lastChecked) return;
        state.lastChecked = wrapped;
        var source = Function.prototype.toString.call(wrapped);
        if (!/\boriginalRender\s*\.\s*call\s*\(\s*this\s*\)/.test(source) ||
            !/\bsetTimeout\s*\(\s*removeShotsPlayerButton\s*,\s*10\s*\)/.test(source) ||
            !/\breturn\s+result\b/.test(source)) return;
        // Calling the recognized getter once adds at most one final cleanup
        // callback. Existing callbacks stop rescheduling on their next turn.
        var raw = state.rawRender || wrapped;
        var panel;
        try { panel = raw.call(api); } catch (ignore) { return; }
        if (!validPanel(panel)) return;
        state.api = api;
        state.panel = panel;
        state.rawRender = raw;
        api.render = getter;
        if (!state.initPatched && typeof api.init === 'function') {
            var initialize = api.init;
            state.initialize = initialize;
            api.init = state.initWrapper = function () {
                var result = initialize.apply(this, arguments);
                // Normal playback keeps the native panel. An explicit native
                // reinitialization may replace it, so refresh the captured DOM.
                try {
                    var updated = state.rawRender && state.rawRender.call(api);
                    if (validPanel(updated)) state.panel = updated;
                } catch (ignore) { /* The native init result still stands. */ }
                return result;
            };
            state.initPatched = true;
        }
        state.repairs++;
        state.markControl(false);
        if (window.document && window.document.body) document.body.classList.remove('atvp-hide-shots');
        if (window.console && console.info) console.info('Horizon: repaired No Shots recursive render timer');
    }
    function bind() {
        var lampa = window.Lampa;
        if (!lampa || !lampa.Listener || !lampa.Listener.follow || state.bound) return;
        state.bound = true;
        // Load ordering can differ. Event-driven rechecks only inspect a new
        // render function identity; there is no polling, observer or new timer.
        state.listener = lampa.Listener;
        state.subscription = state.listener.follow('app,activity,player', check);
    }
    state.check = function () { if (!state.destroyed) { bind(); check(); } };
    state.destroy = function () {
        if (state.destroyed) return;
        state.destroyed = true;
        state.sidebarChanged = null;
        state.markControl(false);
        var listener = state.listener;
        var handle = state.subscription;
        if (listener && typeof listener.remove === 'function') {
            ['app', 'activity', 'player'].forEach(function (name) {
                try { listener.remove(name, check); } catch (ignore) {}
            });
        } else if (handle && handle !== listener) {
            try {
                if (typeof handle === 'function') handle();
                else if (typeof handle.unsubscribe === 'function') handle.unsubscribe();
            } catch (ignore) {}
        }
        var api = state.api;
        if (api && api.render === getter) api.render = state.rawRender;
        if (api && state.initWrapper && api.init === state.initWrapper) api.init = state.initialize;
        state.bound = state.initPatched = false;
        state.listener = state.subscription = state.api = state.initialize = state.initWrapper = null;
        state.rawRender = state.panel = state.lastChecked = null;
        state.repairs = 0;
        if (window.__atvp_noshots_compat === state) window.__atvp_noshots_compat = null;
    };
    state.check();
})();
