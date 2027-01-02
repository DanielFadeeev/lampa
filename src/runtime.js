/*
 * Горизонт (Horizon) theme for Lampa 1.7.3 — Android TV / low-paint edition.
 * Optional rating sources use user-provided keys. No telemetry. No Shots compatibility
 * patches PlayerPanel.render/init only for the recognized recursive wrapper.
 * DOM references: yumata/lampa-source components/full/start.js,
 * templates/full/start_new.js, templates/items/line.js,
 * interaction/items/line/module/items.js and components/full.js
 * (re-audited against Lampa 3.5.8, upstream 1930c98).
 * Rollback: disable this plugin and restart Lampa, or call its destroy() method.
 */
(function () {
    'use strict';

    var VERSION = '1.7.3';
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

    /* ATVP_COMPAT */
    var compat = window.__atvp_noshots_compat;
    var state = {
        heroEnabled: true, perfMode: null, light: false, frames: [], settings: null, storage: null,
        version: VERSION, destroyed: false, started: false,
        root: null, fullRoot: null, hero: null, scroll: null, refs: null, homeActive: false,
        currentCard: null, pendingCard: null, observedCard: null, heroSignature: '',
        resumeURL: '', imageURL: '', loadedImageURL: '', imageSlot: 0, requestedImage: null,
        imageRequestID: 0, failedImageURL: '', imageRetryAfter: 0, imageSettled: false,
        refreshTimer: 0, focusTimer: 0, imageTimer: 0, bootstrapTimer: 0, keyTimer: 0, rowTimer: 0,
        coverID: null, nextTimer: 0, nextImages: [], nav: null,
        pendingTimer: 0, warmImages: [], alignTimer: 0, frame: 0, bootstrapAttempts: 0, mount: null,
        lastActivityRoot: null, observedActivities: null,
        mountObserver: null, activityObserver: null, homeObserver: null, cardObserver: null,
        homeObserverRoot: null, homeObserverMode: '', rowBodies: nodeSet(), rowCount: 0,
        homeBootstrapTimer: 0, jqueryBound: false, jquery: null, boundCards: [], boundCardSet: nodeSet(),
        stats: { refreshes: 0, heroUpdates: 0, imageRequests: 0, rowSyncs: 0, lateCards: 0 }
    };
    window.__apple_tv_plus_ui = state;

    var css = /* ATVP_THEME_CSS */ "";

    var WORDS = {
        ru: { season: '% сезон', episode: '% серия', left: 'Осталось % мин', ends: 'до', movie: 'Фильм', tv: 'Сериал' },
        uk: { season: '% сезон', episode: '% серія', left: 'Залишилось % хв', ends: 'до', movie: 'Фільм', tv: 'Серіал' },
        be: { season: '% сезон', episode: '% серыя', left: 'Засталося % хв', ends: 'да', movie: 'Фільм', tv: 'Серыял' },
        en: { season: 'S%', episode: 'E%', left: '% min left', ends: 'ends', movie: 'Movie', tv: 'Series' }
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
        // Read-only lookup of the interface language.
        try { code = String((window.Lampa && Lampa.Storage && Lampa.Storage.get('language', 'ru')) || 'ru'); } catch (ignore) { /* default */ }
        return WORDS[code] || WORDS.en;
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
    /* ATVP_MODULE:hero */
    /* ATVP_MODULE:focus */
    /* ATVP_MODULE:settings */
    /* ATVP_MODULE:ratings */
    /* ATVP_MODULE:backdrop */
    var finishChip, finishMovie;
    function movieEnd(root, movie) {
        if (!root || root !== state.fullRoot) finishMovie = null;
        if (movie && (movie.runtime || !finishMovie || movie.id !== finishMovie.id)) finishMovie = movie;
        movie = finishMovie;
        var details = root && root.querySelector('.full-start-new__details');
        var minutes = movie && Number(movie.runtime);
        if (!details || !(minutes > 0) || movie.first_air_date || movie.original_name ||
            movie.media_type === 'tv' || movie.number_of_seasons || !isFinite(minutes)) {
            if (finishChip && finishChip.parentNode) finishChip.parentNode.removeChild(finishChip);
            finishChip = null;
            return;
        }
        var end = new Date(Date.now() + minutes * 60000);
        if (!finishChip) finishChip = make('span','atvp-finish');
        setText(finishChip,words().ends + ' ' + ('0' + end.getHours()).slice(-2) + ':' + ('0' + end.getMinutes()).slice(-2));
        if (finishChip.parentNode !== details) details.appendChild(finishChip);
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
        if (compat && compat.markControl && document.body.classList.contains('atvp-hide-shots')) compat.markControl(true);
        var fromHome = state.lastWasMain;
        // Cached row cards may still have inline visibility:hidden from the
        // native offscreen pass. Recheck only affected rows on reactivation.
        if (active && root && active.component === 'main' && !fromHome && state.root === root &&
            window.Lampa && Lampa.Layer && typeof Lampa.Layer.visible === 'function') {
            var rows = root.querySelectorAll('.items-line');
            for (var r = 0; r < rows.length; r++) {
                if (rows[r].querySelector('.card[style*="visibility: hidden"], .card[style*="visibility:hidden"]')) {
                    try { Lampa.Layer.visible(rows[r]); } catch (ignore) {}
                }
            }
        }
        state.lastWasMain = !!active && active.component === 'main';
        if (active && active.component !== 'full') state.lastActivityRoot = state.lastWasMain ? null : root;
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
            movieEnd(null);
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
        if (state.fullRoot) movieEnd(state.fullRoot,active.card);
        syncRatings(state.fullRoot, active && active.card);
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
            state.observedActivities = state.mount = null;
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
        movieEnd(null);
        clearRatings();
        resetRatingsCache();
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
        state.lastActivityRoot = state.observedActivities = state.fullRoot = state.mount = null;
        bindHeroInput(false);
        if (state.jquery && state.jqueryBound) state.jquery(document).off('hover:focus.atvp hover:hover.atvp', '.card', focusEvent);
        state.jqueryBound = false;
        state.jquery = null;
        var bridge = window.__apple_tv_plus_activity_bridge;
        if (bridge && bridge.callback === activityEvent) bridge.callback = null;
        if (bridge && bridge.fullCallback === fullUpdate) bridge.fullCallback = null;
        if (bridge && bridge.lineCallback === lineEvent) bridge.lineCallback = null;
        if (document.body) appearance(false);
        else updateNav(false);
    }
    state.destroy = destroy;
    state.refresh = scheduleRefresh;

    // Some Lampa templates set card--loaded at creation, before the
    // download. Only those need a load-time fade; other templates own it.
    function loadedPoster(event) {
        var img = event.target;
        if (!prefs.theme_enabled || !img || img.tagName !== 'IMG' || !img.animate || !img.classList.contains('card__img') ||
            !img.naturalWidth || /img_(load|broken)\.svg/.test(img.src) || document.hidden) return;
        var card = closest(img, '.card');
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
        registerSettings();
        appearance(prefs.theme_enabled);
        document.addEventListener('load', loadedPoster, true);
        document.addEventListener('visibilitychange', visibilityChange);
        scheduleRefresh();
        console.info('Horizon ready', VERSION);
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();
//# sourceURL=horizon_ui.js
