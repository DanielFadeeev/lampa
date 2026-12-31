/*
 * Горизонт (Horizon) theme for Lampa 1.6.0 — Android TV / low-paint edition.
 * No storage writes, telemetry or external dependencies. No Shots compatibility
 * patches PlayerPanel.render/init only for the recognized recursive wrapper.
 * DOM references: yumata/lampa-source components/full/start.js,
 * templates/full/start_new.js, templates/items/line.js,
 * interaction/items/line/module/items.js and components/full.js
 * (re-audited against Lampa 3.5.8, upstream 1930c98).
 * Rollback: disable this plugin and restart Lampa, or call its destroy() method.
 */
(function () {
    'use strict';

    var VERSION = '1.6.0';
    var STYLE_ID = 'apple-tv-plus-ui-style';
    var PERF_KEY = 'atvp_perf_mode';
    var HERO_KEY = 'atvp_hero_enabled';
    var previous = window.__apple_tv_plus_ui;
    if (previous && !previous.destroyed) {
        if (previous.version === VERSION) return;
        if (typeof previous.destroy === 'function') previous.destroy();
        else {
            // 1.0.0 did not expose its event handlers. A reload is the only safe
            // upgrade: do not leave two competing observers/heroes running.
            console.warn('Horizon: restart Lampa to apply version ' + VERSION);
            return;
        }
    }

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

    function validPanel(panel) {
        return panel && typeof panel.find === 'function' && panel[0] &&
            panel[0].nodeType === 1 && panel[0].classList && panel[0].classList.contains('player-panel');
    }
    function getter() { return state.panel; }
    function check() {
        if (state.destroyed) return;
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

    var compat = window.__atvp_noshots_compat;
    var state = {
        heroEnabled: true, perfMode: null, light: false, frames: [], settings: null, storage: null,
        version: VERSION, destroyed: false, started: false,
        root: null, fullRoot: null, hero: null, scroll: null, refs: null, homeActive: false,
        currentCard: null, pendingCard: null, observedCard: null, heroSignature: '',
        resumeURL: '', imageURL: '', loadedImageURL: '', imageSlot: 0, requestedImage: null,
        imageRequestID: 0, failedImageURL: '', imageRetryAfter: 0, imageSettled: false,
        refreshTimer: 0, focusTimer: 0, imageTimer: 0, bootstrapTimer: 0, keyTimer: 0, rowTimer: 0,
        coverTimer: 0, pendingTimer: 0, warmImages: [], alignTimer: 0, frame: 0, bootstrapAttempts: 0, mount: null,
        mountObserver: null, activityObserver: null, homeObserver: null, cardObserver: null,
        homeObserverRoot: null, homeObserverMode: '', rowBodies: nodeSet(), rowCount: 0,
        homeBootstrapTimer: 0, jqueryBound: false, jquery: null, boundCards: [], boundCardSet: nodeSet(),
        stats: { refreshes: 0, heroUpdates: 0, imageRequests: 0, rowSyncs: 0, lateCards: 0 }
    };
    window.__apple_tv_plus_ui = state;

    var css = "/*\n * Apple TV-inspired presentation. Native Lampa structure, data and focus order\n * remain authoritative. Focus geometry stays fixed; only opacity fades remain.\n */\n\n/* Shared palette: private variables cannot leak into native Lampa components. */\nbody.atvp-ui {\n    --atvp-bg: #07080b;\n    --atvp-surface: #14161c;\n    --atvp-primary: #f5f5f7;\n    --atvp-secondary: #b5b7c1;\n    --atvp-muted: #90939e;\n    --atvp-line: rgba(255,255,255,0.11);\n    background: #07080b !important; background: var(--atvp-bg, #07080b) !important;\n    color: #f5f5f7 !important; color: var(--atvp-primary, #f5f5f7) !important;\n}\n\nbody.atvp-ui .background { opacity: .18 !important; filter: none !important; -webkit-filter: none !important; }\n\n/* A stable dark navigation surface is less expensive than live background blur. */\nbody.atvp-ui .head {\n    height: 2.75em !important;\n    background: linear-gradient(180deg,rgba(7,8,11,0.96),rgba(7,8,11,0.77)) !important;\n    border-bottom: 0;\n}\nbody.atvp-ui .head__body {\n    box-sizing: border-box;\n    height: 2.75em !important;\n    min-height: 0;\n    padding: .35em 1.65em !important;\n    background: transparent !important;\n}\nbody.atvp-ui .wrap__content { padding-top: 2.75em !important; }\nbody.atvp-ui .wrap__content .atvp-home { height: calc(100vh - 2.75em); max-height: 100%; }\nbody.atvp-ui .head__actions { align-items: center; }\nbody.atvp-ui .head__logo-icon {\n    overflow: visible;\n    flex-shrink: 0;\n    margin-right: 1em;\n    width: 1.85em;\n    height: 1.85em;\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: center;\n    border-radius: .4em;\n    background: transparent;\n}\nbody.atvp-ui .head__logo-icon > img[src*=\"logo-icon\"],\nbody.atvp-ui .head__logo-icon > svg:only-child { width: 100%; height: 100%; object-fit: contain; }\nbody.atvp-ui .head__title { font-size: .88em; font-weight: 500; letter-spacing: -.025em; opacity: .6; }\nbody.atvp-ui.atvp-clock-off .head__time { display: none !important; }\nbody.atvp-ui .head__action {\n    box-sizing: border-box;\n    width: 2em !important;\n    height: 2em !important;\n    padding: .35em !important;\n    margin-left: .85em !important;\n    border-radius: 50% !important;\n    transition: opacity .12s ease !important;\n}\nbody.atvp-ui .head__action > svg,\nbody.atvp-ui .head__action > img { width: 1.3em !important; height: 1.3em !important; }\nbody.atvp-ui .head__action.open--profile { padding: .18em !important; }\nbody.atvp-ui .head__action.open--profile > img,\nbody.atvp-ui .head__action.open--profile > svg { width: 1.64em !important; height: 1.64em !important; }\nbody.atvp-ui .head__markers { margin: 0 .4em 0 1em; font-size: .8em; }\nbody.atvp-ui .head__action.focus {\n    color: #101115 !important;\n    background: #f5f5f7 !important; background: var(--atvp-primary, #f5f5f7) !important;\n}\n\nbody.atvp-ui .menu,\nbody.atvp-ui .settings__content,\nbody.atvp-ui .selectbox__content,\nbody.atvp-ui .modal__content,\nbody.atvp-ui .context-menu {\n    color: #f5f5f7; color: var(--atvp-primary, #f5f5f7);\n    background: rgba(20,23,30,0.98) !important;\n    border: 1px solid rgba(255,255,255,.11); border: 1px solid var(--atvp-line, rgba(255,255,255,.11));\n\n}\nbody.atvp-ui .settings__content,\nbody.atvp-ui .selectbox__content,\nbody.atvp-ui .modal__content { border-radius: .9em !important; }\nbody.atvp-ui .menu__item,\nbody.atvp-ui .settings-param,\nbody.atvp-ui .selectbox-item { border-radius: .55em !important; }\nbody.atvp-ui .menu__item.focus,\nbody.atvp-ui .settings-param.focus,\nbody.atvp-ui .selectbox-item.focus {\n    color: #111318 !important;\n    background: #f5f5f7 !important; background: var(--atvp-primary, #f5f5f7) !important;\n}\nbody.atvp-ui .settings-param.focus .settings-param__name,\nbody.atvp-ui .settings-param.focus .settings-param__value,\nbody.atvp-ui .settings-param.focus .settings-param__descr { color: inherit !important; }\n\n/* Native advanced-animation keyframes otherwise bounce the inner poster while\n   navigating the shelf. Keep both levels stationary so Lampa's rail\n   scroller sees exactly the same geometry before and after a focus change. */\nbody.atvp-ui .card,\nbody.atvp-ui .card__view,\nbody.atvp-ui .head__action,\nbody.atvp-ui .menu__item,\nbody.atvp-ui .full-start__button,\nbody.atvp-ui .simple-button {\n    animation: none !important;\n    -webkit-animation: none !important;\n    transform: none !important;\n    -webkit-transform: none !important;\n\n}\n/* Native advanced-animation also translates the entire activity body on entry.\n   A fixed hero outside that body must not separate from its moving catalogue. */\nbody.atvp-ui .atvp-home > .activity__body,\nbody.atvp-ui .activity.atvp-full,\nbody.atvp-ui .activity.atvp-full.activity--load > .activity__body,\nbody.atvp-ui .atvp-full > .activity__body {\n    animation: none !important;\n    -webkit-animation: none !important;\n    transform: none !important;\n    -webkit-transform: none !important;\n    transition: none !important;\n}\n\n/* Never blend two interactive slides. Native Back removes the outgoing\n   slide after 200ms, earlier than the end of a standard artwork fade. */\nbody.atvp-ui .activity.atvp-home,\nbody.atvp-ui .activity.atvp-full {\n    background: #07080b;\n    transition: none !important;\n    animation: none !important;\n}\nbody.atvp-ui .activity.atvp-full { overflow: hidden; }\n/* Keep the last catalogue frame behind the native loader only. */\nbody.atvp-ui .activity.atvp-no-hero.atvp-waiting { opacity: 1 !important; pointer-events: none; }\nbody.atvp-ui .activity.atvp-full.atvp-entering { background: transparent !important; }\nbody.atvp-ui .activity.atvp-full.atvp-entering > .activity__body { opacity: 0 !important; }\nbody.atvp-ui .activity.atvp-full.atvp-leaving,\nbody.atvp-ui .activity.atvp-full:not(.activity--active) {\n    opacity: 0 !important;\n    visibility: hidden !important;\n    pointer-events: none !important;\n}\n\n/* The focus ring fades without resizing a card or repainting a moving shadow. */\nbody.atvp-ui .card {\n    transition: none !important;\n}\nbody.atvp-ui .card .card__img {\n    transition: opacity .2s ease !important;\n    animation: none !important;\n    transform: none !important;\n    -webkit-transform: none !important;\n}\nbody.atvp-ui .card__img,\nbody.atvp-ui .card__view,\nbody.atvp-ui .card__filter { border-radius: .6em !important; }\nbody.atvp-ui .card__view { background: #17191f; transition: none !important; }\nbody.atvp-ui .card.focus,\nbody.atvp-ui .card.hover { z-index: 2; }\nbody.atvp-ui .card .card__view:after {\n    content: \"\";\n    position: absolute;\n    top: -3px !important;\n    left: -3px !important;\n    right: -3px !important;\n    bottom: -3px !important;\n    border: 2px solid #fff !important;\n    border-radius: calc(.6em + 3px) !important;\n\n    pointer-events: none;\n    z-index: 3 !important;\n    opacity: 0;\n    transition: opacity .12s ease !important;\n}\nbody.atvp-ui .card.focus .card__view:after,\nbody.atvp-ui .card.hover .card__view:after { opacity: 1; }\nbody.atvp-ui .card__promo { background: linear-gradient(0deg,rgba(7,8,11,.85),rgba(7,8,11,0)) !important; }\nbody.atvp-ui .card__title {\n    color: #e8e9ed;\n    font-size: 1.02em !important;\n    font-weight: 500;\n    letter-spacing: -.015em;\n    line-height: 1.3;\n    -webkit-line-clamp: 2 !important;\n}\nbody.atvp-ui .card.focus .card__title,\nbody.atvp-ui .card.hover .card__title { color: #fff; }\nbody.atvp-ui .card__age { font-size: .82em; color: #90939e; color: var(--atvp-muted, #90939e); }\nbody.atvp-ui .card__vote,\nbody.atvp-ui .card__quality,\nbody.atvp-ui .card__type {\n    color: #f5f5f7 !important; color: var(--atvp-primary, #f5f5f7) !important;\n    background: rgba(16,18,23,0.91) !important;\n    border: 1px solid rgba(255,255,255,0.09);\n    border-radius: .3em !important;\n}\nbody.atvp-ui .torrent-item,\nbody.atvp-ui .online-prestige,\nbody.atvp-ui .full-person,\nbody.atvp-ui .full-episode,\nbody.atvp-ui .full-review,\nbody.atvp-ui .tag-count,\nbody.atvp-ui .selector { border-radius: .6em; }\n/* A border inside a rounded, non-interactive layer follows the corners on old TVs. */\nbody.atvp-ui .torrent-item.focus,\nbody.atvp-ui .online-prestige.focus,\nbody.atvp-ui .full-review.focus,\nbody.atvp-ui .tag-count.focus,\nbody.atvp-ui .full-descr__text.focus,\nbody.atvp-ui .items-line__more.focus,\nbody.atvp-ui .simple-keyboard-button.focus,\nbody.atvp-ui .keyboard-key.focus {\n    position: relative;\n    color: #fff !important;\n    background: rgba(255,255,255,.06) !important;\n}\nbody.atvp-ui .torrent-item.focus:after,\nbody.atvp-ui .online-prestige.focus:after,\nbody.atvp-ui .full-review.focus:after,\nbody.atvp-ui .tag-count.focus:after,\nbody.atvp-ui .full-descr__text.focus:after,\nbody.atvp-ui .items-line__more.focus:after,\nbody.atvp-ui .simple-keyboard-button.focus:after,\nbody.atvp-ui .keyboard-key.focus:after {\n    content: \"\";\n    position: absolute;\n    top: 0;\n    right: 0;\n    bottom: 0;\n    left: 0;\n    pointer-events: none;\n    border: 2px solid #fff;\n    border-radius: inherit;\n    box-sizing: border-box;\n}\nbody.atvp-ui .card .card__quality {\n    left: .65em !important;\n    top: .65em !important;\n    bottom: auto !important;\n    padding: .24em .46em !important;\n    font-size: .78em;\n    font-weight: 600;\n    line-height: 1.2;\n    max-width: 54%;\n    box-sizing: border-box;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\nbody.atvp-ui .card .card__type {\n    left: auto !important;\n    right: .65em !important;\n    top: .65em !important;\n    font-size: .78em;\n    font-weight: 600;\n    line-height: 1.2;\n    padding: .24em .4em;\n    max-width: 32%;\n    overflow: hidden;\n    white-space: nowrap;\n    box-sizing: border-box;\n}\nbody.atvp-ui .card .card__icons { top: 2.25em; }\nbody.atvp-ui .card .card__quality > div {\n    background: transparent !important;\n    color: inherit !important;\n    padding: 0 !important;\n    border: 0 !important;\n    font-size: inherit !important;\n}\nbody.atvp-ui .card .card__vote { font-size: 1em; right: .5em; bottom: .5em; }\nbody.atvp-ui .torrent-item__title { font-size: 1.13em; word-break: normal; word-wrap: break-word; overflow-wrap: break-word; }\nbody.atvp-ui .torrent-item__ffprobe { font-size: .9em; }\nbody.atvp-ui .torrent-item__ffprobe > div {\n    padding: .28em .45em;\n    margin: .38em .38em 0 0;\n    background: rgba(255,255,255,.12);\n\n}\nbody.atvp-ui .torrent-item__details { flex-wrap: wrap; color: #c6cbd5; clear: both; }\nbody.atvp-ui .torrent-item__details > div { margin-top: .32em; }\nbody.atvp-ui .torrent-item .torrent-item__size {\n    flex: none;\n    white-space: nowrap;\n    margin-left: auto !important;\n    color: #f5f5f7 !important;\n    background: #303745 !important;\n    font-weight: 700;\n}\nbody.atvp-ui .torrent-item.focus .torrent-item__size {\n    color: #111318 !important;\n    background: #f5f5f7 !important;\n}\nbody.atvp-ui .torrent-item .torrent-item__size > * { color: inherit !important; }\nbody.atvp-ui .online-prestige.focus * { color: inherit; }\nbody.atvp-ui .full-person.focus:after,\nbody.atvp-ui .full-episode.focus:after { border-width: 2px !important; border-radius: .9em !important; }\nbody.atvp-ui .full-descr__text { line-height: 1.55; color: #d5d8e1; max-width: 46em; }\nbody.atvp-ui .items-line__more { background: rgba(255,255,255,.1); }\nbody.atvp-ui .items-line__title,\nbody.atvp-ui .category-full__title { font-weight: 600 !important; letter-spacing: -.025em; }\n\n/* Reuse native action elements so remote control and third-party actions survive. */\nbody.atvp-ui .full-start__button,\nbody.atvp-ui .simple-button {\n    border-radius: .65em !important;\n    transition: opacity .12s ease !important;\n\n}\nbody.atvp-ui .full-start__button.focus,\nbody.atvp-ui .simple-button.focus {\n    color: #111318 !important;\n    background: #f5f5f7 !important; background: var(--atvp-primary, #f5f5f7) !important;\n}\nbody.atvp-ui .full-start__poster,\nbody.atvp-ui .full-start__img,\nbody.atvp-ui .full-start-new__poster,\nbody.atvp-ui .full-start-new__img { border-radius: .7em !important; }\n\n/* Native detail screen: real poster, real source metadata and a quiet vignette. */\nbody.atvp-ui .atvp-full .full-start-new {\n    position: relative;\n    background: linear-gradient(90deg,rgba(7,8,11,0.85) 0%,rgba(7,8,11,0.64) 49%,rgba(7,8,11,0.16) 100%);\n    border-radius: .85em;\n}\nbody.atvp-ui .atvp-full .full-start-new__body { align-items: flex-start; }\nbody.atvp-ui .atvp-full .full-start-new__right { min-width: 0; }\nbody.atvp-ui .atvp-full .full-start-new__left { margin-right: 2.5em; }\nbody.atvp-ui .full-start-new__title img,\nbody.atvp-ui .atvp-hero__clearlogo {\n    max-width: 100%;\n    max-height: 12vh;\n    object-fit: contain;\n    object-position: left center;\n}\nbody.atvp-ui .atvp-full .full-start-new__poster { border: 1px solid rgba(255,255,255,0.11); }\nbody.atvp-ui .atvp-full .full-start-new__head {\n    color: #c0c4ce;\n    font-size: .88em;\n    font-weight: 500;\n    letter-spacing: .025em;\n    margin-bottom: .7em;\n}\nbody.atvp-ui .atvp-full .full-start-new__title {\n    font-size: 3.05em !important;\n    font-weight: 700;\n    line-height: 1.08 !important;\n    letter-spacing: -.04em;\n    white-space: normal !important;\n    overflow: hidden;\n    display: -webkit-box;\n    -webkit-line-clamp: 2;\n    -webkit-box-orient: vertical;\n    word-wrap: break-word; overflow-wrap: break-word;\n}\nbody.atvp-ui .atvp-full .full-start-new__tagline {\n    color: #d2d4dc;\n    font-size: 1.03em !important;\n    line-height: 1.4;\n    margin-top: .7em;\n    max-height: 2.8em;\n    overflow: hidden;\n}\nbody.atvp-ui .atvp-full .full-start-new__rate-line {\n    display: flex;\n    align-items: center;\n    flex-wrap: wrap;\n    margin: 1.05em 0 .8em;\n}\n/* IMDb/KP arrive asynchronously. Empty slots are not reserved (that left a\n   hole between TMDB and the age badge): they stay display:none until a real\n   rating arrives and then join the row in place. Only the row's height is\n   fixed, so the details and action buttons below never move. */\nbody.atvp-ui .atvp-full .full-start-new__rate-line { min-height: 2.35em; box-sizing: content-box; }\nbody.atvp-ui .atvp-full .full-start-new__rate-line,\nbody.atvp-ui .atvp-full .full-start-new__rate-line .full-start__rate,\nbody.atvp-ui .atvp-full .full-start-new__rate-line .full-start__rate > * {\n    animation: none !important;\n    -webkit-animation: none !important;\n    transition: none !important;\n    opacity: 1 !important;\n}\nbody.atvp-ui .atvp-full .full-start-new__rate-line .full-start__rate {\n    box-sizing: border-box;\n    flex: 0 0 5.8em;\n    width: 5.8em;\n    height: 2.35em;\n    font-variant-numeric: tabular-nums;\n}\nbody.atvp-ui .atvp-full .full-start__rate,\nbody.atvp-ui .atvp-full .full-start__pg,\nbody.atvp-ui .atvp-full .full-start__status {\n    margin: 0 !important;\n    border: 1px solid rgba(255,255,255,0.15);\n    border-radius: .3em;\n    background: rgba(18,21,27,0.85);\n    line-height: 1.2;\n    padding: .3em .5em;\n}\nbody.atvp-ui .atvp-full .full-start__rate > div:first-child { font-weight: 600; }\nbody.atvp-ui .atvp-full .full-start__rate > div + div {\n    color: #b9becb;\n    font-size: .68em;\n    letter-spacing: .045em;\n}\nbody.atvp-ui .atvp-full .full-start__pg,\nbody.atvp-ui .atvp-full .full-start__status { font-size: .8em; letter-spacing: .025em; }\nbody.atvp-ui .atvp-full .tag--quality > div,\nbody.atvp-ui .atvp-full .full-start__quality {\n    border: 1px solid rgba(255,255,255,0.25);\n    border-radius: .3em;\n    padding: .2em .4em;\n    font-weight: 600;\n    letter-spacing: .04em;\n}\nbody.atvp-ui .atvp-full .full-start-new__details {\n    color: #c0c4ce;\n    font-size: .88em;\n    line-height: 1.65;\n    margin: .75em 0;\n}\nbody.atvp-ui .atvp-full .full-start-new__split { opacity: .4; padding: 0 .5em; }\nbody.atvp-ui .atvp-full .full-start-new__reactions { font-size: .82em; opacity: .85; }\nbody.atvp-ui .atvp-full .full-start-new__buttons {\n    display: flex;\n    align-items: center;\n    flex-wrap: wrap;\n    margin-top: 1.2em;\n}\nbody.atvp-ui .atvp-full .full-start-new__rate-line > * {\n    margin: 0 .5em .4em 0 !important;\n}\nbody.atvp-ui .atvp-full .full-start-new__buttons > * {\n    margin: 0 .65em .5em 0 !important;\n    box-sizing: border-box;\n}\nbody.atvp-ui .atvp-full .full-start-new__buttons > .full-start__button {\n    flex: 0 0 auto;\n    min-height: 2.85em;\n    max-width: 100%;\n    background: rgba(255,255,255,0.07);\n    border: 1px solid rgba(255,255,255,0.11);\n}\n/* Native Lampa hides every nonfocused action label with display:none. That\n   shrinks Play and expands the next button, pushing all remaining actions on\n   each key press. Reserve every label at all times; native handlers and focus\n   order survive, and text-only third-party actions remain readable. */\nbody.atvp-ui .atvp-full .full-start-new__buttons > .full-start__button > span {\n    display: inline-block !important;\n    max-width: 14em;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\nbody.atvp-ui .full-start-new__buttons > .selector:not(.focus),\nbody.atvp-ui .full-start-new__buttons > .full-start__button:not(.focus) {\n    color: #f5f5f7 !important; color: var(--atvp-primary, #f5f5f7) !important;\n    background: rgba(255,255,255,.07) !important;\n}\nbody.atvp-ui .full-start-new__buttons > .button--play:not(.focus) {\n    color: #f5f5f7 !important; color: var(--atvp-primary, #f5f5f7) !important;\n    background: rgba(255,255,255,.16) !important;\n    border: 1px solid rgba(255,255,255,.22);\n}\nbody.atvp-ui .full-start-new__buttons > .button--play {\n    font-weight: 600;\n    padding-left: 1.1em;\n    padding-right: 1.25em;\n}\nbody.atvp-ui .atvp-full .full-start-new__buttons > .focus {\n    color: #111318 !important;\n    background: #f5f5f7 !important; background: var(--atvp-primary, #f5f5f7) !important;\n    border-color: transparent !important;\n}\nbody.atvp-ui .full-start-new__buttons > .focus:after { display: none !important; }\nbody.atvp-ui .atvp-full .full-start__background {\n    filter: none !important;\n    -webkit-filter: none !important;\n    opacity: 0;\n    animation: none !important;\n    -webkit-animation: none !important;\n    transition: opacity .32s ease !important;\n}\nbody.atvp-ui .atvp-full .full-start__background.loaded { opacity: .68; }\nbody.atvp-ui .atvp-full .full-start__background.dim { opacity: .13; }\n\n/* Lampa offsets .wrap__content by the 2.75em header. Both edges use the\n   same band inside that remaining viewport, including on font changes. */\nbody.atvp-ui .atvp-home { --atvp-hero-height: 45vh; }\nbody.atvp-ui .atvp-home.atvp-no-hero .atvp-main-scroll {\n    top: 0 !important;\n    height: 100% !important;\n}\nbody.atvp-ui .atvp-home > .activity__body { height: 100% !important; }\nbody.atvp-ui .atvp-main-scroll {\n    position: absolute !important;\n    top: 45vh !important; top: var(--atvp-hero-height, 45vh) !important;\n    left: 0;\n    right: 0;\n    bottom: 0;\n    height: calc(100% - 45vh) !important; height: calc(100% - var(--atvp-hero-height, 45vh)) !important;\n}\nbody.atvp-ui .atvp-main-scroll > .scroll__content { padding-top: .85em !important; }\nbody.atvp-ui .atvp-home .items-line { padding-bottom: 1.5em; }\nbody.atvp-ui .atvp-home .items-line__title { font-size: 1.25em; line-height: 1.25; }\nbody.atvp-ui .atvp-home .card__title { font-size: .94em !important; word-wrap: break-word; overflow-wrap: break-word; }\nbody.atvp-ui .atvp-home .card__age { font-size: .74em; }\n/* Keep native scroll coordinates and reserve two lines for poster captions. */\nbody.atvp-ui .atvp-no-hero .items-line { padding-bottom: 1.15em; }\nbody.atvp-ui .atvp-no-hero .items-line__title { font-weight: 600; letter-spacing: -.02em; }\nbody.atvp-ui .atvp-home.atvp-no-hero .items-line--type-default .card:not(.card--wide):not(.card--collection):not(.card--folder) {\n    width: 12.4vw !important;\n    max-width: 22vh !important;\n}\nbody.atvp-ui .atvp-home.atvp-no-hero .items-line--type-default .card__view { margin-bottom: .6em; }\nbody.atvp-ui .atvp-home.atvp-no-hero .items-line--type-default .card__title { min-height: 2.6em; }\nbody.atvp-ui .atvp-home.atvp-no-hero .items-line--type-default .card__age { margin-top: .28em; }\nbody.atvp-ui .atvp-hero {\n    position: absolute;\n    left: 0;\n    top: 0;\n    right: 0;\n    height: 45vh; height: var(--atvp-hero-height, 45vh);\n    overflow: hidden;\n    isolation: isolate;\n    pointer-events: none;\n    z-index: 1;\n    background: #0c1018;\n}\nbody.atvp-ui .atvp-hero__stage {\n    position: absolute;\n    top: 0;\n    bottom: 0;\n    right: 0;\n    --atvp-frame-ratio: 1.777778;\n    width: calc(45vh * .88 * 1.777778); width: calc(var(--atvp-hero-height, 45vh) * .88 * var(--atvp-frame-ratio, 1.777778));\n    max-width: 100%;\n    height: 88%;\n    max-height: calc(100vw / 1.777778); max-height: calc(100vw / var(--atvp-frame-ratio, 1.777778));\n    margin: 0;\n}\nbody.atvp-ui .atvp-hero__stage:after {\n    content: \"\";\n    position: absolute;\n    top: 0;\n    bottom: 0;\n    left: 0;\n    right: 0;\n    background: linear-gradient(0deg,#0c1018,rgba(12,16,24,0) 9%),\n                linear-gradient(90deg,#0c1018,rgba(12,16,24,0) 24%);\n}\nbody.atvp-ui .atvp-hero__art {\n    position: absolute;\n    right: 0;\n    top: 0;\n    width: 100%;\n    height: 100%;\n    object-fit: cover;\n    object-position: center 20%;\n    opacity: 0;\n    transition: opacity .32s ease;\n}\nbody.atvp-ui .atvp-hero__art.atvp-image-visible { opacity: .98; }\nbody.atvp-ui .atvp-hero__cover {\n    position: absolute;\n    top: 0;\n    height: 100%;\n    width: 54%;\n    right: 0;\n    object-fit: cover;\n    object-position: center 10%;\n    opacity: 0;\n    transition: opacity .32s ease;\n}\nbody.atvp-ui .atvp-hero__cover:not([hidden]) ~ .atvp-hero__shade {\n    background: linear-gradient(180deg,rgba(7,8,11,.96),rgba(7,8,11,0) 20%),\n        linear-gradient(0deg,#07080b 10%,rgba(7,8,11,0) 40%),\n        linear-gradient(90deg,#090c12 0%,#101620 46%,rgba(16,22,32,.66) 54%,rgba(16,22,32,0) 72%);\n}\nbody.atvp-ui .atvp-hero__cover.atvp-image-visible { opacity: 1; }\n/* Keep the zero-opacity layer styled before a cached poster loads. */\nbody.atvp-ui .atvp-hero__cover[hidden] { display: block !important; visibility: hidden; }\nbody.atvp-ui.atvp-light .atvp-hero__art,\nbody.atvp-ui.atvp-light .atvp-hero__cover { transition: opacity .24s ease; }\nbody.atvp-ui .atvp-home:not(.atvp-no-hero) .atvp-main-scroll {\n    background: linear-gradient(180deg,#07080b 0%,#07080b 24%,rgba(7,8,11,0) 96%);\n}\nbody.atvp-ui .atvp-hero__shade {\n    position: absolute;\n    top: 0;\n    left: 0;\n    right: 0;\n    bottom: -2px;\n    background: linear-gradient(0deg,#07080b 0%,#07080b 10%,rgba(7,8,11,.36) 19%,rgba(7,8,11,0) 40%),\n                linear-gradient(90deg,#090c12 0%,rgba(12,16,24,.86) 34%,rgba(12,16,24,.5) 48%,rgba(12,16,24,0) 66%);\n    z-index: 1;\n}\nbody.atvp-ui .atvp-hero__content {\n    position: relative;\n    box-sizing: border-box;\n    display: flex;\n    flex-direction: column;\n    justify-content: center;\n    height: 100%;\n    width: 60%;\n    max-width: 66em;\n    padding: 3vh 4vw 5vh;\n    font-size: calc(1.5vh + .3em);\n    z-index: 2;\n}\nbody.atvp-ui .atvp-hero__content > * { flex: 0 0 auto; min-width: 0; }\nbody.atvp-ui .atvp-hero__eyebrow {\n    color: #c2cad8;\n    text-transform: uppercase;\n    font-size: .72em;\n    font-weight: 600;\n    letter-spacing: .16em;\n    margin-bottom: .8em;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\nbody.atvp-ui .atvp-hero__eyebrow[hidden] { display: none !important; }\nbody.atvp-ui .atvp-hero__title {\n    color: #f5f5f7; color: var(--atvp-primary, #f5f5f7);\n    font-size: 2.95em;\n    font-weight: 700;\n    line-height: 1.08;\n    letter-spacing: -.04em;\n    overflow: hidden;\n    word-wrap: break-word; overflow-wrap: break-word;\n    display: -webkit-box;\n    -webkit-line-clamp: 2;\n    -webkit-box-orient: vertical;\n}\nbody.atvp-ui .atvp-hero__title,\nbody.atvp-ui .atvp-hero__meta,\nbody.atvp-ui .atvp-hero__overview { text-shadow: 0 1px 2px rgba(0,0,0,.55); }\nbody.atvp-ui .atvp-hero__meta { display: flex; align-items: center; flex-wrap: nowrap; color: #d0d2d9; font-size: .75em; line-height: 1.45; margin-top: .9em; }\nbody.atvp-ui .atvp-hero__rating {\n    display: inline-flex;\n    align-items: center;\n    margin-right: .8em;\n    padding: .12em .55em .12em .4em;\n    font-weight: 700;\n    color: #fff;\n    background: rgba(255,255,255,.14);\n    border: 1px solid rgba(255,255,255,.22);\n    border-radius: .4em;\n    text-shadow: none;\n}\nbody.atvp-ui .atvp-hero__rating svg { width: .95em; height: .95em; margin-right: .3em; color: #f5f5f7; }\nbody.atvp-ui .atvp-hero__rating[hidden] { display: none !important; }\nbody.atvp-ui .atvp-hero__overview {\n    color: #d5d8e1;\n    font-size: .92em;\n    line-height: 1.4;\n    margin-top: .8em;\n    max-width: 32em;\n    overflow: hidden;\n    display: -webkit-box;\n    -webkit-line-clamp: 2;\n    -webkit-box-orient: vertical;\n}\nbody.atvp-ui .atvp-hero__overview[hidden] { display: none !important; }\n\n/* Keep two-line titles and actions inside the safe region on smaller TV output. */\n/* Native poster dimensions also need a height budget below the fixed TV header.\n   Pure CSS keeps rows stable without a resize handler or synchronous measuring. */\nbody.atvp-ui .atvp-home .items-line .card:not(.card--wide):not(.card--collection):not(.card--folder) {\n    width: 11em !important;\n    max-width: 18.5vh !important;\n    flex-basis: auto !important;\n}\n@media (max-height: 720px) {\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 2.75em !important; }\n    body.atvp-ui .atvp-full .full-start-new__left { margin-right: 2em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons { margin-top: .9em; }\n}\n@media (max-height: 600px) {\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 2.5em !important; }\n}\n\n/* Landscape TV detail view is a cinematic stage rather than a poster/text split.\n   Only the decorative detail-poster column is hidden; catalogue posters, data,\n   action elements and their Controller order are unchanged. */\n@media (min-width: 790px) {\n    /* A plain gradient layer between backdrop and content: no mask, no seam. */\n    body.atvp-ui .atvp-full .activity__body > .layer--wheight { position: relative; z-index: 0; isolation: isolate; }\n    body.atvp-ui .atvp-preview:before,\n    body.atvp-ui .atvp-full .activity__body > .layer--wheight:before {\n        content: \"\";\n        position: absolute;\n        top: 0;\n        left: 0;\n        right: 0;\n        height: 100vh;\n        z-index: -1;\n        pointer-events: none;\n        background: linear-gradient(90deg,rgba(7,8,11,.94) 0%,rgba(7,8,11,.62) 38%,rgba(7,8,11,.1) 80%),linear-gradient(180deg,rgba(7,8,11,0) 0%,rgba(7,8,11,0) 46%,rgba(7,8,11,.86) 78%,#07080b 89%,#07080b 100%);\n    }\n    body.atvp-ui .atvp-full .atvp-bridge { opacity: .94; pointer-events: none; }\n    body.atvp-ui .atvp-full .atvp-bridge,\n    body.atvp-ui .atvp-full .full-start__background {\n        position: absolute;\n        top: 0;\n        left: 0;\n        right: 0;\n        width: 100%;\n        height: 100vh;\n        -webkit-mask: none !important;\n        mask: none !important;\n        object-fit: cover;\n        object-position: 50% 25%;\n        z-index: -2;\n    }\n    body.atvp-ui .atvp-full .full-start__background.loaded { opacity: .94; }\n    body.atvp-ui .atvp-full .full-start__background[src*=\"img_broken\"] { display: none !important; }\n    body.atvp-ui .atvp-full .full-start__background.dim { opacity: .15; }\n    body.atvp-ui .atvp-full .full-start-new {\n        z-index: 1;\n        border-radius: 0;\n        background: transparent;\n    }\n    body.atvp-ui .atvp-full .full-start-new__body {\n        position: relative;\n        box-sizing: border-box;\n        min-height: 60vh;\n        padding: 2.6em 2.5em 2.8em;\n        align-items: flex-start;\n        justify-content: flex-start;\n    }\n    body.atvp-ui .atvp-full .full-start-new__left {\n        display: block;\n        position: absolute;\n        right: 0;\n        top: 0;\n        width: 52%;\n        height: 100%;\n        z-index: -1;\n        overflow: hidden;\n        margin: 0;\n        pointer-events: none;\n    }\n    body.atvp-ui .atvp-full .full-start__background:not([src*=\"img_broken\"]) ~ .scroll .full-start-new__left { display: none; }\n    body.atvp-ui .atvp-full .full-start-new__left .full-start-new__poster {\n        position: absolute;\n        top: 0;\n        width: 100%;\n        height: 100%;\n        padding: 0;\n        border: 0;\n        border-radius: 0 !important;\n    }\n    body.atvp-ui .atvp-full .full-start-new__left .full-start-new__img {\n        width: 100%;\n        height: 100%;\n        object-fit: cover;\n        object-position: center 10%;\n        border-radius: 0 !important;\n    }\n    body.atvp-ui .atvp-full .full-start-new__left:after {\n        content: \"\";\n        position: absolute;\n        top: 0;\n        left: 0;\n        right: 0;\n        bottom: 0;\n        background: linear-gradient(180deg,#07080b,rgba(7,8,11,0) 14%),\n            linear-gradient(0deg,#07080b,rgba(7,8,11,0) 45%),\n            linear-gradient(90deg,#07080b,rgba(7,8,11,.72) 20%,rgba(7,8,11,0) 61%),\n            linear-gradient(270deg,#07080b,rgba(7,8,11,0) 10%);\n    }\n    body.atvp-ui .atvp-full .full-start-new__right {\n        box-sizing: border-box;\n        flex: 0 0 62%;\n        width: 62%;\n        max-width: 42em;\n        margin: 0;\n        padding: 0;\n    }\n    body.atvp-ui .atvp-full .full-start-new__title {\n        height: 2.04em !important;\n        box-sizing: border-box;\n        font-size: 4em !important;\n        line-height: 1.02 !important;\n        letter-spacing: -.045em;\n    }\n    body.atvp-ui .atvp-full .full-start-new__title img {\n        display: block;\n        height: 100% !important;\n        max-height: 100% !important;\n        width: 100% !important;\n        object-fit: contain;\n        object-position: left top;\n    }\n    body.atvp-ui .atvp-full .full-start-new__head { min-height: 1.3em; line-height: 1.3; font-size: .8em; margin-bottom: .8em; }\n    body.atvp-ui .atvp-full .full-start-new__tagline { min-height: 1.4em; font-size: .98em !important; max-height: 1.4em; margin-top: .8em; }\n    body.atvp-ui .atvp-full .full-start-new__rate-line { min-height: 2.75em; font-size: .9em; margin: 1em 0 .75em; }\n    body.atvp-ui .atvp-full .full-start-new__details { min-height: 1.65em; font-size: .85em; margin: .75em 0 0; }\n    body.atvp-ui .atvp-full .full-start-new__reactions { display: none; }\n    body.atvp-ui .atvp-full .full-start-new__buttons { min-height: 3.5em; margin-top: 1.35em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons > .full-start__button { border-radius: 999px !important; min-height: 3em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons > .button--play { padding-left: 1.3em; padding-right: 1.5em; }\n}\n@media (min-width: 790px) and (max-height: 720px) {\n    body.atvp-ui .atvp-full .full-start-new__body { min-height: 61vh; padding: 2em 2.3em; }\n    body.atvp-ui .atvp-full .full-start-new__right { flex-basis: 67%; width: 67%; }\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 3.45em !important; }\n    body.atvp-ui .atvp-full .full-start-new__head { margin-bottom: .6em; }\n    body.atvp-ui .atvp-full .full-start-new__tagline { margin-top: .6em; }\n    body.atvp-ui .atvp-full .full-start-new__rate-line { margin: .8em 0 .6em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons { margin-top: 1em; }\n}\n@media (min-width: 790px) and (max-height: 600px) {\n    body.atvp-ui .atvp-full .full-start-new__body { min-height: 63vh; padding: 1.6em 2em; }\n    body.atvp-ui .atvp-full .full-start-new__right { flex-basis: 72%; width: 72%; }\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 3em !important; }\n    body.atvp-ui .atvp-full .full-start-new__tagline { display: none; }\n}\n\nbody.atvp-ui.atvp-light .activity.atvp-home,\nbody.atvp-ui.atvp-light .activity.atvp-full,\nbody.atvp-ui.atvp-light .activity.atvp-full > .activity__body,\nbody.atvp-ui.atvp-light .atvp-full .full-start__background,\nbody.atvp-ui.atvp-light .card__view:after { transition: none !important; }\n\n/* Native animation preference and OS reduced-motion preference are respected. */\n@media (prefers-reduced-motion: reduce) {\n    body.atvp-ui .card,\n    body.atvp-ui .card__view:after,\n    body.atvp-ui .head__action,\n    body.atvp-ui .full-start__button,\n    body.atvp-ui .simple-button,\n    body.atvp-ui .card .card__img,\n    body.atvp-ui .atvp-hero__cover,\n    body.atvp-ui .atvp-hero__art,\n    body.atvp-ui .full-start__background { transition: none !important; }\n    body.atvp-ui .card.focus,\n    body.atvp-ui .card.hover,\n    body.atvp-ui .head__action.focus,\n    body.atvp-ui .full-start__button.focus,\n    body.atvp-ui .simple-button.focus { transform: none !important; }\n}\nbody.atvp-ui.no--animation .card,\nbody.atvp-ui.no--animation .card__view:after,\nbody.atvp-ui.no--animation .head__action,\nbody.atvp-ui.no--animation .full-start__button,\nbody.atvp-ui.no--animation .simple-button,\nbody.atvp-ui.no--animation .card .card__img,\nbody.atvp-ui.no--animation .atvp-hero__cover,\nbody.atvp-ui.no--animation .atvp-hero__art,\nbody.atvp-ui.no--animation .full-start__background { transition: none !important; }\nbody.atvp-ui.no--animation .card.focus,\nbody.atvp-ui.no--animation .card.hover,\nbody.atvp-ui.no--animation .head__action.focus,\nbody.atvp-ui.no--animation .full-start__button.focus,\nbody.atvp-ui.no--animation .simple-button.focus { transform: none !important; }\n\n/* Keep the score and genre list on one baseline, even with long translations. */\nbody.atvp-ui .atvp-hero__rating { flex: none; }\nbody.atvp-ui .atvp-hero__facts {\n    min-width: 0;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\nbody.atvp-ui .atvp-hero__overview { word-wrap: break-word; overflow-wrap: break-word; }\n@media (min-aspect-ratio: 19/10), (max-height: 540px) {\n    body.atvp-ui .atvp-hero__content { font-size: 2.2vh; }\n}\n@media (max-aspect-ratio: 4/3) {\n    body.atvp-ui .atvp-hero__content { width: 88%; }\n    body.atvp-ui .atvp-hero__stage:after { background: linear-gradient(0deg,#0c1018,transparent 12%,transparent 88%,#0c1018); }\n    body.atvp-ui .atvp-hero__shade {\n        background: linear-gradient(0deg,#07080b 10%,rgba(7,8,11,.3) 40%,rgba(7,8,11,.12)),\n            linear-gradient(90deg,rgba(7,8,11,.88),rgba(7,8,11,.12));\n    }\n}\n\n/* Store tiles in Lampa 3.5.8: preserve native icons, prices and status flags. */\nbody.atvp-ui .extensions__item--store { background-color: #14161c; background-color: var(--atvp-surface, #14161c); }\nbody.atvp-ui .extensions__item--store.focus { background-color: #25324a; }\nbody.atvp-ui .extensions__item--store.focus:after { border-color: #f5f5f7; z-index: 1; }\nbody.atvp-ui .extensions__item--store .extensions__item-name { color: #f5f5f7; color: var(--atvp-primary, #f5f5f7); }\n\n/* Pointer users keep the same card geometry as remote users. */\n@media (hover: hover) and (pointer: fine) {\n    body.atvp-ui .card.selector, body.atvp-ui .head__action,\n    body.atvp-ui .items-line__more, body.atvp-ui .full-start__button { cursor: pointer; }\n    body.atvp-ui .atvp-home .card__age { font-size: .8em; color: #adb5c5; }\n}\n\n@media (max-aspect-ratio: 4/3) {\n    body.atvp-ui .atvp-hero__cover:not([hidden]) ~ .atvp-hero__content { width: 71%; }\n    body.atvp-ui .atvp-home .items-line.items-line--type-default .card:not(.card--wide):not(.card--collection):not(.card--folder) { width: 17vw !important; }\n}\n@media (max-aspect-ratio: 1/1) {\n    body.atvp-ui .atvp-hero__content { font-size: calc(1vh + 1vw); }\n    body.atvp-ui .atvp-home .items-line.items-line--type-default .card:not(.card--wide):not(.card--collection):not(.card--folder) { width: 26vw !important; }\n}\n@media (min-aspect-ratio: 21/9) {\n    body.atvp-ui .atvp-full .full-start-new__body { font-size: 2.3vh; }\n\n}\n\n/* Instant read-only detail surface, visible only during native loading. */\nbody.atvp-ui .activity.atvp-full .full-start__background.atvp-pending,\nbody.atvp-ui .activity.atvp-previewing .full-start__background { opacity: 0 !important; transition: none !important; }\nbody.atvp-ui .atvp-preview { display: none; }\nbody.atvp-ui .activity--load > .atvp-preview {\n    display: flex;\n    position: absolute;\n    top: 0;\n    bottom: 0;\n    left: 0;\n    right: 0;\n    align-items: center;\n    background: #07080b;\n    pointer-events: none;\n    overflow: hidden;\n}\nbody.atvp-ui .atvp-preview > img {\n    position: absolute;\n    top: 0;\n    right: 0;\n    width: 100%;\n    height: 100vh;\n    opacity: .94;\n    object-fit: cover;\n    object-position: center 25%;\n}\nbody.atvp-ui .atvp-preview > .atvp-preview__poster {\n    width: 52%;\n    height: 68%;\n    object-position: center 10%;\n}\nbody.atvp-ui .atvp-preview:before {\n    z-index: 1;\n}\n@media (max-width: 789px) {\nbody.atvp-ui .atvp-preview:before {\n    content: \"\";\n    position: absolute;\n    top: 0;\n    left: 0;\n    bottom: 0;\n    right: 0;\n    background: linear-gradient(0deg,#07080b 10%,rgba(7,8,11,0) 65%),linear-gradient(90deg,#07080b 0%,rgba(7,8,11,.76) 40%,rgba(7,8,11,.05) 80%);\n}\n}\nbody.atvp-ui .atvp-preview__copy {\n    z-index: 2;\n    width: 58%;\n    margin: 0 4vw 15vh;\n    font-size: 2.3vh;\n}\nbody.atvp-ui .atvp-preview__meta { color: #c0c4ce; margin-bottom: .8em; }\nbody.atvp-ui .atvp-preview__title, body.atvp-ui .atvp-preview__text {\n    display: -webkit-box;\n    -webkit-box-orient: vertical;\n    overflow: hidden;\n    word-wrap: break-word; overflow-wrap: break-word;\n    -webkit-line-clamp: 2;\n}\nbody.atvp-ui .atvp-preview__title { font-size: 3em; font-weight: 700; line-height: 1.06; letter-spacing: -.04em; }\nbody.atvp-ui .atvp-preview__text { margin-top: 1.4em; line-height: 1.45; color: #dddfe5; -webkit-line-clamp: 3; }\nbody.atvp-ui .activity--load.atvp-entering > .activity__loader,\nbody.atvp-ui .activity--load.atvp-previewing > .activity__loader { display: none !important; }\nbody.atvp-ui .atvp-preview__actions { display: flex; margin-top: 1.6em; }\n@media (min-width: 790px) and (min-aspect-ratio: 4/3) {\n    body.atvp-ui .atvp-preview__copy { margin: 0 4.5vw 27vh; }\n    body.atvp-ui .atvp-preview__actions,\n    body.atvp-ui .atvp-preview__text { position: absolute; left: 4.5vw; margin: 0; }\n    body.atvp-ui .atvp-preview__actions { top: 51vh; font-size: 1.2em; }\n    body.atvp-ui .atvp-preview__text { top: 79vh; left: 2vw; width: 70%; -webkit-line-clamp: 2; }\n}\nbody.atvp-ui .atvp-preview__action {\n    width: 9em;\n    height: 2.8em;\n    border-radius: 2em;\n    background: rgba(245,245,247,.14);\n}\nbody.atvp-ui .atvp-preview__action:first-child { background: rgba(245,245,247,.24); }\nbody.atvp-ui .atvp-preview__action + .atvp-preview__action { margin-left: .7em; }\nbody.atvp-ui .atvp-preview__title:empty, body.atvp-ui .atvp-preview__text:empty {\n    background: rgba(245,245,247,.14);\n    border-radius: .25em;\n    height: 1em;\n    width: 70%;\n}\nbody.atvp-ui .atvp-preview__text:empty { width: 86%; }\n@media (max-aspect-ratio: 1/1) {\n    body.atvp-ui .atvp-preview__copy { width: 90%; font-size: 3vw; }\n}\n\nbody.atvp-ui .atvp-nav { display: flex; align-items: center; }\nbody.atvp-ui .head__action.atvp-nav-item {\n    width: auto !important; padding: .45em .75em !important;\n    font-size: .86em; white-space: nowrap;\n}\nbody.atvp-ui.atvp-compact .atvp-home .items-line.items-line--type-default .card:not(.card--wide):not(.card--collection):not(.card--folder) {\n    width: 9vw !important; max-width: 16vh !important;\n}\nbody.atvp-ui.atvp-large .atvp-home .items-line.items-line--type-default .card:not(.card--wide):not(.card--collection):not(.card--folder) {\n    width: 14vw !important; max-width: 23vh !important;\n}\n@media (max-width: 800px) {\n    body.atvp-ui .atvp-nav { display: none; }\n    body.atvp-ui.atvp-compact .atvp-home .items-line.items-line--type-default .card:not(.card--wide):not(.card--collection):not(.card--folder) { width: 19vw !important; }\n    body.atvp-ui.atvp-large .atvp-home .items-line.items-line--type-default .card:not(.card--wide):not(.card--collection):not(.card--folder) { width: 30vw !important; }\n}\n@supports (padding: env(safe-area-inset-top, 0px)) {\n    body.atvp-ui .head__body {\n        padding-left: calc(1.65em + env(safe-area-inset-left, 0px)) !important;\n        padding-right: calc(1.65em + env(safe-area-inset-right, 0px)) !important;\n    }\n    body.atvp-ui .head { top: env(safe-area-inset-top, 0px); }\n    body.atvp-ui .wrap__content { padding-top: calc(2.75em + env(safe-area-inset-top, 0px)) !important; }\n    body.atvp-ui .atvp-main-scroll { padding-bottom: env(safe-area-inset-bottom, 0px); }\n}";

    var WORDS = {
        ru: { movie: 'Фильм', tv: 'Сериал' },
        uk: { movie: 'Фільм', tv: 'Серіал' },
        be: { movie: 'Фільм', tv: 'Серыял' },
        en: { movie: 'Movie', tv: 'Series' }
    };
    var SVG_NS = 'http://www.w3.org/2000/svg';
    var STAR_PATH = 'M12 2.6l2.83 6.08 6.67.78-4.93 4.56 1.31 6.58L12 17.3l-5.88 3.3 1.31-6.58L2.5 9.46l6.67-.78z';

    // WeakSet is missing on some older TV engines. The fallback is cleared
    // on detach and pruned when a shelf releases its cards.
    function nodeSet() {
        if (window.WeakSet) return new window.WeakSet();
        var nodes = [];
        return {
            has: function (node) { return nodes.indexOf(node) !== -1; },
            add: function (node) { if (!this.has(node)) nodes.push(node); },
            'delete': function (node) {
                var i = nodes.indexOf(node);
                if (i !== -1) nodes.splice(i, 1);
            }
        };
    }
    function element(value) {
        return value && (value.nodeType === 1 ? value : value[0] && value[0].nodeType === 1 ? value[0] : null);
    }
    function closest(node, selector) {
        while (node && node.nodeType === 1) {
            var match = node.matches || node.webkitMatchesSelector;
            if (match && match.call(node, selector)) return node;
            node = node.parentNode;
        }
        return null;
    }
    function make(tag, className, text) {
        var node = document.createElement(tag);
        node.className = className;
        if (text) node.textContent = text;
        return node;
    }
    function setText(node, text) { if (node.textContent !== text) node.textContent = text; }
    function clean(text) { return String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); }
    function jquery() {
        var jq = window.jQuery || window.$;
        return typeof jq === 'function' && jq.fn && jq.fn.on ? jq : null;
    }
    function words() {
        var code = 'ru';
        // Read-only lookup of the interface language; this plugin never writes Storage.
        try { code = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('language', 'ru')) || 'ru'); } catch (ignore) { /* default */ }
        return WORDS[code] || WORDS.ru;
    }
    function activeActivity() {
        try {
            var active = window.Lampa && Lampa.Activity && Lampa.Activity.active();
            return active ? { id: active.id, card: active.card, component: active.component, root: element(active.activity && active.activity.render(true)) || document.querySelector('.activity--active') } : null;
        } catch (ignore) { return null; }
    }
    function clearFocus() {
        cancelPaint(state.focusTimer);
        window.clearTimeout(state.imageTimer);
        state.focusTimer = state.imageTimer = 0;
        state.pendingCard = null;
    }
    function paint(callback) {
        return window.requestAnimationFrame ? window.requestAnimationFrame(callback) : window.setTimeout(callback, 16);
    }
    function cancelPaint(id) {
        if (!id) return;
        if (window.requestAnimationFrame && window.cancelAnimationFrame) window.cancelAnimationFrame(id);
        else window.clearTimeout(id);
    }
    function unbindCard(entry) {
        entry.card.removeEventListener('hover:focus', focusEvent);
        entry.card.removeEventListener('hover:hover', focusEvent);
        if (entry.jquery) entry.jquery(entry.card).off('.atvp-card');
        state.boundCardSet.delete(entry.card);
    }
    function pruneCardEvents() {
        state.boundCards = state.boundCards.filter(function (entry) {
            if (state.root && state.root.contains(entry.card)) return true;
            unbindCard(entry);
            return false;
        });
    }
    function clearCardEvents() {
        state.boundCards.forEach(unbindCard);
        state.boundCards = [];
        state.boundCardSet = nodeSet();
        cancelPaint(state.keyTimer);
        cancelPaint(state.rowTimer);
        state.keyTimer = state.rowTimer = 0;
    }
    function bindCardEvents(card) {
        if (!card || state.boundCardSet.has(card)) return false;
        var jq = jquery();
        card.addEventListener('hover:focus', focusEvent);
        card.addEventListener('hover:hover', focusEvent);
        // Some APKs/plugins dispatch jQuery-only, non-bubbling hover events.
        // Bind to each real card; document delegation cannot receive those.
        if (jq) jq(card).on('hover:focus.atvp-card hover:hover.atvp-card', focusEvent);
        state.boundCards.push({ card: card, jquery: jq });
        state.boundCardSet.add(card);
        return true;
    }
    function bindCardsIn(node) {
        var count = 0;
        if (!node || node.nodeType !== 1) return 0;
        if (node.classList.contains('card')) return bindCardEvents(node) ? 1 : 0;
        var cards = node.querySelectorAll ? node.querySelectorAll('.card') : [];
        for (var i = 0; i < cards.length; i++) if (bindCardEvents(cards[i])) count++;
        return count;
    }
    function cancelRefresh() {
        window.clearTimeout(state.refreshTimer);
        window.clearTimeout(state.bootstrapTimer);
        cancelPaint(state.frame);
        state.refreshTimer = state.bootstrapTimer = state.frame = 0;
    }
    function stopNext() {
        window.clearTimeout(state.nextTimer);
        state.nextTimer = 0;
        if (state.nextImage) resetBitmap(state.nextImage);
        state.nextImage = null;
    }
    function prepareNext(card) {
        stopNext();
        if (state.light || !state.heroEnabled || !card.nextElementSibling) return;
        state.nextTimer = window.setTimeout(function () {
            state.nextTimer = 0;
            var next = card.nextElementSibling;
            if (!next || !next.classList.contains('card') || state.light || !state.heroEnabled ||
                !state.homeActive || state.currentCard !== card || document.hidden || !state.root.contains(next)) return;
            var url = artwork(cardData(next));
            if (!url || cachedFrame(url) || url === state.loadedImageURL) return;
            var img = state.nextImage = new window.Image();
            img.decoding = 'async';
            img.fetchPriority = 'low';
            img.onload = img.onerror = stopNext;
            img.src = url;
        }, 650);
    }
    function cancelImage() {
        stopNext();
        window.clearTimeout(state.coverTimer);
        state.coverTimer = 0;
        state.imageRequestID++;
        if (state.requestedImage) {
            state.requestedImage.onload = state.requestedImage.onerror = null;
            resetBitmap(state.requestedImage);
        }
        state.requestedImage = null;
        // The pending URL never reached the screen; keep the bookkeeping equal
        // to what is actually displayed so a later focus requests it again.
        state.imageURL = state.loadedImageURL;
        state.imageSettled = false;
    }
    function resetBitmap(image) {
        image.onload = image.onerror = null;
        // Drop the previous resource on old WebViews without an empty URL request.
        if (state.light && image.hasAttribute && image.hasAttribute('src')) {
            image.setAttribute('src', 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
        }
        image.removeAttribute('src');
    }
    function releaseFrame(image) {
        image.classList.remove('atvp-image-visible');
        resetBitmap(image);
    }
    function clearFrames() {
        state.frames.forEach(function (entry) { releaseFrame(entry.image); });
        state.frames.length = 0;
        if (state.refs) {
            state.refs.images.forEach(releaseFrame);
            hideCover(state.refs.cover);
        }
        state.imageURL = state.loadedImageURL = '';
        state.imageSettled = false;
    }
    function cachedFrame(url) {
        for (var i = 0; i < state.frames.length; i++) {
            if (state.frames[i].url === url) return state.frames[i].image;
        }
        return null;
    }
    // The two on-screen buffers count towards the four-frame memory limit.
    function rememberFrame(url, image) {
        if (state.light) return;
        for (var i = state.frames.length - 1; i >= 0; i--) {
            if (state.frames[i].image === image) state.frames.splice(i, 1);
        }
        state.frames.unshift({ url: url, image: image });
        if (state.frames.length > 4) releaseFrame(state.frames.pop().image);
    }
    function buffer(slot, cached) {
        var old = state.refs.images[slot];
        if (old === cached || (!cached && (state.light || !old.hasAttribute('src')))) return old;
        var image = cached || make('img', 'atvp-hero__art');
        image.alt = '';
        image.draggable = false;
        image.decoding = 'async';
        image.style.visibility = 'hidden';
        old.parentNode.replaceChild(image, old);
        state.refs.images[slot] = image;
        return image;
    }
    function showSlot(slot) {
        window.clearTimeout(state.coverTimer);
        state.coverTimer = 0;
        hideCover(state.refs.cover);
        var image = state.refs.images[slot];
        // Keep the whole source inside the banner. CSS recomputes the fit
        // on window changes without a forced layout or a resize observer.
        if (image.naturalHeight && image.naturalWidth) {
            var ratio = image.naturalWidth / image.naturalHeight;
            if (state.refs.ratio !== ratio) {
                image.parentNode.style.setProperty('--atvp-frame-ratio', String(ratio));
                state.refs.ratio = ratio;
            }
        }
        var previous = state.refs.images[1 - slot];
        previous.classList.remove('atvp-image-visible');
        if (state.light && previous !== state.requestedImage && previous.hasAttribute('src')) releaseFrame(previous);
        image.style.visibility = 'visible';
        image.classList.add('atvp-image-visible');
    }
    function hideSlots() {
        state.refs.images.forEach(function (image) {
            image.classList.remove('atvp-image-visible');
            image.style.visibility = 'hidden';
        });
    }
    function disconnectCard() {
        if (state.cardObserver) state.cardObserver.disconnect();
        state.observedCard = null;
    }
    function focusedCardChange() {
        if (!state.destroyed && state.homeActive && !document.hidden && state.observedCard) queueFocus(state.observedCard, true);
    }
    function observeCard(card) {
        if (state.observedCard === card) return;
        disconnectCard();
        if (!card) return;
        state.observedCard = card;
        // Only the selected card can change the hero. Do not inspect every
        // lazy poster/rating mutation in the catalogue while scrolling.
        if (window.MutationObserver) {
            if (!state.cardObserver) state.cardObserver = new MutationObserver(focusedCardChange);
            state.cardObserver.observe(card, { childList: true, subtree: true, characterData: true });
        }
    }
    function disconnectHome() {
        window.clearTimeout(state.alignTimer);
        state.alignTimer = 0;
        cancelPaint(state.rowTimer);
        state.rowTimer = 0;
        window.clearTimeout(state.homeBootstrapTimer);
        state.homeBootstrapTimer = 0;
        if (state.homeObserver) state.homeObserver.disconnect();
        state.homeObserverRoot = null;
        state.homeObserverMode = '';
        state.rowBodies = nodeSet();
        state.rowCount = 0;
    }
    function detachHome() {
        clearFocus();
        clearCardEvents();
        cancelImage();
        disconnectCard();
        disconnectHome();
        state.cardObserver = state.homeObserver = null;
        if (state.root) {
            state.root.classList.remove('atvp-home');
            state.root.classList.remove('atvp-no-hero');
        }
        if (state.scroll) state.scroll.classList.remove('atvp-main-scroll');
        clearFrames();
        if (state.hero && state.hero.parentNode) state.hero.parentNode.removeChild(state.hero);
        state.root = state.scroll = state.hero = state.refs = state.currentCard = null;
        state.homeActive = false;
        state.resumeURL = state.imageURL = state.loadedImageURL = state.heroSignature = '';
        state.failedImageURL = '';
        state.imageRetryAfter = 0;
    }
    function suspendHome() {
        if (!state.homeActive) return;
        // Lampa caches its previous slide. Preserve its decorative geometry so
        // returning cannot flash the unthemed full-size catalogue for a frame.
        state.homeActive = false;
        clearFocus();
        clearCardEvents();
        cancelImage();
        if (state.light) {
            state.resumeURL = state.loadedImageURL;
            clearFrames();
        }
        disconnectCard();
        disconnectHome();
        // The next activation must re-evaluate the selected card from scratch.
        state.currentCard = null;
    }
    function createHero(root, scroll) {
        var hero = make('section', 'atvp-hero');
        hero.setAttribute('aria-hidden', 'true');
        hero.setAttribute('data-atvp-hero', 'true');
        var stage = make('div', 'atvp-hero__stage');
        hero.appendChild(stage);
        var images = [make('img', 'atvp-hero__art'), make('img', 'atvp-hero__art')];
        images.forEach(function (image) {
            image.alt = '';
            image.draggable = false;
            image.decoding = 'async';
            image.style.visibility = 'hidden';
            stage.appendChild(image);
        });
        var cover = make('img', 'atvp-hero__cover');
        cover.alt = '';
        cover.decoding = 'async';
        cover.hidden = true;
        hero.appendChild(cover);
        hero.appendChild(make('div', 'atvp-hero__shade'));
        var content = make('div', 'atvp-hero__content');
        var eyebrow = make('div', 'atvp-hero__eyebrow');
        var title = make('div', 'atvp-hero__title');
        var meta = make('div', 'atvp-hero__meta');
        var rating = make('span', 'atvp-hero__rating');
        var star = document.createElementNS(SVG_NS, 'svg');
        star.setAttribute('viewBox', '0 0 24 24');
        star.setAttribute('aria-hidden', 'true');
        var path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', STAR_PATH);
        path.setAttribute('fill', 'currentColor');
        star.appendChild(path);
        var ratingValue = make('span', 'atvp-hero__rating-value');
        rating.appendChild(star);
        rating.appendChild(ratingValue);
        var facts = make('span', 'atvp-hero__facts');
        meta.appendChild(rating);
        meta.appendChild(facts);
        var overview = make('div', 'atvp-hero__overview');
        [eyebrow, title, meta, overview].forEach(function (node) { content.appendChild(node); });
        hero.appendChild(content);
        root.appendChild(hero);
        root.classList.add('atvp-home');
        scroll.classList.add('atvp-main-scroll');
        state.scroll = scroll;
        state.hero = hero;
        state.refs = {
            images: images, cover: cover, eyebrow: eyebrow, title: title, meta: meta,
            rating: rating, ratingValue: ratingValue, facts: facts, overview: overview
        };
        // A new DOM must be populated even when the previously selected title
        // has the same metadata signature after returning from a detail page.
        state.heroSignature = '';
        state.imageSlot = 0;
    }
    function cardData(card) {
        if (card.card_data) return card.card_data;
        var jq = jquery();
        return jq ? jq(card).data('card') || {} : {};
    }
    function heroSize() {
        return state.light ? 'w780' : 'w1280';
    }
    function artwork(data) {
        var url = '';
        var size = heroSize();
        try {
            if (!data.backdrop_path || data.backdrop_path === data.poster_path) return '';
            if (window.Lampa && Lampa.Api && Lampa.Api.img) url = Lampa.Api.img(data.backdrop_path, size);
            else if (/^https?:\/\//i.test(data.backdrop_path)) url = data.backdrop_path;
        } catch (ignore) { url = ''; }
        return url ? String(url).replace(/\/t\/p\/(?:original|w\d+)\/+/, '/t/p/' + size + '/') : '';
    }
    // Reuse only the selected card's decoded artwork, never stretch a poster.
    function hideCover(cover) {
        cover.hidden = true;
        releaseFrame(cover);
    }
    function showCover(card) {
        if (!state.refs || !state.homeActive || document.hidden || card !== state.currentCard) return;
        var poster = card.querySelector('.card__img');
        var cover = state.refs.cover;
        if (!poster || !poster.naturalWidth || !poster.complete) return;
        var src = poster.currentSrc || poster.src;
        if (!src || src.indexOf('img_broken') >= 0 || (src === cover.getAttribute('src') && !cover.hidden)) return;
        hideCover(cover);
        cover.onload = function () {
            if (state.refs && state.refs.cover === cover && state.currentCard === card && cover.getAttribute('src') === src) {
                cover.onload = cover.onerror = null;
                cover.classList.add('atvp-image-visible');
            }
        };
        cover.onerror = function () { hideCover(cover); };
        cover.hidden = false;
        cover.src = src;
    }
    function posterReady(event) {
        if (state.imageSettled && !state.imageURL && state.currentCard && event.target === state.currentCard.querySelector('.card__img')) showCover(state.currentCard);
    }
    function resizeHero() {
        if (state.homeActive && state.currentCard) queueFocus(state.currentCard, true);
    }
    function updateImage(card) {
        state.imageTimer = 0;
        if (state.destroyed || !state.homeActive || !state.hero || card !== state.currentCard || !state.root.contains(card) || document.hidden) return;
        var url = artwork(cardData(card));
        if (url && url === state.loadedImageURL) {
            cancelImage();
            state.imageURL = url;
            state.imageSettled = true;
            showSlot(state.imageSlot);
            return;
        }
        if (state.requestedImage && url === state.imageURL) return;
        if (!url) {
            cancelImage();
            if (state.light) clearFrames();
            state.imageURL = '';
            state.imageSettled = true;
            hideSlots();
            showCover(card);
            return;
        }
        // A failed request can be retried on a later focus/load/activity event,
        // but never starts an autonomous retry or polling loop.
        if (url === state.failedImageURL && Date.now() < state.imageRetryAfter) { state.imageSettled = true; showCover(card); return; }
        cancelImage();
        state.imageURL = url;
        var nextSlot = 1 - state.imageSlot;
        var cached = cachedFrame(url);
        var image = buffer(nextSlot, cached);
        if (cached) {
            state.imageSlot = nextSlot;
            state.loadedImageURL = url;
            state.imageSettled = true;
            rememberFrame(url, image);
            showSlot(nextSlot);
            prepareNext(card);
            return;
        }
        var requestID = state.imageRequestID;
        state.requestedImage = image;
        image.classList.remove('atvp-image-visible');
        var smaller = url.replace('/t/p/w1280/', '/t/p/w780/');
        state.coverTimer = window.setTimeout(function () { state.coverTimer = 0; showCover(card); }, state.loadedImageURL ? 450 : 250);
        image.onload = function () {
            if (state.destroyed || !state.homeActive || document.hidden || !state.refs || state.imageRequestID !== requestID || state.imageURL !== url || card !== state.currentCard) return;
            if (!image.naturalHeight || image.naturalWidth <= image.naturalHeight) {
                smaller = url;
                image.onerror();
                return;
            }
            image.onload = image.onerror = null;
            state.requestedImage = null;
            state.imageSlot = nextSlot;
            state.loadedImageURL = url;
            rememberFrame(url, image);
            state.failedImageURL = '';
            state.imageRetryAfter = 0;
            state.imageSettled = true;
            showSlot(nextSlot);
            prepareNext(card);
        };
        image.onerror = function () {
            if (state.destroyed || state.imageRequestID !== requestID) return;
            if (smaller !== url && state.homeActive && !document.hidden && state.currentCard === card) {
                var retry = smaller;
                smaller = url;
                state.stats.imageRequests++;
                image.src = retry;
                return;
            }
            window.clearTimeout(state.coverTimer);
            state.coverTimer = 0;
            hideSlots();
            showCover(card);
            image.classList.remove('atvp-image-visible');
            image.onload = image.onerror = null;
            resetBitmap(image);
            state.requestedImage = null;
            state.imageURL = '';
            state.imageSettled = true;
            state.failedImageURL = url;
            state.imageRetryAfter = Date.now() + 2500;
        };
        state.stats.imageRequests++;
        image.src = url;
    }
    function isSeries(data, card) {
        if (data.media_type === 'tv' || data.method === 'tv' || data.type === 'tv') return true;
        if (data.media_type === 'movie' || data.method === 'movie') return false;
        if (card.classList.contains('card--tv')) return true;
        return !!(data.original_name || data.first_air_date || data.number_of_seasons);
    }
    function genreNames(data, series) {
        var names = [];
        try {
            if (Object.prototype.toString.call(data.genres) === '[object Array]') {
                data.genres.forEach(function (genre) {
                    var name = typeof genre === 'object' && genre ? genre.name || genre.title : genre;
                    if (name && typeof name === 'string') names.push(name);
                });
            } else if (Object.prototype.toString.call(data.genre_ids) === '[object Array]' && data.genre_ids.length) {
                var tmdb = window.Lampa && Lampa.Api && Lampa.Api.sources && Lampa.Api.sources.tmdb;
                if (tmdb && typeof tmdb.getGenresNameFromIds === 'function') names = tmdb.getGenresNameFromIds(series ? 'tv' : 'movie', data.genre_ids) || [];
            }
        } catch (ignore) { names = []; }
        if (Object.prototype.toString.call(names) !== '[object Array]') return [];
        return names.map(clean).filter(Boolean).slice(0, 2);
    }
    function shelfTitle(card) {
        var line = closest(card, '.items-line');
        var title = line && line.querySelector('.items-line__title');
        return title ? clean(title.textContent).slice(0, 60) : '';
    }
    function updateHero(card) {
        state.focusTimer = 0;
        state.pendingCard = null;
        if (state.destroyed || !state.homeActive || document.hidden || !state.hero || !card || !state.root.contains(card)) return;
        var data = cardData(card);
        var titleNode = card.querySelector('.card__title') || card.querySelector('.card__promo-title');
        var title = clean(data.title || data.name || (titleNode && titleNode.textContent) || '');
        if (state.currentCard !== card || state.coverID !== data.id) {
            state.coverID = data.id;
            hideCover(state.refs.cover);
            state.imageSettled = false;
        }
        state.currentCard = card;
        observeCard(card);
        var desiredArtwork = artwork(data);
        if (!desiredArtwork) {
            hideSlots();
        } else if (desiredArtwork !== state.loadedImageURL && state.light) {
            state.refs.images[state.imageSlot].classList.remove('atvp-image-visible');
        } else if (desiredArtwork === state.loadedImageURL) showSlot(state.imageSlot);
        var series = isSeries(data, card);
        var date = String(data.release_date || data.first_air_date || data.year || '');
        var facts = [];
        if (/^\d{4}/.test(date)) facts.push(date.slice(0, 4));
        facts.push(series ? words().tv : words().movie);
        var genres = genreNames(data, series);
        if (genres.length) facts.push(genres.join(', '));
        var factsText = facts.join('  ·  ');
        var rating = Number(String(data.vote_average || 0).replace(',', '.'));
        var ratingText = rating > 0 && rating <= 10 && isFinite(rating) ? rating.toFixed(1) : '';
        var overview = clean(data.overview || data.description || '');
        if (overview.length > 300) overview = overview.slice(0, 300).replace(/\s+\S*$/, '') + '…';
        var shelf = shelfTitle(card);
        var signature = [shelf, title, ratingText, factsText, overview].join('\u0000');
        if (signature !== state.heroSignature) {
            setText(state.refs.eyebrow, shelf);
            setText(state.refs.title, title);
            setText(state.refs.ratingValue, ratingText);
            setText(state.refs.facts, factsText);
            setText(state.refs.overview, overview);
            state.refs.eyebrow.hidden = !shelf;
            state.refs.rating.hidden = !ratingText;
            state.refs.overview.hidden = !overview;
            state.heroSignature = signature;
            state.stats.heroUpdates++;
        }
        window.clearTimeout(state.imageTimer);
        var restoring = state.light && desiredArtwork === state.resumeURL;
        state.resumeURL = '';
        if (!state.loadedImageURL || restoring || !desiredArtwork || desiredArtwork === state.loadedImageURL || cachedFrame(desiredArtwork)) {
            updateImage(card);
            return;
        }
        // Metadata reacts promptly; image requests wait for deliberate dwell.
        state.imageTimer = window.setTimeout(function () { updateImage(card); }, state.light ? 400 : 240);
    }
    function queueFocus(card, dirty) {
        if (state.destroyed || !state.homeActive || document.hidden || !card || !state.root || !state.root.contains(card)) return;
        // Native focus can move without a keydown on TV remotes.
        if (state.alignTimer && state.currentCard && state.currentCard !== card) {
            window.clearTimeout(state.alignTimer);
            state.alignTimer = 0;
        }
        if (card === state.pendingCard) return;
        if (card === state.currentCard && !state.pendingCard && !dirty && (state.imageSettled || state.imageTimer)) return;
        clearFocus();
        if (card !== state.currentCard) cancelImage();
        observeCard(card);
        state.pendingCard = card;
        state.focusTimer = paint(function () { updateHero(state.pendingCard); });
    }
    function focusEvent(event) { queueFocus(closest(event.target, '.card')); }
    function remoteKey(event) {
        var code = event.keyCode || event.which;
        if (!state.homeActive || !state.root || !state.hero || document.hidden || state.keyTimer ||
            !((code >= 19 && code <= 22) || (code >= 37 && code <= 40) || /^Arrow(?:Left|Right|Up|Down)$/.test(event.key || ''))) return;
        // A directional key gives native scrolling precedence over Back repair.
        if (state.alignTimer) {
            window.clearTimeout(state.alignTimer);
            state.alignTimer = 0;
        }
        // Compatibility fallback for custom controllers that only toggle the
        // focus class. One post-navigation read per key burst, never polling.
        state.keyTimer = paint(function () {
            state.keyTimer = 0;
            if (state.destroyed || document.hidden || !state.root) return;
            var card = state.root.querySelector('.card.focus');
            if (card) { bindCardEvents(card); queueFocus(card); }
        });
    }
    function isRowBody(node) {
        return node && node.nodeType === 1 && node.classList.contains('scroll__body') && !!closest(node, '.items-line');
    }
    // Rows append cards lazily while the user scrolls right. Watch only the
    // direct card containers of rows (childList, no subtree), never the
    // catalogue: a late card is bound in the same frame it is inserted.
    function observeRows() {
        if (!state.homeObserver || state.homeObserverMode !== 'structural' || !state.root) return;
        var bodies = state.root.querySelectorAll('.items-line .scroll__body');
        for (var i = 0; i < bodies.length; i++) {
            if (state.rowBodies.has(bodies[i])) continue;
            state.homeObserver.observe(bodies[i], { childList: true });
            state.rowBodies.add(bodies[i]);
            state.rowCount++;
        }
    }
    function syncRows() {
        state.rowTimer = 0;
        if (state.destroyed || !state.homeActive || document.hidden || !state.root) return;
        state.stats.rowSyncs++;
        observeRows();
        state.stats.lateCards += bindCardsIn(state.root);
        var focused = state.root.querySelector('.card.focus');
        if (focused && focused !== state.currentCard && focused !== state.pendingCard) queueFocus(focused);
    }
    function scheduleRowSync() {
        if (state.destroyed || !state.homeActive || document.hidden || state.rowTimer) return;
        state.rowTimer = paint(syncRows);
    }
    function meaningfulInsert(node) {
        if (!node || node.nodeType !== 1 || node.hasAttribute('data-atvp-hero')) return false;
        var match = node.matches || node.webkitMatchesSelector;
        return (match && match.call(node, '.card,.scroll,.activity__body,.items-line')) || !!node.querySelector('.card,.scroll');
    }
    function homeMutations(records) {
        if (state.destroyed || document.hidden) return;
        var structural = false;
        var late = false, removed = false;
        for (var i = 0; i < records.length; i++) {
            var record = records[i];
            if (closest(record.target, '[data-atvp-hero]')) continue;
            if (state.homeObserverMode === 'structural' && isRowBody(record.target)) {
                if (record.removedNodes.length) removed = true;
                for (var a = 0; a < record.addedNodes.length; a++) {
                    var added = record.addedNodes[a];
                    if (added.nodeType !== 1) continue;
                    var count = bindCardsIn(added);
                    if (count) { state.stats.lateCards += count; late = true; }
                }
                continue;
            }
            for (var j = 0; j < record.addedNodes.length && !structural; j++) {
                if (meaningfulInsert(record.addedNodes[j])) structural = true;
            }
            for (var k = 0; k < record.removedNodes.length && !structural; k++) {
                if (meaningfulInsert(record.removedNodes[k])) structural = true;
            }
        }
        if (removed && state.root) {
            pruneCardEvents();
            if ((state.currentCard && !state.root.contains(state.currentCard)) ||
                (state.pendingCard && !state.root.contains(state.pendingCard))) structural = true;
        }
        if (structural) scheduleRefresh();
        else if (late && state.root) {
            // DPAD may already rest on a card that arrived in this batch.
            var focused = state.root.querySelector('.card.focus');
            if (focused && focused !== state.currentCard) queueFocus(focused);
        }
    }
    function observeHome(root, bootstrap) {
        if (!window.MutationObserver || document.hidden) return;
        var mode = bootstrap ? 'bootstrap' : 'structural';
        if (state.homeObserverRoot === root && state.homeObserverMode === mode) return;
        if (state.homeObserver) state.homeObserver.disconnect();
        window.clearTimeout(state.homeBootstrapTimer);
        state.homeBootstrapTimer = 0;
        state.rowBodies = nodeSet();
        state.rowCount = 0;
        state.homeObserverRoot = root;
        state.homeObserverMode = mode;
        if (!state.homeObserver) state.homeObserver = new MutationObserver(homeMutations);
        if (bootstrap) {
            // Bounded fallback for Lampa versions that append the first cards
            // without an activity-ready signal. Afterwards observe only the
            // structural roots and row containers, never the whole subtree.
            state.homeObserver.observe(root, { childList: true, subtree: true });
            state.homeBootstrapTimer = window.setTimeout(function () {
                state.homeBootstrapTimer = 0;
                if (!state.destroyed && state.root === root) observeHome(root, false);
            }, 20000);
        } else {
            state.homeObserver.observe(root, { childList: true });
            var body = root.querySelector('.activity__body');
            if (body) state.homeObserver.observe(body, { childList: true });
            if (state.scroll) {
                // Lampa 3.5.8 wraps the main Scroll in a component div.
                if (state.scroll.parentNode) state.homeObserver.observe(state.scroll.parentNode, { childList: true });
                state.homeObserver.observe(state.scroll, { childList: true });
                var content = state.scroll.querySelector('.scroll__content');
                if (content) state.homeObserver.observe(content, { childList: true });
                var rows = content && content.querySelector('.scroll__body');
                if (rows) state.homeObserver.observe(rows, { childList: true });
            }
            observeRows();
        }
    }
    function observeActivities(root) {
        if (!window.MutationObserver || document.hidden) return;
        var mount = document.querySelector('.activitys') || (root && root.parentNode) || document.body;
        if (state.mount !== mount) {
            if (state.mountObserver) state.mountObserver.disconnect();
            state.mount = mount;
            state.mountObserver = new MutationObserver(navigationChange);
            // Direct activity additions/removals, not every descendant class.
            state.mountObserver.observe(mount, { childList: true });
        }
        if (state.activityObserver) state.activityObserver.disconnect();
        else state.activityObserver = new MutationObserver(function (records) {
            // Hand off the existing image in the same microtask as the native body.
            if (state.preview && state.fullRoot && !state.fullRoot.classList.contains('activity--load')) {
                cancelRefresh();
                refresh();
                return;
            }
            if (records.some(function (record) {
                // Presentation classes are our own writes, not navigation.
                var before = String(record.oldValue || '').replace(/\batvp-(?:home|no-hero|full|previewing|waiting|entering|leaving)\b/g, '').replace(/\s+/g, ' ').trim();
                var after = String(record.target.className || '').replace(/\batvp-(?:home|no-hero|full|previewing|waiting|entering|leaving)\b/g, '').replace(/\s+/g, ' ').trim();
                return before !== after;
            })) navigationChange();
        });
        var activities = mount.querySelectorAll('.activity');
        for (var i = 0; i < activities.length; i++) state.activityObserver.observe(activities[i], { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    }
    var options = [
        ['hero_enabled',true], ['perf_mode','auto',['auto','standard','light']],
        ['theme_enabled',true], ['palette','graphite',['graphite','oled']],
        ['poster_size','standard',['compact','standard','large']], ['head_clock',true], ['top_nav',false]
    ];
    var prefs = {theme_enabled:true,head_clock:true};
    function updateNav(on) {
        var jq = jquery(), host = document.querySelector('.head__actions');
        if (!on && state.nav) {
            if (jq) jq(state.nav).remove();
            else if (state.nav.parentNode) state.nav.parentNode.removeChild(state.nav);
            state.nav = null;
        }
        if (!on || !host || !jq || state.nav) return;
        var nav = make('div','atvp-nav');
        ['main','movie','tv'].forEach(function (action) {
            var selector = '.menu__item[data-action="' + action + '"]';
            var source = document.querySelector(selector);
            if (!source) return;
            var button = make('div','head__action selector atvp-nav-item');
            button.textContent = (source.querySelector('.menu__text') || source).textContent.trim();
            jq(button).on('hover:enter',function () { jq(selector).first().trigger('hover:enter'); });
            nav.appendChild(button);
        });
        if (nav.firstChild) {
            host.insertBefore(nav,host.firstChild);
            state.nav = nav;
        }
    }
    function appearance(on) {
        var body = document.body;
        body.classList.toggle('atvp-ui',on);
        body.classList.toggle('atvp-light',on && !!state.light);
        body.classList.toggle('atvp-clock-off',on && !prefs.head_clock);
        body.classList.toggle('atvp-compact',on && prefs.poster_size === 'compact');
        body.classList.toggle('atvp-large',on && prefs.poster_size === 'large');
        var style = document.getElementById(STYLE_ID);
        var oled = prefs.palette === 'oled';
        if (style && state.oled !== oled) {
            style.textContent = oled ? css.replace(/#07080b/g,'#000000').replace(/rgba\(7,8,11,/g,'rgba(0,0,0,') : css;
            state.oled = oled;
        }
        if (style) style.disabled = !on;
        updateNav(on && prefs.top_nav);
    }
    function preference(opt,value) {
        if (value === null || value === undefined || value === '') return opt[1];
        if (opt[2]) return opt[2].indexOf(value) < 0 ? opt[1] : value;
        return opt[1] ? enabled(value) : value === true || value === 1 || value === '1' || value === 'true';
    }
    function applyOption(key,value) {
        if (key === 'hero_enabled') return changeHero(value);
        if (key === 'perf_mode') { changePerf(value); appearance(prefs.theme_enabled); return; }
        prefs[key] = key === 'palette' || key === 'poster_size' ? value : enabled(value);
        if (key === 'theme_enabled') {
            if (!prefs.theme_enabled) pauseTheme();
            else { appearance(true); refresh(); }
        } else appearance(prefs.theme_enabled);
    }
    function enabled(value) {
        return value !== false && value !== 'false' && value !== '0' && value !== 0;
    }
    function changeHero(value) {
        if (state.destroyed) return;
        var on = enabled(value);
        if (on === state.heroEnabled) return;
        state.heroEnabled = on;
        cancelRefresh();
        detachHome();
        refresh();
    }
    function automaticLight() {
        var nav = window.navigator || {};
        var ua = nav.userAgent || '';
        var platform = window.Lampa && Lampa.Platform;
        var chrome = /(?:Chrome|Chromium)\/(\d+)/i.exec(ua);
        var lowMemory = nav.deviceMemory > 0 && nav.deviceMemory <= 2;
        var fewCores = nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 2;
        if (lowMemory || /web[0o]s|tizen|netcast|orsay/i.test(ua) || (chrome && Number(chrome[1]) < 94)) return true;
        try {
            if (platform && platform.is) {
                if (platform.is('webos') || platform.is('tizen') || platform.is('netcast') || platform.is('orsay')) return true;
                if (platform.is('apple_tv') || platform.is('apple')) return false;
            }
        } catch (ignore) {}
        return !!((fewCores && /android|smart.tv/i.test(ua)) || (/android.*version\/4.*safari/i.test(ua) && !chrome));
    }
    function changePerf(value) {
        if (state.destroyed) return;
        var mode = value === 'light' || value === 'standard' ? value : 'auto';
        var light = mode === 'light' || (mode === 'auto' && automaticLight());
        var changed = state.perfMode !== null && light !== state.light;
        state.perfMode = mode;
        state.light = light;
        if (light) document.body.classList.add('atvp-light');
        else document.body.classList.remove('atvp-light');
        if (!changed) return;
        stopWarmup();
        clearFocus();
        cancelImage();
        clearFrames();
        state.failedImageURL = '';
        if (state.homeActive && state.currentCard) queueFocus(state.currentCard, true);
    }
    function registerSettings() {
        var app = window.Lampa;
        if (state.perfMode === null) changePerf('auto');
        if (!app) return;
        if (app.Storage && app.Storage.get && state.storage !== app.Storage) {
            try {
                state.heroEnabled = enabled(app.Storage.get(HERO_KEY, true));
                changePerf(app.Storage.get(PERF_KEY, 'auto'));
                options.slice(2).forEach(function (opt) {
                    var value = app.Storage.get('atvp_' + opt[0],opt[1] === false ? 'false' : opt[1]);
                    prefs[opt[0]] = preference(opt,value);
                });
                state.storage = app.Storage;
                appearance(prefs.theme_enabled);
            } catch (ignore) { /* retry when Lampa is ready */ }
        }
        var api = app.SettingsApi;
        if (!api || !api.addParam || state.settings) return;
        // Older versions lack removeParam. Keep a single dispatcher per API,
        // with no references to a previous instance after destroy().
        var bridge = window.__atvp_settings;
        if (!bridge || bridge.api !== api) {
            bridge = { api: api, fields: [], component: 'interface' };
            var lang = app.Lang;
            var labels = {
                horizon: ['Горизонт','Horizon','Горизонт'],
                hero_enabled: ['Верхний баннер (Hero)','Top banner (Hero)','Верхній банер (Hero)'],
                summary: ['Информация о выбранном фильме на главной','Selected title on the home screen','Інформація про вибраний фільм на головній'],
                perf_mode: ['Режим производительности','Performance mode','Режим продуктивності'],
                device: ['Авто подбирает качество фона для устройства','Auto adjusts artwork quality for your device','Авто добирає якість фону для пристрою'],
                theme_enabled: ['Включить тему','Enable theme','Увімкнути тему'],
                palette: ['Палитра','Palette','Палітра'],
                poster_size: ['Размер постеров','Poster size','Розмір постерів'],
                head_clock: ['Часы в шапке','Header clock','Годинник у шапці'],
                top_nav: ['Верхняя навигация','Top navigation','Верхня навігація'],
                graphite: ['Графит','Graphite','Графіт'], oled: ['Чёрный OLED','OLED black','Чорний OLED'],
                auto: ['Авто','Auto','Авто'], light: ['Лёгкий','Light','Легкий'],
                standard: ['Стандарт','Standard','Стандарт'], compact: ['Компактный','Compact','Компактний'],
                large: ['Крупный','Large','Великий']
            };
            var dict = {};
            Object.keys(labels).forEach(function (key) {
                var a = labels[key];
                dict['atvp_' + key] = { ru: a[0], en: a[1], uk: a[2] };
            });
            try { if (lang && lang.add) lang.add(dict); } catch (ignore) {}
            var tr = function (key) {
                var id = 'atvp_' + key;
                try {
                    var text = lang && lang.translate && lang.translate(id);
                    if (text && text !== id) return text;
                } catch (ignore) {}
                return labels[key][0];
            };
            if (api.addComponent) {
                try {
                    api.addComponent({component:'atvp_horizon',name:tr('horizon'),icon:'<svg viewBox="0 0 32 32"><path fill="none" stroke="currentColor" stroke-width="3" d="M3 21h26M7 17a9 9 0 0 1 18 0"/></svg>'});
                    bridge.component = 'atvp_horizon';
                } catch (ignore) {}
            }
            options.forEach(function (opt) {
                var key = opt[0], param = {name:'atvp_' + key, type:opt[2] ? 'select' : 'trigger', 'default':opt[1]};
                if (opt[2]) {
                    param.values = {};
                    opt[2].forEach(function (v) { param.values[v] = tr(v); });
                }
                var item = {component:bridge.component,param:param,field:{name:tr(key)},onChange:function (v) {
                    if (bridge.apply) bridge.apply(key,v);
                }};
                if (key === 'hero_enabled') item.field.description = tr('summary');
                if (key === 'perf_mode') item.field.description = tr('device');
                try { api.addParam(item); bridge.fields.push(item); } catch (ignore) {}
            });
            window.__atvp_settings = bridge;
        }
        bridge.apply = applyOption;
        state.settings = bridge;
    }
    function releaseSettings() {
        var bridge = state.settings;
        if (!bridge || bridge.apply !== applyOption) return;
        bridge.apply = null;
        state.settings = state.storage = null;
        try {
            if (bridge.component === 'atvp_horizon' && bridge.api.removeComponent) bridge.api.removeComponent(bridge.component);
            else {
                var fields = bridge.api.getParam && bridge.api.getParam(bridge.component);
                if (Object.prototype.toString.call(fields) !== '[object Array]' || (Object.isFrozen && Object.isFrozen(fields))) return;
                bridge.fields.forEach(function (field) {
                    var i = fields.indexOf(field);
                    if (i >= 0) fields.splice(i,1);
                });
            }
            window.__atvp_settings = null;
        } catch (ignore) {}
    }
    function bindHeroInput(on) {
        if (!!state.inputBound === on) return;
        state.inputBound = on;
        var listen = on ? 'addEventListener' : 'removeEventListener';
        document[listen]('hover:focus', focusEvent, true);
        document[listen]('hover:hover', focusEvent, true);
        document[listen]('focusin', focusEvent, true);
        document[listen]('keydown', remoteKey, true);
        document[listen]('load', posterReady, true);
        window[listen]('resize', resizeHero);
    }
    function hookLampa() {
        registerSettings();
        if (!prefs.theme_enabled) return;
        if (prefs.top_nav && !state.nav) updateNav(true);
        bindHeroInput(state.heroEnabled);
        var jq = jquery();
        if (!state.heroEnabled && state.jqueryBound) {
            state.jquery(document).off('hover:focus.atvp hover:hover.atvp', '.card', focusEvent);
            state.jqueryBound = false;
            state.jquery = null;
        }
        if (state.heroEnabled && jq && !state.jqueryBound) {
            jq(document).on('hover:focus.atvp hover:hover.atvp', '.card', focusEvent);
            state.jqueryBound = true;
            state.jquery = jq;
        }
        if (!window.Lampa || !Lampa.Listener || !Lampa.Listener.follow) return;
        // Lampa versions differ in unsubscribe support. Register one dispatcher
        // per page, then release its callback on destroy (no retained DOM/state).
        var bridge = window.__apple_tv_plus_activity_bridge;
        if (bridge && bridge.version !== 2 && bridge.version !== 3 && Lampa.Listener.remove) {
            Lampa.Listener.remove('activity', bridge.dispatch);
            Lampa.Listener.remove('app', bridge.dispatch);
            bridge = null;
        }
        if (!bridge) {
            bridge = { callback: null, lineCallback: null };
            window.__apple_tv_plus_activity_bridge = bridge;
            bridge.dispatch = function (event) { if (bridge.callback) bridge.callback(event); };
            Lampa.Listener.follow('activity', bridge.dispatch);
            Lampa.Listener.follow('app', bridge.dispatch);
        }
        if (!bridge.lineDispatch) {
            // Native rows announce lazily appended cards on the 'line' channel.
            bridge.lineDispatch = function (event) { if (bridge.lineCallback) bridge.lineCallback(event); };
            Lampa.Listener.follow('line', bridge.lineDispatch);
        }
        if (!bridge.fullDispatch) {
            bridge.fullDispatch = function (event) { if (bridge.fullCallback) bridge.fullCallback(event); };
            Lampa.Listener.follow('full', bridge.fullDispatch);
        }
        bridge.fullCallback = warmDetail;
        bridge.version = 3;
        bridge.callback = activityEvent;
        bridge.lineCallback = state.heroEnabled ? lineEvent : null;
    }
    function navigationChange() {
        if (state.destroyed || document.hidden) return;
        var active = activeActivity();
        if (state.fullRoot || (active && active.component === 'full')) {
            cancelRefresh();
            refresh();
        } else scheduleRefresh();
    }
    function activityEvent(event) {
        if (state.destroyed || document.hidden) return;
        // These signals run after Lampa has made the destination slide active.
        // Apply before the browser paints, not after a 160ms debounce.
        if (event && (event.type === 'start' || event.type === 'archive')) {
            cancelRefresh();
            refresh();
        } else navigationChange();
    }
    function lineEvent(event) {
        if (state.destroyed || document.hidden || !state.homeActive || !state.root || !event) return;
        if (event.type !== 'append' && event.type !== 'visible' && event.type !== 'create') return;
        var body = element(event.body) || element(event.scroll && event.scroll.render && event.scroll.render(true));
        if (body && !state.root.contains(body)) return;
        scheduleRowSync();
    }
    function syncStage() {
        // Re-entry after a detail page or a hidden tab: every visible layer must
        // describe the card that is selected now, never an empty stage.
        if (!state.refs) return;
        var card = state.currentCard;
        if (!card) return;
        var url = artwork(cardData(card));
        if (url && url === state.loadedImageURL) showSlot(state.imageSlot);
        else hideSlots();
    }
    // Cached activities can restore a Y offset measured before the hero
    // existed. Wait for native transitions and only repair clipped focus.
    function alignRestoredRow() {
        state.alignTimer = 0;
        if (state.destroyed || !state.homeActive || document.hidden || !state.scroll) return;
        var card = state.scroll.querySelector('.card.focus');
        if (!card || card !== state.currentCard || state.pendingCard) return;
        var line = closest(card, '.items-line');
        if (!line || !line.parentNode || !line.parentNode.classList || !line.parentNode.classList.contains('scroll__body')) return;
        var rect = (card.querySelector('.card__view') || card).getBoundingClientRect();
        var box = state.scroll.getBoundingClientRect();
        if (!rect.height || !box.height || (rect.top >= box.top - 2 && rect.bottom <= box.bottom + 2)) return;
        try {
            var active = Lampa.Activity.active();
            var component = active && active.activity && active.activity.component;
            var scroll = component && component.scroll;
            if (active.component === 'main' && scroll && scroll.immediate && scroll.render &&
                element(scroll.render(true)) === state.scroll && !(scroll.animated && scroll.animated())) {
                scroll.immediate(line);
            }
        } catch (ignore) { /* older builds manage their own alignment */ }
    }
    function stopWarmup() {
        window.clearTimeout(state.warmTimer);
        state.warmTimer = 0;
        state.warmQueue = null;
        state.warmImages.forEach(function (image) {
            image.onload = image.onerror = null;
            try {
                if (image.removeAttribute) resetBitmap(image);
                else image.src = '';
            } catch (ignore) {}
        });
        state.warmImages.length = 0;
    }
    function warmDetail(event) {
        if (state.light || state.destroyed || document.hidden || !event || event.type !== 'complite' ||
            !event.link || !event.link.rows || !window.Lampa || !Lampa.Api || !Lampa.Api.sources ||
            !Lampa.Api.sources.tmdb || !Lampa.Api.sources.tmdb.img) return;
        var connection = window.navigator.connection;
        if (connection && (connection.saveData || /2g/.test(connection.effectiveType))) return;
        var active = activeActivity();
        if (!active || active.component !== 'full' || !active.root ||
            (event.object && active.id && String(event.object.id) !== String(active.id))) return;
        stopWarmup();
        var queue = [];
        var rows = event.link.rows;
        // Only use rows approved for this profile by Lampa's full component.
        for (var i = 0; i < rows.length && queue.length < 4; i++) {
            var row = rows[i];
            if (!row || (row[0] !== 'episodes' && row[0] !== 'persons')) continue;
            var items = row[1] && row[1].results;
            for (var j = 0; items && j < items.length && j < 5 && queue.length < 4; j++) {
                var person = row[0] === 'persons';
                var path = items[j] && (person ? items[j].profile_path : items[j].still_path);
                if (!path || !/^\/[a-zA-Z0-9._-]+$/.test(path)) continue;
                try {
                    var url = Lampa.Api.sources.tmdb.img(path, person ? 'w276_and_h350_face' : 'w300');
                    if (url && queue.indexOf(url) < 0) queue.push(url);
                } catch (ignore) {}
            }
        }
        if (!queue.length) return;
        state.warmQueue = queue;
        var root = active.root;
        function next() {
            if (!queue.length || document.hidden || state.destroyed || state.warmQueue !== queue || state.fullRoot !== root) return;
            var image = new Image();
            image.decoding = 'async';
            image.fetchPriority = 'low';
            state.warmImages.push(image);
            image.onload = image.onerror = function () {
                image.onload = image.onerror = null;
                var index = state.warmImages.indexOf(image);
                if (index >= 0) state.warmImages.splice(index, 1);
                next();
            };
            image.src = queue.shift();
        }
        state.warmTimer = window.setTimeout(function () { next(); next(); }, 180);
    }
    function releaseBridge() {
        window.clearTimeout(state.pendingTimer);
        state.pendingTimer = 0;
        window.clearTimeout(state.bridgeTimer);
        state.bridgeTimer = 0;
        if (state.light && state.bridge) resetBitmap(state.bridge);
        if (state.bridgeObserver) state.bridgeObserver.disconnect();
        if (state.bridge && state.bridge.parentNode) state.bridge.parentNode.removeChild(state.bridge);
        if (state.pendingBg) state.pendingBg.classList.remove('atvp-pending');
        state.pendingBg = state.bridge = state.bridgeObserver = null;
    }
    // Only the image waits for decoding. The native controls stay usable.
    function retainBackdrop(root) {
        var bg = root.querySelector('.full-start__background');
        if (!bg || !window.MutationObserver) return;
        var frame = state.preview.querySelector('.atvp-preview__wide');
        releaseBridge();
        state.pendingBg = bg;
        bg.classList.add('atvp-pending');
        if (frame && window.innerWidth >= 790) {
            frame.className = 'atvp-bridge';
            bg.parentNode.insertBefore(frame, bg);
            state.bridge = frame;
        }
        var decoding = false;
        var decoded = false;
        var source = '';
        // Hint only for the existing request. Never rewrite the native URL.
        if (state.light && 'fetchPriority' in bg && !bg.complete) bg.fetchPriority = 'high';
        function reveal() {
            if (state.pendingBg !== bg || state.fullRoot !== root) return;
            window.clearTimeout(state.pendingTimer);
            state.pendingTimer = 0;
            state.bridgeObserver.disconnect();
            bg.classList.remove('atvp-pending');
            state.pendingBg = null;
            if (state.bridge && !state.light) state.bridgeTimer = window.setTimeout(releaseBridge, 350);
            else releaseBridge();
        }
        function check() {
            if (state.pendingBg !== bg) return;
            if (bg.classList.contains('dim') || (bg.getAttribute('src') || '').indexOf('img_broken') >= 0) {
                releaseBridge();
                return;
            }
            var loaded = bg.classList.contains('loaded');
            var url = bg.getAttribute('src') || '';
            if (source !== url) {
                source = url;
                decoding = decoded = false;
            }
            // Chromium can queue decoding during the native fetch. Keep
            // the preview until BOTH the native load and decode have settled.
            if (!loaded && !(state.light && url)) return;
            if (decoded || typeof bg.decode !== 'function') {
                if (loaded) reveal();
                return;
            }
            if (decoding) return;
            decoding = true;
            function settled() {
                if (state.pendingBg !== bg || source !== url || (bg.getAttribute('src') || '') !== url) return;
                decoded = true;
                if (bg.classList.contains('loaded')) reveal();
            }
            try { bg.decode().then(settled, settled); } catch (ignore) { settled(); }
        }
        // A third-party skin may never signal readiness or finish decode.
        state.pendingTimer = window.setTimeout(reveal, 4000);
        state.bridgeObserver = new window.MutationObserver(check);
        state.bridgeObserver.observe(bg, { attributes: true, attributeFilter: ['class', 'src'] });
        check();
    }
    function clearPreview() {
        var preview = state.preview;
        if (preview && preview.parentNode) {
            var unused = state.light && preview.querySelector('img');
            if (unused) resetBitmap(unused);
            preview.parentNode.classList.remove('atvp-previewing');
            preview.parentNode.removeChild(preview);
        }
        state.preview = null;
    }
    // Paint only information the user already saw on the selected tile.
    // Native Lampa retains all access checks, buttons and request handling.
    function checkEntry() {
        var root = state.fullRoot;
        if (!state.entryHome || !root) return;
        if (state.heroEnabled || !document.documentElement.contains(state.entryHome)) return finishEntry();
        if (root.classList.contains('activity--load')) return;
        if (root.querySelector('.full-start-new, .full-start, .empty')) return finishEntry();
        if (state.entryObserver) return;
        // A delayed template may arrive after Lampa clears its loading flag.
        window.clearTimeout(state.entryTimer);
        state.entryTimer = window.setTimeout(finishEntry, 750);
        if (window.MutationObserver) {
            state.entryObserver = new window.MutationObserver(checkEntry);
            state.entryObserver.observe(root, { childList: true, subtree: true });
        }
    }
    function finishEntry() {
        window.clearTimeout(state.entryTimer);
        state.entryTimer = 0;
        if (state.entryObserver) state.entryObserver.disconnect();
        state.entryObserver = null;
        if (!state.entryHome) return;
        state.entryHome.classList.remove('atvp-waiting');
        if (state.fullRoot) state.fullRoot.classList.remove('atvp-entering');
        state.entryHome = null;
    }
    function previewDetail(active) {
        if (!state.heroEnabled) return;
        var target = active.card || {};
        var id = active.id || target.id;
        if (!state.fullRoot || state.preview || target.adult || target.blocked) return;
        var card = state.currentCard;
        if (!id || !card || ((target.title || target.name) && (target.title || target.name) !== (cardData(card).title || cardData(card).name)) || String(cardData(card).id) !== String(id)) {
            var cards = state.root && id ? state.root.querySelectorAll('.card') : [];
            card = null;
            for (var i = 0; i < cards.length; i++) {
                var candidate = cardData(cards[i]);
                if (candidate === target || (String(candidate.id) === String(id) &&
                    (!target.title && !target.name || (candidate.title || candidate.name) === (target.title || target.name)))) {
                    card = cards[i];
                    break;
                }
            }
        }
        var data = card ? cardData(card) : target;
        if (data.adult || data.blocked) return;
        var title = clean(data.title || data.name);
        var panel = make('div', 'atvp-preview');
        panel.setAttribute('aria-hidden', 'true');
        var wide = card && card === state.currentCard && state.refs && state.loadedImageURL &&
            state.loadedImageURL === artwork(data) && state.refs.images[state.imageSlot];
        var source = wide || card && card.querySelector('.card__img');
        if (source && source.complete && source.naturalWidth && source.src && source.src.indexOf('img_broken') < 0) {
            var image = make('img', wide ? 'atvp-preview__wide' : 'atvp-preview__poster');
            image.alt = '';
            image.src = source.currentSrc || source.src;
            panel.appendChild(image);
        }
        var copy = make('div', 'atvp-preview__copy');
        var year = String(data.release_date || data.first_air_date || data.year || '').slice(0,4);
        var genres = genreNames(data, card ? isSeries(data, card) : !!data.first_air_date);
        if (/^\d{4}$/.test(year)) genres.unshift(year);
        copy.appendChild(make('div','atvp-preview__meta',genres.join('  ·  ')));
        copy.appendChild(make('div','atvp-preview__title',title));
        var actions = make('div','atvp-preview__actions');
        for (var j = 0; j < 3; j++) actions.appendChild(make('span','atvp-preview__action'));
        copy.appendChild(actions);
        copy.appendChild(make('div','atvp-preview__text',clean(data.overview || data.description)));
        panel.appendChild(copy);
        state.preview = panel;
        active.root.appendChild(panel);
        active.root.classList.add('atvp-previewing');
    }
    function refresh() {
        state.frame = 0;
        if (state.destroyed || document.hidden) return;
        window.clearTimeout(state.bootstrapTimer);
        state.bootstrapTimer = 0;
        state.stats.refreshes++;
        hookLampa();
        if (!prefs.theme_enabled) return;
        var active = activeActivity();
        var root = active && active.root;
        // Navigation observation is independent of card and Hero observers.
        observeActivities(root);
        var fromHome = state.lastWasMain;
        state.lastWasMain = !!active && active.component === 'main';
        if (state.fullRoot && (!active || !root || active.component !== 'full' || state.fullRoot !== root)) {
            finishEntry();
            stopWarmup();
            releaseBridge();
            // Keep the outgoing slide hidden until Lampa destroys it.
            if (active && root !== state.fullRoot) state.fullRoot.classList.add('atvp-leaving');
            else {
                state.fullRoot.classList.remove('atvp-full');
                state.fullRoot.classList.remove('atvp-leaving');
            }
            state.fullRoot = null;
        }
        if (active && active.component === 'full' && root) root.classList.remove('atvp-leaving');
        if (active && active.component === 'full' && root && state.fullRoot !== root) {
            root.classList.add('atvp-full');
            state.fullRoot = root;
            if (!state.heroEnabled && fromHome && state.root && state.root.parentNode === root.parentNode &&
                root.classList.contains('activity--load')) {
                state.entryHome = state.root;
                state.entryHome.classList.add('atvp-waiting');
                root.classList.add('atvp-entering');
                state.entryTimer = window.setTimeout(finishEntry, 4000);
            }
        }
        if (state.entryHome) checkEntry();
        if (state.preview && state.fullRoot === state.preview.parentNode &&
            !state.fullRoot.classList.contains('activity--load')) {
            retainBackdrop(state.fullRoot);
        }
        if (state.preview && (state.preview.parentNode !== state.fullRoot || !state.fullRoot ||
            !state.fullRoot.classList.contains('activity--load'))) clearPreview();
        if (state.fullRoot && state.fullRoot.classList.contains('activity--load') && !state.preview) previewDetail(active);
        if (!active || active.component !== 'main' || !root) {
            if (state.root) {
                if (!document.documentElement.contains(state.root)) detachHome();
                else suspendHome();
            }
            if (!active && (state.heroEnabled || !state.settings) && state.bootstrapAttempts++ < 30) state.bootstrapTimer = window.setTimeout(function () {
                state.bootstrapTimer = 0;
                scheduleRefresh();
            }, 500);
            return;
        }
        var scroll = root.querySelector('.activity__body .scroll');
        if (!state.heroEnabled) {
            if (state.root === root && state.scroll === scroll && root.classList.contains('atvp-no-hero') &&
                (!scroll || scroll.classList.contains('atvp-main-scroll'))) return;
            if (state.hero || state.root !== root || state.scroll !== scroll) detachHome();
            state.root = root;
            state.scroll = scroll;
            root.classList.add('atvp-home');
            root.classList.add('atvp-no-hero');
            if (scroll) scroll.classList.add('atvp-main-scroll');
            return;
        }
        if (state.root !== root || root.classList.contains('atvp-no-hero')) {
            detachHome();
            state.root = root;
            observeHome(root, true);
        }
        var firstCard = root.querySelector('.card');
        if (!scroll || !firstCard) {
            // A source reload can empty the row before the next batch arrives.
            if (state.hero) {
                detachHome();
                state.root = root;
                observeHome(root, true);
            }
            return;
        }
        if (state.hero && (state.scroll !== scroll || state.hero.parentNode !== root)) {
            detachHome();
            state.root = root;
        }
        var resumed = !state.homeActive;
        state.homeActive = true;
        if (!state.hero) createHero(root, scroll);
        pruneCardEvents();
        bindCardsIn(root);
        observeHome(root, false);
        observeRows();
        var target = root.querySelector('.card.focus') || (state.currentCard && root.contains(state.currentCard) ? state.currentCard : firstCard);
        if (resumed && !state.alignTimer) state.alignTimer = window.setTimeout(alignRestoredRow, 450);
        if (resumed && state.currentCard === target) syncStage();
        queueFocus(target, true);
    }
    function scheduleRefresh() {
        if (state.destroyed) return;
        if (document.hidden) return;
        if (state.refreshTimer || state.frame) return;
        state.frame = paint(refresh);
    }
    function visibilityChange() {
        if (document.hidden) {
            stopWarmup();
            clearFocus();
            cancelPaint(state.keyTimer);
            state.keyTimer = 0;
            cancelRefresh();
            cancelImage();
            if (state.light) clearFrames();
            disconnectCard();
            disconnectHome();
            [state.mountObserver, state.activityObserver].forEach(function (observer) { if (observer) observer.disconnect(); });
            state.mount = null;
        }
        else {
            state.currentCard = null;
            state.imageSettled = false;
            scheduleRefresh();
        }
    }
    function destroy() {
        if (state.destroyed) return;
        state.destroyed = true;
        pauseTheme();
        if (compat && compat.destroy) compat.destroy();
        releaseSettings();
        document.removeEventListener('load', loadedPoster, true);
        document.removeEventListener('visibilitychange', visibilityChange);
        document.removeEventListener('DOMContentLoaded', start);
        var style = document.getElementById(STYLE_ID);
        if (style && style.parentNode) style.parentNode.removeChild(style);
    }
    function pauseTheme() {
        finishEntry();
        stopWarmup();
        releaseBridge();
        clearPreview();
        cancelRefresh();
        [state.mountObserver, state.activityObserver, state.homeObserver].forEach(function (observer) { if (observer) observer.disconnect(); });
        detachHome();
        var cached = document.querySelectorAll('.atvp-full, .atvp-leaving');
        for (var j = 0; j < cached.length; j++) {
            cached[j].classList.remove('atvp-full');
            cached[j].classList.remove('atvp-leaving');
        }
        state.fullRoot = state.mount = null;
        bindHeroInput(false);
        if (state.jquery && state.jqueryBound) state.jquery(document).off('hover:focus.atvp hover:hover.atvp', '.card', focusEvent);
        state.jqueryBound = false;
        state.jquery = null;
        var bridge = window.__apple_tv_plus_activity_bridge;
        if (bridge && bridge.callback === activityEvent) bridge.callback = null;
        if (bridge && bridge.fullCallback === warmDetail) bridge.fullCallback = null;
        if (bridge && bridge.lineCallback === lineEvent) bridge.lineCallback = null;
        if (document.body) appearance(false);
    }
    state.destroy = destroy;
    state.refresh = scheduleRefresh;

    // Some Lampa templates set card--loaded at creation, before the
    // download. Only those need a load-time fade; other templates own it.
    function loadedPoster(event) {
        var img = event.target;
        if (!prefs.theme_enabled || !img || img.tagName !== 'IMG' || !img.animate || !img.classList.contains('card__img') ||
            !img.naturalWidth || /img_(load|broken)\.svg/.test(img.src) || document.hidden) return;
        var card = img.parentNode && img.parentNode.parentNode;
        if (!card || !card.card_data || !card.classList.contains('card--loaded') ||
            document.body.classList.contains('no--animation') ||
            (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
        // No fill, timers or retained references after the compositor finishes.
        try { img.animate([{ opacity: 0.08 }, { opacity: 1 }], { duration: 200, easing: 'ease' }); }
        catch (ignore) {}
    }
    function start() {
        if (state.destroyed || state.started || !document.body) return;
        state.started = true;
        var style = document.getElementById(STYLE_ID);
        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            (document.head || document.documentElement).appendChild(style);
        }
        style.textContent = css;
        document.body.classList.add('atvp-ui');
        document.addEventListener('load', loadedPoster, true);
        document.addEventListener('visibilitychange', visibilityChange);
        scheduleRefresh();
        console.info('Horizon ready', VERSION);
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();
//# sourceURL=apple_tv_plus_ui.js
