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
    var state = { version: 1, repairs: 0, panel: null, rawRender: null, lastChecked: null, bound: false };
    window.__atvp_noshots_compat = state;

    function validPanel(panel) {
        return panel && typeof panel.find === 'function' && panel[0] &&
            panel[0].nodeType === 1 && panel[0].classList && panel[0].classList.contains('player-panel');
    }
    function getter() { return state.panel; }
    function check() {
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
        state.panel = panel;
        state.rawRender = raw;
        api.render = getter;
        if (!state.initPatched && typeof api.init === 'function') {
            var initialize = api.init;
            api.init = function () {
                var result = initialize.apply(this, arguments);
                // Normal playback keeps the native panel. An explicit native
                // reinitialization may replace it, so refresh the captured DOM.
                var updated = state.rawRender.call(api);
                if (validPanel(updated)) state.panel = updated;
                return result;
            };
            state.initPatched = true;
        }
        state.repairs++;
        if (window.console && console.info) console.info('AppleTVPlusUI: repaired No Shots recursive render timer');
    }
    function bind() {
        var lampa = window.Lampa;
        if (!lampa || !lampa.Listener || !lampa.Listener.follow || state.bound) return;
        state.bound = true;
        // Load ordering can differ. Event-driven rechecks only inspect a new
        // render function identity; there is no polling, observer or new timer.
        lampa.Listener.follow('app,activity,player', check);
    }
    state.check = function () { bind(); check(); };
    state.check();
})();

/*
 * Apple TV+ presentation for Lampa 1.4.1 — Android TV / low-paint edition.
 * Local presentation only: no Storage writes, accounts, API overrides, telemetry,
 * controller replacement, fabricated media capabilities or external dependencies.
 * DOM references: yumata/lampa-source components/full/start.js,
 * templates/full/start_new.js, templates/items/line.js,
 * interaction/items/line/module/items.js and components/full.js
 * (re-audited against Lampa 3.5.8, upstream 1930c98).
 * Rollback: disable this plugin and restart Lampa, or call its destroy() method.
 */
