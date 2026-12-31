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
                state.storage = app.Storage;
            } catch (ignore) { /* retry when Lampa is ready */ }
        }
        var api = app.SettingsApi;
        if (!api || !api.addParam || state.settings) return;
        // Older versions lack removeParam. Keep a single dispatcher per API,
        // with no references to a previous instance after destroy().
        var bridge = window.__atvp_settings;
        if (!bridge || bridge.api !== api) {
            bridge = { api: api, change: null };
            var field = {
                component: 'interface',
                param: { name: HERO_KEY, type: 'trigger', 'default': true },
                field: { name: 'Верхний баннер (Hero)', description: 'Горизонт · информация о выбранном фильме на главной' },
                onChange: function (value) {
                    // SettingsApi persists trigger values before onChange.
                    if (bridge.change) bridge.change(value);
                }
            };
            try { api.addParam(field); } catch (ignore) { return; }
            bridge.field = field;
            window.__atvp_settings = bridge;
        }
        if (!bridge.perf && !bridge.perfAttempted) {
            bridge.perfAttempted = true;
            var perf = {
                component: 'interface',
                param: { name: PERF_KEY, type: 'select', values: { auto: 'Авто', standard: 'Стандарт', light: 'Лёгкий' }, 'default': 'auto' },
                field: { name: 'Режим производительности', description: 'Горизонт · Авто подбирает качество фона и плавность переходов для устройства' },
                onChange: function (value) { if (bridge.changePerf) bridge.changePerf(value); }
            };
            try { api.addParam(perf); bridge.perf = perf; } catch (ignore) { /* Hero remains available. */ }
        }
        bridge.changePerf = changePerf;
        bridge.change = changeHero;
        state.settings = bridge;
    }
    function releaseSettings() {
        var bridge = state.settings;
        if (!bridge || bridge.change !== changeHero) return;
        bridge.change = bridge.changePerf = null;
        state.settings = state.storage = null;
        try {
            var fields = bridge.api.getParam && bridge.api.getParam('interface');
            if (Object.prototype.toString.call(fields) !== '[object Array]' ||
                (Object.isFrozen && Object.isFrozen(fields))) return;
            var index = fields.indexOf(bridge.field);
            if (index < 0) return;
            var other = bridge.perf ? fields.indexOf(bridge.perf) : -1;
            if (other >= 0) fields.splice(other, 1);
            fields.splice(fields.indexOf(bridge.field), 1);
            window.__atvp_settings = null;
        } catch (ignore) { /* Read-only registries retain the inert dispatcher. */ }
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