(function () {
    'use strict';

    var VERSION = '1.4.1';
    var STYLE_ID = 'apple-tv-plus-ui-style';
    var POSTER_RETIRE_MS = 280;
    var previous = window.__apple_tv_plus_ui;
    if (previous && !previous.destroyed) {
        if (previous.version === VERSION) return;
        if (typeof previous.destroy === 'function') previous.destroy();
        else {
            // 1.0.0 did not expose its event handlers. A reload is the only safe
            // upgrade: do not leave two competing observers/heroes running.
            console.warn('AppleTVPlusUI: restart Lampa to apply version ' + VERSION);
            return;
        }
    }

    var state = {
        version: VERSION, destroyed: false, started: false,
        root: null, fullRoot: null, hero: null, scroll: null, refs: null, homeActive: false,
        currentCard: null, pendingCard: null, observedCard: null, heroSignature: '',
        imageURL: '', loadedImageURL: '', imageSlot: 0, requestedImage: null, posterCard: null, posterURL: '',
        imageRequestID: 0, failedImageURL: '', imageRetryAfter: 0, imageSettled: false,
        refreshTimer: 0, focusTimer: 0, imageTimer: 0, bootstrapTimer: 0, keyTimer: 0, posterTimer: 0, rowTimer: 0,
        alignTimer: 0, frame: 0, bootstrapAttempts: 0, mount: null,
        mountObserver: null, activityObserver: null, homeObserver: null, cardObserver: null,
        homeObserverRoot: null, homeObserverMode: '', rowBodies: new WeakSet(), rowCount: 0,
        homeBootstrapTimer: 0, jqueryBound: false, jquery: null, boundCards: [], boundCardSet: new WeakSet(),
        stats: { refreshes: 0, heroUpdates: 0, imageRequests: 0, posterCopies: 0, rowSyncs: 0, lateCards: 0 }
    };
    window.__apple_tv_plus_ui = state;

    var css = "/*\n * Apple TV-inspired presentation. Native Lampa structure, data and focus order\n * remain authoritative. Focus geometry stays fixed; only opacity fades remain.\n */\n\n/* Shared palette: private variables cannot leak into native Lampa components. */\nbody.atvp-ui {\n    --atvp-bg: #07080b;\n    --atvp-surface: #14161c;\n    --atvp-primary: #f5f5f7;\n    --atvp-secondary: #b5b7c1;\n    --atvp-muted: #90939e;\n    --atvp-line: rgba(255,255,255,0.11);\n    background: var(--atvp-bg) !important;\n    color: var(--atvp-primary) !important;\n}\n\nbody.atvp-ui .background { opacity: .18 !important; filter: none !important; -webkit-filter: none !important; }\n\n/* A stable dark navigation surface is less expensive than live background blur. */\nbody.atvp-ui .head {\n    height: 2.75em !important;\n    background: linear-gradient(180deg,rgba(7,8,11,0.96),rgba(7,8,11,0.77)) !important;\n    border-bottom: 0;\n    backdrop-filter: none !important;\n    -webkit-backdrop-filter: none !important;\n}\nbody.atvp-ui .head__body {\n    box-sizing: border-box;\n    height: 2.75em !important;\n    min-height: 0;\n    padding: .35em 1.65em !important;\n    background: transparent !important;\n}\nbody.atvp-ui .wrap__content { padding-top: 2.75em !important; }\nbody.atvp-ui .head__actions { align-items: center; }\nbody.atvp-ui .head__logo-icon {\n    width: 1.85em;\n    height: 1.85em;\n    position: relative;\n    display: flex;\n    align-items: center;\n    justify-content: center;\n    border-radius: .4em;\n    background: transparent;\n}\nbody.atvp-ui .head__logo-icon > img { opacity: 0 !important; }\nbody.atvp-ui .head__logo-icon:after {\n    content: \"TV+\";\n    position: absolute;\n    font-size: .95em;\n    font-weight: 700;\n    letter-spacing: -.06em;\n    color: var(--atvp-primary);\n    pointer-events: none;\n}\nbody.atvp-ui .head__title { font-size: .88em; font-weight: 500; letter-spacing: -.025em; opacity: .6; }\n/* The native clock is intentionally hidden for a quiet Apple TV header. */\nbody.atvp-ui .head__time { display: none !important; }\nbody.atvp-ui .head__action {\n    box-sizing: border-box;\n    width: 2em !important;\n    height: 2em !important;\n    padding: .35em !important;\n    margin-left: .85em !important;\n    border-radius: 50% !important;\n    transition: opacity .12s ease !important;\n}\nbody.atvp-ui .head__action > svg,\nbody.atvp-ui .head__action > img { width: 1.3em !important; height: 1.3em !important; }\nbody.atvp-ui .head__action.open--profile { padding: .18em !important; }\nbody.atvp-ui .head__action.open--profile > img,\nbody.atvp-ui .head__action.open--profile > svg { width: 1.64em !important; height: 1.64em !important; }\nbody.atvp-ui .head__markers { margin: 0 .4em 0 1em; font-size: .8em; }\nbody.atvp-ui .head__action.focus {\n    color: #101115 !important;\n    background: var(--atvp-primary) !important;\n}\n\nbody.atvp-ui .menu,\nbody.atvp-ui .settings__content,\nbody.atvp-ui .selectbox__content,\nbody.atvp-ui .modal__content,\nbody.atvp-ui .context-menu {\n    color: var(--atvp-primary);\n    background: rgba(20,23,30,0.98) !important;\n    border: 1px solid var(--atvp-line);\n    box-shadow: none !important;\n    backdrop-filter: none !important;\n    -webkit-backdrop-filter: none !important;\n}\nbody.atvp-ui .settings__content,\nbody.atvp-ui .selectbox__content,\nbody.atvp-ui .modal__content { border-radius: .9em !important; }\nbody.atvp-ui .menu__item,\nbody.atvp-ui .settings-param,\nbody.atvp-ui .selectbox-item { border-radius: .55em !important; }\nbody.atvp-ui .menu__item.focus,\nbody.atvp-ui .settings-param.focus,\nbody.atvp-ui .selectbox-item.focus {\n    color: #111318 !important;\n    background: var(--atvp-primary) !important;\n}\nbody.atvp-ui .settings-param.focus .settings-param__name,\nbody.atvp-ui .settings-param.focus .settings-param__value,\nbody.atvp-ui .settings-param.focus .settings-param__descr { color: inherit !important; }\n\n/* Native advanced-animation keyframes otherwise bounce the inner poster while\n   the theme scales its parent. Keep both levels stationary so Lampa's rail\n   scroller sees exactly the same geometry before and after a focus change. */\nbody.atvp-ui .card,\nbody.atvp-ui .card__view,\nbody.atvp-ui .head__action,\nbody.atvp-ui .menu__item,\nbody.atvp-ui .full-start__button,\nbody.atvp-ui .simple-button {\n    animation: none !important;\n    -webkit-animation: none !important;\n    transform: none !important;\n    -webkit-transform: none !important;\n    will-change: auto !important;\n}\n/* Native advanced-animation also translates the entire activity body on entry.\n   A fixed hero outside that body must not separate from its moving catalogue. */\nbody.atvp-ui .atvp-home > .activity__body,\nbody.atvp-ui .atvp-full > .activity__body {\n    animation: none !important;\n    -webkit-animation: none !important;\n    transform: none !important;\n    -webkit-transform: none !important;\n    transition: none !important;\n}\n\n/* The focus ring fades without resizing a card or repainting a moving shadow. */\nbody.atvp-ui .card {\n    transition: none !important;\n}\nbody.atvp-ui .card__img,\nbody.atvp-ui .card__view,\nbody.atvp-ui .card__filter { border-radius: .6em !important; }\nbody.atvp-ui .card__view { background: #17191f; box-shadow: none !important; transition: none !important; }\nbody.atvp-ui .card.focus,\nbody.atvp-ui .card.hover { z-index: 2; }\nbody.atvp-ui .card .card__view:after {\n    content: \"\";\n    position: absolute;\n    top: -3px !important;\n    left: -3px !important;\n    right: -3px !important;\n    bottom: -3px !important;\n    border: 2px solid #fff !important;\n    border-radius: calc(.6em + 3px) !important;\n    box-shadow: none !important;\n    pointer-events: none;\n    z-index: 3 !important;\n    opacity: 0;\n    transition: opacity .12s ease !important;\n}\nbody.atvp-ui .card.focus .card__view:after,\nbody.atvp-ui .card.hover .card__view:after { opacity: 1; }\nbody.atvp-ui .card__promo { background: linear-gradient(0deg,rgba(7,8,11,.85),rgba(7,8,11,0)) !important; }\nbody.atvp-ui .card__title {\n    color: #e8e9ed;\n    font-size: 1.02em !important;\n    font-weight: 500;\n    letter-spacing: -.015em;\n    line-height: 1.3;\n    -webkit-line-clamp: 2 !important;\n}\nbody.atvp-ui .card.focus .card__title,\nbody.atvp-ui .card.hover .card__title { color: #fff; }\nbody.atvp-ui .card__age { font-size: .82em; color: var(--atvp-muted); }\nbody.atvp-ui .card__vote,\nbody.atvp-ui .card__quality > div,\nbody.atvp-ui .card__type {\n    color: var(--atvp-primary) !important;\n    background: rgba(16,18,23,0.91) !important;\n    border: 1px solid rgba(255,255,255,0.09);\n    border-radius: .3em !important;\n}\nbody.atvp-ui .torrent-item,\nbody.atvp-ui .online-prestige,\nbody.atvp-ui .full-person,\nbody.atvp-ui .full-episode,\nbody.atvp-ui .full-review,\nbody.atvp-ui .tag-count,\nbody.atvp-ui .selector { border-radius: .6em; }\n/* Focus on dense lists is a clear outline, never a white fill: nested badges\n   and text keep their native contrast. */\nbody.atvp-ui .torrent-item.focus,\nbody.atvp-ui .online-prestige.focus,\nbody.atvp-ui .full-review.focus,\nbody.atvp-ui .tag-count.focus,\nbody.atvp-ui .full-descr__text.focus,\nbody.atvp-ui .items-line__more.focus,\nbody.atvp-ui .simple-keyboard-button.focus,\nbody.atvp-ui .keyboard-key.focus {\n    color: #fff !important;\n    background: rgba(255,255,255,.06) !important;\n    outline: 2px solid #fff;\n    outline-offset: -2px;\n}\nbody.atvp-ui .torrent-item.focus *,\nbody.atvp-ui .online-prestige.focus * { color: inherit; }\nbody.atvp-ui .full-person.focus:after,\nbody.atvp-ui .full-episode.focus:after { border-width: 2px !important; border-radius: .9em !important; }\nbody.atvp-ui .full-descr__text { line-height: 1.55; color: #d5d8e1; max-width: 46em; }\nbody.atvp-ui .items-line__more { background: rgba(255,255,255,.1); }\nbody.atvp-ui .items-line__title,\nbody.atvp-ui .category-full__title { font-weight: 600 !important; letter-spacing: -.025em; }\n\n/* Reuse native action elements so remote control and third-party actions survive. */\nbody.atvp-ui .full-start__button,\nbody.atvp-ui .simple-button {\n    border-radius: .65em !important;\n    transition: opacity .12s ease !important;\n    box-shadow: none !important;\n}\nbody.atvp-ui .full-start__button.focus,\nbody.atvp-ui .simple-button.focus {\n    color: #111318 !important;\n    background: var(--atvp-primary) !important;\n}\nbody.atvp-ui .full-start__poster,\nbody.atvp-ui .full-start__img,\nbody.atvp-ui .full-start-new__poster,\nbody.atvp-ui .full-start-new__img { border-radius: .7em !important; }\n\n/* Native detail screen: real poster, real source metadata and a quiet vignette. */\nbody.atvp-ui .atvp-full .full-start-new {\n    position: relative;\n    background: linear-gradient(90deg,rgba(7,8,11,0.85) 0%,rgba(7,8,11,0.64) 49%,rgba(7,8,11,0.16) 100%);\n    border-radius: .85em;\n}\nbody.atvp-ui .atvp-full .full-start-new__body { align-items: center; gap: 2.5em; }\nbody.atvp-ui .atvp-full .full-start-new__right { min-width: 0; }\nbody.atvp-ui .atvp-full .full-start-new__poster { border: 1px solid rgba(255,255,255,0.11); box-shadow: none !important; }\nbody.atvp-ui .atvp-full .full-start-new__head {\n    color: #c0c4ce;\n    font-size: .88em;\n    font-weight: 500;\n    letter-spacing: .025em;\n    margin-bottom: .7em;\n}\nbody.atvp-ui .atvp-full .full-start-new__title {\n    font-size: 3.05em !important;\n    font-weight: 700;\n    line-height: 1.08 !important;\n    letter-spacing: -.04em;\n    white-space: normal !important;\n    overflow: hidden;\n    display: -webkit-box;\n    -webkit-line-clamp: 2;\n    -webkit-box-orient: vertical;\n    max-height: 2.2em;\n    overflow-wrap: break-word;\n}\nbody.atvp-ui .atvp-full .full-start-new__tagline {\n    color: #d2d4dc;\n    font-size: 1.03em !important;\n    line-height: 1.4;\n    margin-top: .7em;\n    max-height: 2.8em;\n    overflow: hidden;\n}\nbody.atvp-ui .atvp-full .full-start-new__rate-line {\n    display: flex;\n    align-items: center;\n    flex-wrap: wrap;\n    gap: .45em;\n    margin: 1.05em 0 .8em;\n}\n/* IMDb/KP arrive asynchronously. Empty slots are not reserved (that left a\n   hole between TMDB and the age badge): they stay display:none until a real\n   rating arrives and then join the row in place. Only the row's height is\n   fixed, so the details and action buttons below never move. */\nbody.atvp-ui .atvp-full .full-start-new__rate-line { min-height: 2.35em; box-sizing: content-box; }\nbody.atvp-ui .atvp-full .full-start-new__rate-line,\nbody.atvp-ui .atvp-full .full-start-new__rate-line .full-start__rate,\nbody.atvp-ui .atvp-full .full-start-new__rate-line .full-start__rate > * {\n    animation: none !important;\n    -webkit-animation: none !important;\n    transition: none !important;\n    opacity: 1 !important;\n}\nbody.atvp-ui .atvp-full .full-start-new__rate-line .full-start__rate {\n    box-sizing: border-box;\n    flex: 0 0 5.8em;\n    width: 5.8em;\n    height: 2.35em;\n    font-variant-numeric: tabular-nums;\n}\nbody.atvp-ui .atvp-full .full-start__rate,\nbody.atvp-ui .atvp-full .full-start__pg,\nbody.atvp-ui .atvp-full .full-start__status {\n    margin: 0 !important;\n    border: 1px solid rgba(255,255,255,0.15);\n    border-radius: .3em;\n    background: rgba(18,21,27,0.85);\n    line-height: 1.2;\n    padding: .3em .5em;\n}\nbody.atvp-ui .atvp-full .full-start__rate > div:first-child { font-weight: 600; }\nbody.atvp-ui .atvp-full .full-start__rate > div + div {\n    color: #b9becb;\n    font-size: .68em;\n    letter-spacing: .045em;\n}\nbody.atvp-ui .atvp-full .full-start__pg,\nbody.atvp-ui .atvp-full .full-start__status { font-size: .8em; letter-spacing: .025em; }\nbody.atvp-ui .atvp-full .tag--quality > div,\nbody.atvp-ui .atvp-full .full-start__quality {\n    border: 1px solid rgba(255,255,255,0.25);\n    border-radius: .3em;\n    padding: .2em .4em;\n    font-weight: 600;\n    letter-spacing: .04em;\n}\nbody.atvp-ui .atvp-full .full-start-new__details {\n    color: #c0c4ce;\n    font-size: .88em;\n    line-height: 1.65;\n    margin: .75em 0;\n}\nbody.atvp-ui .atvp-full .full-start-new__split { opacity: .4; padding: 0 .5em; }\nbody.atvp-ui .atvp-full .full-start-new__reactions { font-size: .82em; opacity: .85; }\nbody.atvp-ui .atvp-full .full-start-new__buttons {\n    display: flex;\n    align-items: center;\n    flex-wrap: wrap;\n    gap: .65em;\n    margin-top: 1.2em;\n}\nbody.atvp-ui .atvp-full .full-start-new__buttons > .full-start__button {\n    flex: 0 0 auto;\n    margin: 0 !important;\n    min-height: 2.85em;\n    max-width: 100%;\n    background: rgba(255,255,255,0.07);\n    border: 1px solid rgba(255,255,255,0.11);\n}\n/* Native Lampa hides every nonfocused action label with display:none. That\n   shrinks Play and expands the next button, pushing all remaining actions on\n   each key press. Reserve every label at all times; native handlers and focus\n   order survive, and text-only third-party actions remain readable. */\nbody.atvp-ui .atvp-full .full-start-new__buttons > .full-start__button > span {\n    display: inline-block !important;\n    max-width: 14em;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\nbody.atvp-ui .atvp-full .full-start-new__buttons > .button--play {\n    color: #111318 !important;\n    background: var(--atvp-primary) !important;\n    border-color: transparent;\n    font-weight: 600;\n    padding-left: 1.1em;\n    padding-right: 1.25em;\n}\nbody.atvp-ui .atvp-full .full-start-new__buttons > .button--play.focus {\n    outline: 2px solid #fff;\n    outline-offset: 4px;\n}\nbody.atvp-ui .atvp-full .full-start__background {\n    filter: none !important;\n    -webkit-filter: none !important;\n    opacity: 0;\n    animation: none !important;\n    -webkit-animation: none !important;\n    transition: opacity .24s ease !important;\n}\nbody.atvp-ui .atvp-full .full-start__background.loaded { opacity: .68; }\nbody.atvp-ui .atvp-full .full-start__background.dim { opacity: .13; }\n\n/* Main hero occupies a fixed band. Native rows keep their own scroll geometry. */\nbody.atvp-ui .atvp-home { --atvp-hero-height: 43vh; }\nbody.atvp-ui .atvp-home > .activity__body { height: 100% !important; }\nbody.atvp-ui .atvp-main-scroll {\n    position: absolute !important;\n    top: var(--atvp-hero-height) !important;\n    left: 0;\n    right: 0;\n    bottom: 0;\n    height: calc(100% - var(--atvp-hero-height)) !important;\n}\nbody.atvp-ui .atvp-main-scroll > .scroll__content { padding-top: .85em !important; }\nbody.atvp-ui .atvp-home .items-line { padding-bottom: 1.5em; }\nbody.atvp-ui .atvp-home .items-line__title { font-size: 1.25em; line-height: 1.25; }\nbody.atvp-ui .atvp-home .card__title { font-size: .94em !important; }\nbody.atvp-ui .atvp-home .card__age { font-size: .74em; }\nbody.atvp-ui .atvp-hero {\n    position: absolute;\n    left: 0;\n    top: 0;\n    right: 0;\n    height: var(--atvp-hero-height);\n    overflow: hidden;\n    isolation: isolate;\n    pointer-events: none;\n    z-index: 1;\n    background: linear-gradient(110deg,#111722,#07080b 74%);\n}\nbody.atvp-ui .atvp-hero__art {\n    position: absolute;\n    right: 0;\n    top: 0;\n    width: 100%;\n    height: 100%;\n    object-fit: cover;\n    object-position: 65% 36%;\n    opacity: 0;\n    transition: opacity .24s ease;\n}\nbody.atvp-ui .atvp-hero__art.atvp-image-visible { opacity: .98; }\nbody.atvp-ui .atvp-hero__shade {\n    position: absolute;\n    top: 0;\n    left: 0;\n    right: 0;\n    bottom: 0;\n    background: linear-gradient(90deg,rgba(7,8,11,.96) 0%,rgba(7,8,11,.72) 30%,rgba(7,8,11,.08) 75%),linear-gradient(0deg,rgb(7,8,11) 0%,rgba(7,8,11,.55) 22%,rgba(7,8,11,0) 62%);\n    z-index: 1;\n}\nbody.atvp-ui .atvp-hero__content {\n    position: absolute;\n    left: 2.25em;\n    right: 34%;\n    bottom: 2.25em;\n    z-index: 2;\n}\nbody.atvp-ui .atvp-hero__eyebrow {\n    color: rgba(190,196,210,.78);\n    text-transform: uppercase;\n    font-size: .62em;\n    font-weight: 600;\n    letter-spacing: .16em;\n    margin-bottom: .8em;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\nbody.atvp-ui .atvp-hero__eyebrow[hidden] { display: none !important; }\nbody.atvp-ui .atvp-hero__title {\n    color: var(--atvp-primary);\n    font-size: 3.9em;\n    font-weight: 700;\n    line-height: 1.08;\n    letter-spacing: -.04em;\n    max-height: 2.2em;\n    overflow: hidden;\n    overflow-wrap: break-word;\n    display: -webkit-box;\n    -webkit-line-clamp: 2;\n    -webkit-box-orient: vertical;\n}\nbody.atvp-ui .atvp-hero__title,\nbody.atvp-ui .atvp-hero__meta,\nbody.atvp-ui .atvp-hero__overview { text-shadow: 0 1px 2px rgba(0,0,0,.55); }\nbody.atvp-ui .atvp-hero__meta { display: flex; align-items: center; flex-wrap: wrap; color: #d0d2d9; font-size: .75em; line-height: 1.45; margin-top: .9em; }\nbody.atvp-ui .atvp-hero__rating {\n    display: inline-flex;\n    align-items: center;\n    margin-right: .8em;\n    padding: .12em .55em .12em .4em;\n    font-weight: 700;\n    color: #fff;\n    background: rgba(255,255,255,.14);\n    border: 1px solid rgba(255,214,102,.45);\n    border-radius: .4em;\n    text-shadow: none;\n}\nbody.atvp-ui .atvp-hero__rating svg { width: .95em; height: .95em; margin-right: .3em; color: #ffd666; }\nbody.atvp-ui .atvp-hero__rating[hidden] { display: none !important; }\nbody.atvp-ui .atvp-hero__overview {\n    color: #d5d8e1;\n    font-size: .84em;\n    line-height: 1.45;\n    margin-top: .8em;\n    max-width: 35em;\n    overflow: hidden;\n    display: -webkit-box;\n    -webkit-line-clamp: 2;\n    -webkit-box-orient: vertical;\n}\nbody.atvp-ui .atvp-hero__overview[hidden] { display: none !important; }\n\n/* Keep two-line titles and actions inside the safe region on smaller TV output. */\n/* Native poster dimensions also need a height budget below the fixed TV header.\n   Pure CSS keeps rows stable without a resize handler or synchronous measuring. */\nbody.atvp-ui .atvp-home .items-line .card:not(.card--wide):not(.card--collection):not(.card--folder) {\n    width: min(11em, 18.5vh) !important;\n    flex-basis: min(11em, 18.5vh) !important;\n}\n@media (max-height: 720px) {\n    body.atvp-ui .atvp-home { --atvp-hero-height: 43vh; }\n    body.atvp-ui .atvp-hero__title { font-size: 3.45em; }\n    body.atvp-ui .atvp-hero__overview { font-size: .8em; -webkit-line-clamp: 1; }\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 2.75em !important; }\n    body.atvp-ui .atvp-full .full-start-new__body { gap: 2em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons { margin-top: .9em; }\n}\n@media (max-height: 600px) {\n    body.atvp-ui .atvp-hero__content { left: 2em; right: 36%; }\n    body.atvp-ui .atvp-hero__title { font-size: 3.25em; }\n    body.atvp-ui .atvp-hero__eyebrow { margin-bottom: .65em; }\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 2.5em !important; }\n}\n\n/* Landscape TV detail view is a cinematic stage rather than a poster/text split.\n   Only the decorative detail-poster column is hidden; catalogue posters, data,\n   action elements and their Controller order are unchanged. */\n@media (min-width: 790px) {\n    /* A plain gradient layer between backdrop and content: no mask, no seam. */\n    body.atvp-ui .atvp-full .layer--wheight { position: relative; isolation: isolate; }\n    body.atvp-ui .atvp-full .layer--wheight:before {\n        content: \"\";\n        position: absolute;\n        top: 0;\n        left: 0;\n        right: 0;\n        height: 92vh;\n        z-index: -1;\n        pointer-events: none;\n        background: linear-gradient(90deg,rgba(7,8,11,.94) 0%,rgba(7,8,11,.62) 38%,rgba(7,8,11,.1) 80%),linear-gradient(180deg,rgba(7,8,11,0) 0%,rgba(7,8,11,0) 46%,rgba(7,8,11,.82) 82%,rgb(7,8,11) 100%);\n    }\n    body.atvp-ui .atvp-full .full-start__background {\n        position: absolute;\n        top: 0;\n        left: 0;\n        right: 0;\n        width: 100%;\n        height: 92vh;\n        object-fit: cover;\n        object-position: 50% 25%;\n        z-index: -2;\n    }\n    body.atvp-ui .atvp-full .full-start__background.loaded { opacity: .94; }\n    body.atvp-ui .atvp-full .full-start__background.dim { opacity: .15; }\n    body.atvp-ui .atvp-full .full-start-new {\n        z-index: 1;\n        border-radius: 0;\n        background: transparent;\n    }\n    body.atvp-ui .atvp-full .full-start-new__body {\n        box-sizing: border-box;\n        min-height: 60vh;\n        padding: 2.6em 2.5em 2.8em;\n        align-items: center;\n        gap: 0;\n    }\n    body.atvp-ui .atvp-full .full-start-new__left { display: none; }\n    body.atvp-ui .atvp-full .full-start-new__right {\n        box-sizing: border-box;\n        flex: 0 1 62%;\n        width: 62%;\n        max-width: 42em;\n        margin: 0;\n        padding: 0;\n    }\n    body.atvp-ui .atvp-full .full-start-new__title {\n        font-size: 4em !important;\n        line-height: 1.02 !important;\n        letter-spacing: -.045em;\n        max-height: 2.1em;\n    }\n    body.atvp-ui .atvp-full .full-start-new__head { font-size: .8em; margin-bottom: .8em; }\n    body.atvp-ui .atvp-full .full-start-new__tagline { font-size: .98em !important; max-height: 1.4em; margin-top: .8em; }\n    body.atvp-ui .atvp-full .full-start-new__rate-line { font-size: .9em; margin: 1em 0 .75em; }\n    body.atvp-ui .atvp-full .full-start-new__details { font-size: .85em; margin: .75em 0 0; }\n    body.atvp-ui .atvp-full .full-start-new__reactions { display: none; }\n    body.atvp-ui .atvp-full .full-start-new__buttons { margin-top: 1.35em; gap: .65em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons > .full-start__button { border-radius: 999px !important; min-height: 3em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons > .button--play { padding-left: 1.3em; padding-right: 1.5em; }\n}\n@media (min-width: 790px) and (max-height: 720px) {\n    body.atvp-ui .atvp-full .full-start-new__body { min-height: 61vh; padding: 2em 2.3em; }\n    body.atvp-ui .atvp-full .full-start-new__right { flex-basis: 67%; width: 67%; }\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 3.45em !important; }\n    body.atvp-ui .atvp-full .full-start-new__head { margin-bottom: .6em; }\n    body.atvp-ui .atvp-full .full-start-new__tagline { margin-top: .6em; }\n    body.atvp-ui .atvp-full .full-start-new__rate-line { margin: .8em 0 .6em; }\n    body.atvp-ui .atvp-full .full-start-new__buttons { margin-top: 1em; }\n}\n@media (min-width: 790px) and (max-height: 600px) {\n    body.atvp-ui .atvp-full .full-start-new__body { min-height: 63vh; padding: 1.6em 2em; }\n    body.atvp-ui .atvp-full .full-start-new__right { flex-basis: 72%; width: 72%; }\n    body.atvp-ui .atvp-full .full-start-new__title { font-size: 3em !important; }\n    body.atvp-ui .atvp-full .full-start-new__tagline { display: none; }\n}\n\n/* Native animation preference and OS reduced-motion preference are respected. */\n@media (prefers-reduced-motion: reduce) {\n    body.atvp-ui .card,\n    body.atvp-ui .card__view:after,\n    body.atvp-ui .head__action,\n    body.atvp-ui .full-start__button,\n    body.atvp-ui .simple-button,\n    body.atvp-ui .atvp-hero__art,\n    body.atvp-ui .full-start__background { transition: none !important; }\n    body.atvp-ui .card.focus,\n    body.atvp-ui .card.hover,\n    body.atvp-ui .head__action.focus,\n    body.atvp-ui .full-start__button.focus,\n    body.atvp-ui .simple-button.focus { transform: none !important; will-change: auto !important; }\n}\nbody.atvp-ui.no--animation .card,\nbody.atvp-ui.no--animation .card__view:after,\nbody.atvp-ui.no--animation .head__action,\nbody.atvp-ui.no--animation .full-start__button,\nbody.atvp-ui.no--animation .simple-button,\nbody.atvp-ui.no--animation .atvp-hero__art,\nbody.atvp-ui.no--animation .full-start__background { transition: none !important; }\nbody.atvp-ui.no--animation .card.focus,\nbody.atvp-ui.no--animation .card.hover,\nbody.atvp-ui.no--animation .head__action.focus,\nbody.atvp-ui.no--animation .full-start__button.focus,\nbody.atvp-ui.no--animation .simple-button.focus { transform: none !important; will-change: auto !important; }\n\n/* Keep the score and genre list on one baseline, even with long translations. */\nbody.atvp-ui .atvp-hero__meta { flex-wrap: nowrap; }\nbody.atvp-ui .atvp-hero__rating { flex: none; }\nbody.atvp-ui .atvp-hero__facts {\n    min-width: 0;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n}\nbody.atvp-ui .atvp-hero__overview { overflow-wrap: break-word; }\n@media (min-aspect-ratio: 19/10), (max-height: 540px) {\n    body.atvp-ui .atvp-hero__content { bottom: 3vh; }\n    body.atvp-ui .atvp-hero__title { font-size: 6vh; }\n    body.atvp-ui .atvp-hero__overview { -webkit-line-clamp: 1; }\n}\n\n/* Store tiles in Lampa 3.5.8: preserve native icons, prices and status flags. */\nbody.atvp-ui .extensions__item--store { background-color: var(--atvp-surface); }\nbody.atvp-ui .extensions__item--store.focus { background-color: #25324a; }\nbody.atvp-ui .extensions__item--store.focus:after { border-color: #f5f5f7; z-index: 1; }\nbody.atvp-ui .extensions__item--store .extensions__item-name { color: var(--atvp-primary); }\n\n/* Pointer users keep the same card geometry as remote users. */\n@media (hover: hover) and (pointer: fine) {\n    body.atvp-ui .card.selector, body.atvp-ui .head__action,\n    body.atvp-ui .items-line__more, body.atvp-ui .full-start__button { cursor: pointer; }\n    body.atvp-ui .atvp-hero__overview { color: #e2e6ee; font-size: .91em; }\n    body.atvp-ui .atvp-hero__meta { font-size: .82em; }\n    body.atvp-ui .atvp-home .card__age { font-size: .8em; color: #adb5c5; }\n}\nbody.atvp-ui .atvp-hero__eyebrow { color: #c2cad8; }\nbody.atvp-ui .atvp-home .card__title { overflow-wrap: anywhere; }";

    var WORDS = {
        ru: { movie: 'Фильм', tv: 'Сериал' },
        uk: { movie: 'Фільм', tv: 'Серіал' },
        be: { movie: 'Фільм', tv: 'Серыял' },
        en: { movie: 'Movie', tv: 'Series' }
    };
    var SVG_NS = 'http://www.w3.org/2000/svg';
    var STAR_PATH = 'M12 2.6l2.83 6.08 6.67.78-4.93 4.56 1.31 6.58L12 17.3l-5.88 3.3 1.31-6.58L2.5 9.46l6.67-.78z';

    function element(value) {
        return value && (value.nodeType === 1 ? value : value[0] && value[0].nodeType === 1 ? value[0] : null);
    }
    function closest(node, selector) {
        return node && node.nodeType === 1 && node.closest ? node.closest(selector) : null;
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
            return active ? { component: active.component, root: element(active.activity && active.activity.render(true)) || document.querySelector('.activity--active') } : null;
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
        state.boundCardSet = new WeakSet();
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
    function cancelImage() {
        state.imageRequestID++;
        if (state.requestedImage) {
            state.requestedImage.onload = state.requestedImage.onerror = null;
            state.requestedImage.removeAttribute('src');
        }
        state.requestedImage = null;
        // The pending URL never reached the screen; keep the bookkeeping equal
        // to what is actually displayed so a later focus requests it again.
        state.imageURL = state.loadedImageURL;
        state.imageSettled = false;
    }
    function cancelPosterRetire() {
        window.clearTimeout(state.posterTimer);
        state.posterTimer = 0;
    }
    function hidePoster() {
        cancelPosterRetire();
        if (!state.refs) return;
        state.refs.poster.classList.remove('atvp-image-visible');
        state.refs.poster.style.visibility = 'hidden';
    }
    // The poster copy stays opaque under the fading backdrop and leaves the
    // compositor once the backdrop is fully visible (one timer, never a loop).
    function retirePoster(immediate) {
        cancelPosterRetire();
        if (!state.refs) return;
        if (immediate || state.refs.poster.style.visibility === 'hidden') { hidePoster(); return; }
        state.posterTimer = window.setTimeout(function () {
            state.posterTimer = 0;
            hidePoster();
        }, POSTER_RETIRE_MS);
    }
    function showSlot(slot) {
        var image = state.refs.images[slot];
        var alreadyShown = image.style.visibility === 'visible' && image.classList.contains('atvp-image-visible');
        state.refs.images[1 - slot].classList.remove('atvp-image-visible');
        image.style.visibility = 'visible';
        image.classList.add('atvp-image-visible');
        retirePoster(alreadyShown);
    }
    function hideSlots() {
        state.refs.images.forEach(function (image) {
            image.classList.remove('atvp-image-visible');
            image.style.visibility = 'hidden';
        });
    }
    function disconnectCard() {
        if (state.cardObserver) state.cardObserver.disconnect();
        if (state.observedCard) state.observedCard.removeEventListener('load', focusedCardChange, true);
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
        card.addEventListener('load', focusedCardChange, true);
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
        state.rowBodies = new WeakSet();
        state.rowCount = 0;
    }
    function detachHome() {
        clearFocus();
        clearCardEvents();
        cancelImage();
        cancelPosterRetire();
        disconnectCard();
        disconnectHome();
        if (state.root) state.root.classList.remove('atvp-home');
        if (state.scroll) state.scroll.classList.remove('atvp-main-scroll');
        if (state.refs) state.refs.images.forEach(function (image) {
            image.onload = image.onerror = null;
            image.removeAttribute('src');
        });
        if (state.refs && state.refs.poster) state.refs.poster.width = state.refs.poster.height = 0;
        if (state.hero && state.hero.parentNode) state.hero.parentNode.removeChild(state.hero);
        state.root = state.scroll = state.hero = state.refs = state.currentCard = null;
        state.homeActive = false;
        state.imageURL = state.loadedImageURL = state.heroSignature = '';
        state.failedImageURL = '';
        state.imageRetryAfter = 0;
        state.posterCard = null;
        state.posterURL = '';
    }
    function suspendHome() {
        if (!state.homeActive) return;
        // Lampa caches its previous slide. Preserve its decorative geometry so
        // returning cannot flash the unthemed full-size catalogue for a frame.
        state.homeActive = false;
        clearFocus();
        clearCardEvents();
        cancelImage();
        disconnectCard();
        disconnectHome();
        // Finish a pending poster hand-off now: no timer survives the slide.
        if (state.refs && state.loadedImageURL && state.loadedImageURL === state.imageURL &&
            state.refs.images[state.imageSlot].classList.contains('atvp-image-visible')) hidePoster();
        else cancelPosterRetire();
        // The next activation must re-evaluate the selected card from scratch.
        state.currentCard = null;
    }
    function createHero(root, scroll) {
        var hero = make('section', 'atvp-hero');
        hero.setAttribute('aria-hidden', 'true');
        hero.setAttribute('data-atvp-hero', 'true');
        // One reused, bounded surface copies already decoded native poster
        // pixels. It issues no URL request, CORS readback or full-size preload.
        var poster = make('canvas', 'atvp-hero__art atvp-hero__poster');
        poster.width = 640;
        poster.height = 360;
        poster.style.visibility = 'hidden';
        hero.appendChild(poster);
        var images = [make('img', 'atvp-hero__art'), make('img', 'atvp-hero__art')];
        images.forEach(function (image) {
            image.alt = '';
            image.draggable = false;
            image.decoding = 'async';
            image.style.visibility = 'hidden';
            hero.appendChild(image);
        });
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
            images: images, poster: poster, eyebrow: eyebrow, title: title, meta: meta,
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
        // 1080p/4K televisions get a sharp backdrop. It is also the size the
        // native Lampa background requests, so the browser cache shares it.
        return (window.innerWidth || 0) > 1280 ? 'w1280' : 'w780';
    }
    function artwork(data) {
        var url = '';
        var size = heroSize();
        try {
            if (data.backdrop_path && window.Lampa && Lampa.Api && Lampa.Api.img) url = Lampa.Api.img(data.backdrop_path, size);
            else if (data.background_image) url = data.background_image;
        } catch (ignore) { url = ''; }
        // Without a real backdrop the decoded native poster is the artwork:
        // never request the same poster again under another size.
        return url ? String(url).replace(/\/t\/p\/(?:original|w\d+)\/+/, '/t/p/' + size + '/') : '';
    }
    function posterSource(card) {
        var image = card.querySelector('.card__img');
        var url = image && (image.currentSrc || (image.getAttribute('src') && image.src));
        var valid = image && image.complete && image.naturalWidth >= 64 && image.naturalHeight >= 64 &&
            url && !/^(?:data:)|img_(?:load|broken)|placeholder|transparent|\.svg(?:[?#]|$)/i.test(url);
        return valid ? { image: image, url: url } : null;
    }
    function showNativePoster(card) {
        var canvas = state.refs.poster;
        var source = posterSource(card);
        cancelPosterRetire();
        if (!source) {
            canvas.classList.remove('atvp-image-visible');
            canvas.style.visibility = 'hidden';
            state.posterCard = null;
            state.posterURL = '';
            return false;
        }
        if (state.posterCard !== card || state.posterURL !== source.url) {
            canvas.classList.remove('atvp-image-visible');
            canvas.style.visibility = 'hidden';
            try {
                var context = canvas.getContext('2d');
                if (!context) return false;
                var image = source.image;
                var iw = image.naturalWidth, ih = image.naturalHeight;
                // object-fit: cover for any source proportion (portrait poster,
                // square artwork or a 16:9 wide card) without distortion.
                var scale = Math.max(canvas.width / iw, canvas.height / ih);
                var sw = Math.min(iw, canvas.width / scale);
                var sh = Math.min(ih, canvas.height / scale);
                var sx = (iw - sw) / 2;
                // Portrait key art keeps faces/titles from its upper third.
                var sy = (ih - sh) * (ih > iw * 1.1 ? 0.3 : 0.5);
                context.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
                state.posterCard = card;
                state.posterURL = source.url;
                state.stats.posterCopies++;
            } catch (ignore) {
                canvas.classList.remove('atvp-image-visible');
                canvas.style.visibility = 'hidden';
                state.posterCard = null;
                state.posterURL = '';
                return false;
            }
        }
        canvas.style.visibility = 'visible';
        canvas.classList.add('atvp-image-visible');
        return true;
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
            state.imageURL = '';
            state.imageSettled = true;
            hideSlots();
            // The poster copy is the stage; refresh it in case it decoded late.
            showNativePoster(card);
            return;
        }
        // A failed request can be retried on a later focus/load/activity event,
        // but never starts an autonomous retry or polling loop.
        if (url === state.failedImageURL && Date.now() < state.imageRetryAfter) { state.imageSettled = true; return; }
        cancelImage();
        state.imageURL = url;
        var nextSlot = 1 - state.imageSlot;
        var image = state.refs.images[nextSlot];
        var requestID = state.imageRequestID;
        state.requestedImage = image;
        image.classList.remove('atvp-image-visible');
        image.onload = function () {
            if (state.destroyed || !state.homeActive || document.hidden || !state.refs || state.imageRequestID !== requestID || state.imageURL !== url || card !== state.currentCard) return;
            image.onload = image.onerror = null;
            state.requestedImage = null;
            state.imageSlot = nextSlot;
            state.loadedImageURL = url;
            state.failedImageURL = '';
            state.imageRetryAfter = 0;
            state.imageSettled = true;
            showSlot(nextSlot);
        };
        image.onerror = function () {
            if (state.destroyed || state.imageRequestID !== requestID) return;
            image.classList.remove('atvp-image-visible');
            image.onload = image.onerror = null;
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
        if (!Array.isArray(names)) return [];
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
        if (state.currentCard !== card) state.imageSettled = false;
        state.currentCard = card;
        observeCard(card);
        // The current film's native poster fills the stage immediately while
        // its correct backdrop loads; another film's pixels never linger.
        var desiredArtwork = artwork(data);
        if (!desiredArtwork || desiredArtwork !== state.loadedImageURL) {
            hideSlots();
            showNativePoster(card);
        } else showSlot(state.imageSlot);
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
        // Metadata reacts promptly; image requests wait for deliberate dwell.
        state.imageTimer = window.setTimeout(function () { updateImage(card); }, 240);
    }
    function queueFocus(card, dirty) {
        if (state.destroyed || !state.homeActive || document.hidden || !card || !state.root || !state.root.contains(card)) return;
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
        return (node.matches && node.matches('.card,.scroll,.activity__body,.items-line')) || !!node.querySelector('.card,.scroll');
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
        state.rowBodies = new WeakSet();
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
            state.mountObserver = new MutationObserver(scheduleRefresh);
            // Direct activity additions/removals, not every descendant class.
            state.mountObserver.observe(mount, { childList: true });
        }
        if (state.activityObserver) state.activityObserver.disconnect();
        else state.activityObserver = new MutationObserver(function (records) {
            if (records.some(function (record) {
                // Presentation classes are our own writes, not navigation.
                var before = String(record.oldValue || '').replace(/\batvp-(?:home|full)\b/g, '').replace(/\s+/g, ' ').trim();
                var after = String(record.target.className || '').replace(/\batvp-(?:home|full)\b/g, '').replace(/\s+/g, ' ').trim();
                return before !== after;
            })) scheduleRefresh();
        });
        var activities = mount.querySelectorAll('.activity');
        for (var i = 0; i < activities.length; i++) state.activityObserver.observe(activities[i], { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    }
    function hookLampa() {
        var jq = jquery();
        if (jq && !state.jqueryBound) {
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
        bridge.version = 3;
        bridge.callback = activityEvent;
        bridge.lineCallback = lineEvent;
    }
    function activityEvent(event) {
        if (state.destroyed || document.hidden) return;
        // These signals run after Lampa has made the destination slide active.
        // Apply before the browser paints, not after a 160ms debounce.
        if (event && (event.type === 'start' || event.type === 'archive')) {
            cancelRefresh();
            refresh();
        } else scheduleRefresh();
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
        else { hideSlots(); showNativePoster(card); }
    }
    // Cached activities can restore a Y offset measured before the hero
    // existed. Wait for native transitions and only repair clipped focus.
    function alignRestoredRow() {
        state.alignTimer = 0;
        if (state.destroyed || !state.homeActive || document.hidden || !state.scroll) return;
        var card = state.scroll.querySelector('.card.focus');
        var line = closest(card, '.items-line');
        if (!line || !line.parentNode.classList.contains('scroll__body')) return;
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
    function refresh() {
        state.frame = 0;
        if (state.destroyed || document.hidden) return;
        window.clearTimeout(state.bootstrapTimer);
        state.bootstrapTimer = 0;
        state.stats.refreshes++;
        hookLampa();
        var active = activeActivity();
        var root = active && active.root;
        observeActivities(root);
        if (state.fullRoot && (!active || !root || active.component !== 'full' || state.fullRoot !== root)) {
            state.fullRoot.classList.remove('atvp-full');
            state.fullRoot = null;
        }
        if (active && active.component === 'full' && root && state.fullRoot !== root) {
            root.classList.add('atvp-full');
            state.fullRoot = root;
        }
        if (!active || active.component !== 'main' || !root) {
            if (state.root) {
                if (!state.root.isConnected) detachHome();
                else suspendHome();
            }
            if (!active && state.bootstrapAttempts++ < 30) state.bootstrapTimer = window.setTimeout(function () {
                state.bootstrapTimer = 0;
                scheduleRefresh();
            }, 500);
            return;
        }
        if (state.root !== root) {
            detachHome();
            state.root = root;
            observeHome(root, true);
        }
        var scroll = root.querySelector('.activity__body .scroll');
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
            clearFocus();
            cancelPaint(state.keyTimer);
            state.keyTimer = 0;
            cancelRefresh();
            cancelImage();
            disconnectCard();
            disconnectHome();
            // Settle the stage before sleeping: a half-finished poster hand-off
            // must not leave both layers (or neither) when the user returns.
            if (state.refs && state.loadedImageURL && state.refs.images[state.imageSlot].classList.contains('atvp-image-visible')) hidePoster();
            else cancelPosterRetire();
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
        cancelRefresh();
        [state.mountObserver, state.activityObserver, state.homeObserver].forEach(function (observer) { if (observer) observer.disconnect(); });
        detachHome();
        if (state.fullRoot) state.fullRoot.classList.remove('atvp-full');
        state.fullRoot = state.mount = null;
        document.removeEventListener('hover:focus', focusEvent, true);
        document.removeEventListener('hover:hover', focusEvent, true);
        document.removeEventListener('focusin', focusEvent, true);
        document.removeEventListener('keydown', remoteKey, true);
        document.removeEventListener('visibilitychange', visibilityChange);
        document.removeEventListener('DOMContentLoaded', start);
        if (state.jquery && state.jqueryBound) state.jquery(document).off('hover:focus.atvp hover:hover.atvp', '.card', focusEvent);
        state.jqueryBound = false;
        state.jquery = null;
        var bridge = window.__apple_tv_plus_activity_bridge;
        if (bridge && bridge.callback === activityEvent) bridge.callback = null;
        if (bridge && bridge.lineCallback === lineEvent) bridge.lineCallback = null;
        var style = document.getElementById(STYLE_ID);
        if (style && style.parentNode) style.parentNode.removeChild(style);
        if (document.body) document.body.classList.remove('atvp-ui');
    }
    state.destroy = destroy;
    state.refresh = scheduleRefresh;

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
        document.addEventListener('hover:focus', focusEvent, true);
        document.addEventListener('hover:hover', focusEvent, true);
        document.addEventListener('focusin', focusEvent, true);
        document.addEventListener('keydown', remoteKey, true);
        document.addEventListener('visibilitychange', visibilityChange);
        scheduleRefresh();
        console.info('AppleTVPlusUI ready', VERSION);
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();
//# sourceURL=apple_tv_plus_ui.js
