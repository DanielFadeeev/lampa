    var options = [
        ['hero_enabled',true], ['perf_mode','auto',['auto','standard','light']],
        ['theme_enabled',true], ['palette','graphite',['graphite','oled']],
        ['poster_size','standard',['compact','standard','large']], ['head_clock',true], ['top_nav',false], ['hide_shots',false],
        ['ratings_enabled',false], ['ratings_config',false], ['menu_config',false], ['dim_backdrop',false]
    ];
    var prefs = {theme_enabled:true,head_clock:true};
    var hiddenActions = [];
    function sidebarAction(node) {
        return node.getAttribute('data-action') || node.getAttribute('data-component');
    }
    function cleanSplits(on) {
        function visible(node) {
            return !node.hidden && node.style.display !== 'none' &&
                !node.classList.contains('atvp-menu-hidden') && !node.classList.contains('atvp-shots-control');
        }
        var groups = document.querySelectorAll('.menu__list, .menu, .menu__case');
        for (var i = 0; i < groups.length; i++) {
            var seen = false, pending = null;
            for (var node = groups[i].firstElementChild; node; node = node.nextElementSibling) {
                if (node.classList.contains('menu__split')) {
                    if (on && seen && !pending) pending = node;
                    else node.classList.toggle('atvp-menu-hidden',on);
                } else if (on && visible(node) && (node.classList.contains('menu__item') ||
                    Array.prototype.some.call(node.querySelectorAll('.menu__item'),visible))) {
                    if (pending) pending.classList.remove('atvp-menu-hidden');
                    pending = null;
                    seen = true;
                }
            }
            if (pending) pending.classList.add('atvp-menu-hidden');
        }
    }
    function sidebarItems() {
        return Array.prototype.filter.call(document.querySelectorAll('.menu__item[data-action], .menu__item[data-component]'),function (node) {
            var action = sidebarAction(node);
            return action && action !== 'main' && action !== 'settings';
        });
    }
    function applySidebar(on) {
        sidebarItems().forEach(function (node) {
            var hide = on && hiddenActions.indexOf(sidebarAction(node)) !== -1;
            if (hide && node.classList.contains('selector')) {
                node.classList.add('atvp-restore-selector');
                node.classList.remove('selector');
            } else if (!hide && !node.classList.contains('atvp-shots-control') && node.classList.contains('atvp-restore-selector')) {
                node.classList.remove('atvp-restore-selector');
                node.classList.add('selector');
            }
            node.classList.toggle('atvp-menu-hidden',hide);
        });
        cleanSplits(on);
    }
    function menuConfig(tr, selected) {
        if (state.destroyed || !Lampa.Select || !Lampa.Storage) return;
        var actions = [], items = [];
        sidebarItems().forEach(function (node) {
            var id = sidebarAction(node);
            if (actions.indexOf(id) !== -1) return;
            actions.push(id);
            items.push({id:id, title:(node.querySelector('.menu__text') || node).textContent.trim() || id,
                selected:selected === id, subtitle:tr(hiddenActions.indexOf(id) < 0 ? 'yes' : 'no')});
        });
        if (!items.length) return;
        var controller = Lampa.Controller && Lampa.Controller.enabled().name;
        function back() { if (controller) Lampa.Controller.toggle(controller); }
        Lampa.Select.show({nomark:true, title:tr('menu_config'), items:items, onBack:back, onSelect:function (item) {
            if (state.destroyed || actions.indexOf(item.id) < 0) return;
            back();
            var next = hiddenActions.slice(), index = next.indexOf(item.id);
            if (index < 0) next.push(item.id);
            else next.splice(index,1);
            Lampa.Storage.set('atvp_hidden_menu',next);
            hiddenActions = next;
            updateNav(false);
            appearance(prefs.theme_enabled);
            menuConfig(tr,item.id);
        }});
    }
    function navFocus() {
        if (!state.nav) return;
        var buttons = state.nav.children;
        for (var i = 0; i < buttons.length; i++) buttons[i].classList.toggle('selector',window.innerWidth > 800);
    }
    function updateNav(on) {
        var jq = jquery(), host = document.querySelector('.head__actions');
        if (!on && state.nav) {
            window.removeEventListener('resize', navFocus);
            if (jq) jq(state.nav).remove();
            else if (state.nav.parentNode) state.nav.parentNode.removeChild(state.nav);
            state.nav = null;
        }
        if (!on || !host || !jq || state.nav) return;
        var nav = make('div','atvp-nav');
        ['main','movie','tv'].forEach(function (action) {
            var selector = '.menu__item[data-action="' + action + '"]';
            var source = document.querySelector(selector);
            if (!source) {
                selector = '.menu__item[data-component="' + action + '"]';
                source = document.querySelector(selector);
            }
            if (!source || source.classList.contains('atvp-menu-hidden')) return;
            var button = make('div','head__action selector atvp-nav-item');
            button.textContent = (source.querySelector('.menu__text') || source).textContent.trim();
            button.setAttribute('role','button');
            button.setAttribute('aria-label',button.textContent);
            var last = 0;
            jq(button).on('hover:enter click',function () {
                var now = Date.now();
                if (now - last < 300) return;
                last = now;
                jq(selector).first().trigger('hover:enter');
            });
            nav.appendChild(button);
        });
        if (nav.firstChild) {
            host.insertBefore(nav,host.firstChild);
            state.nav = nav;
            window.addEventListener('resize', navFocus);
            navFocus();
        }
    }
    function appearance(on) {
        var body = document.body;
        body.classList.toggle('atvp-ui',on);
        body.classList.toggle('atvp-dim',!!(on && prefs.dim_backdrop));
        if (compat) compat.sidebarChanged = on ? applySidebar : null;
        applySidebar(on);
        if (state.settings && state.settings.syncHints) state.settings.syncHints();
        body.classList.toggle('atvp-light',on && !!state.light);
        body.classList.toggle('atvp-hide-shots', !!(on && prefs.hide_shots &&
            !(compat && compat.hasNoShots && compat.hasNoShots())));
        if (compat && compat.markControl) compat.markControl(body.classList.contains('atvp-hide-shots'));
        body.classList.toggle('atvp-clock-off',on && !prefs.head_clock);
        body.classList.toggle('atvp-compact',on && prefs.poster_size === 'compact');
        body.classList.toggle('atvp-large',on && prefs.poster_size === 'large');
        var style = document.getElementById(STYLE_ID);
        body.classList.toggle('atvp-oled',on && prefs.palette === 'oled');
        if (style) style.disabled = !on;
        updateNav(on && prefs.top_nav);
    }
    function preference(opt,value) {
        if (value === null || value === undefined || value === '') return opt[1];
        if (opt[2]) return opt[2].indexOf(value) < 0 ? opt[1] : value;
        return opt[1] ? enabled(value) : value === true || value === 1 || value === '1' || value === 'true';
    }
    function applyOption(key,value) {
        if (key === 'hero_enabled') {
            if (!prefs.theme_enabled) state.heroEnabled = enabled(value);
            else changeHero(value);
            return;
        }
        if (key === 'perf_mode') { changePerf(value); appearance(prefs.theme_enabled); return; }
        var opt = options.filter(function (item) { return item[0] === key; })[0];
        if (!opt) return;
        prefs[key] = preference(opt,value);
        if (key === 'ratings_enabled') {
            if (!prefs.ratings_enabled) { clearRatings(); resetRatingsCache(); }
            else if (prefs.theme_enabled) refresh();
            return;
        }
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
                var hidden = app.Storage.get('atvp_hidden_menu',[]);
                hiddenActions = Array.isArray(hidden) ? hidden.filter(function (id) {
                    return typeof id === 'string' && id !== 'main' && id !== 'settings';
                }) : [];
                state.storage = app.Storage;
                appearance(prefs.theme_enabled);
            } catch (ignore) { /* retry when Lampa is ready */ }
        }
        var api = app.SettingsApi;
        if (state.settings && state.settings.syncHints) state.settings.syncHints();
        if (!api || !api.addParam || state.settings) return;
        // Older versions lack removeParam. Keep a single dispatcher per API,
        // with no references to a previous instance after destroy().
        var bridge = window.__atvp_settings;
        if (!bridge || bridge.api !== api) {
            bridge = { api: api, fields: [], component: 'interface' };
            var lang = app.Lang;
            var hint = {menu_config:'menuHint',dim_backdrop:'dimHint',hero_enabled:'summary',perf_mode:'device',ratings_enabled:'scores',ratings_config:'sources'};
            var labels = {
                managedShots: ['Управляется плагином No Shots','Managed by the No Shots plugin','Керується плагіном No Shots','Кіруецца плагінам No Shots'],
                managedRatings: ['Найден сторонний плагин рейтингов — Horizon уступает ему место','External ratings plugin detected — Horizon defers to it','Знайдено сторонній плагін рейтингів — Horizon поступається місцем','Знойдзены іншы плагін рэйтынгаў — Horizon саступае яму месца'],
                menu_config: ['Боковое меню','Sidebar','Бічне меню','Бакавое меню'],
                menuHint: ['Выберите видимые разделы меню','Choose which menu items to show','Виберіть видимі розділи меню','Выберыце бачныя раздзелы меню'],
                dim_backdrop: ['Приглушить фон','Dim backdrops','Приглушити фон','Прыцьміць фон'],
                dimHint: ['Снижает яркость баннера и фона карточки ночью','Darken the banner and detail backdrop at night','Зменшує яскравість банера й фону картки вночі','Зніжае яркасць банера і фону карткі ўначы'],
                freeKey: ['Бесплатный ключ или ссылка с apikey=', 'Free key or link with apikey=', 'Безкоштовний ключ або посилання з apikey=', 'Бясплатны ключ або спасылка з apikey='],
                example: ['Пример','Example','Приклад','Прыклад'],
                sources: ['Выберите источники и вставьте бесплатный ключ OMDb или MDBList','Choose sources and paste a free OMDb or MDBList key','Виберіть джерела та вставте безкоштовний ключ OMDb або MDBList','Выберыце крыніцы і ўстаўце бясплатны ключ OMDb або MDBList'],
                scores: ['TMDB, IMDb, KP и CUB доступны сразу. Для RT, MC, Letterboxd и Trakt добавьте бесплатные ключи ниже','TMDB, IMDb, KP and CUB work immediately. Add free keys below for RT, MC, Letterboxd and Trakt','TMDB, IMDb, KP і CUB доступні одразу. Для RT, MC, Letterboxd і Trakt додайте безкоштовні ключі нижче','TMDB, IMDb, KP і CUB даступныя адразу. Для RT, MC, Letterboxd і Trakt дадайце бясплатныя ключы ніжэй'],
                horizon: ['Горизонт','Horizon','Горизонт','Гарызонт'],
                hero_enabled: ['Верхний баннер (Hero)','Top banner (Hero)','Верхній банер (Hero)','Верхні банер (Hero)'],
                summary: ['Информация о выбранном фильме на главной','Selected title on the home screen','Інформація про вибраний фільм на головній','Звесткі пра выбраны фільм на галоўнай'],
                perf_mode: ['Режим производительности','Performance mode','Режим продуктивності','Рэжым прадукцыйнасці'],
                device: ['Авто подбирает качество фона для устройства','Auto adjusts artwork quality for your device','Авто добирає якість фону для пристрою','Аўтаматычны выбар якасці фону для прылады'],
                theme_enabled: ['Включить тему','Enable theme','Увімкнути тему','Уключыць тэму'],
                palette: ['Палитра','Palette','Палітра','Палітра'],
                poster_size: ['Размер постеров','Poster size','Розмір постерів','Памер постараў'],
                head_clock: ['Часы в шапке','Header clock','Годинник у шапці','Гадзіннік у шапцы'],
                ratings_enabled: ['Расширенные рейтинги','Extended ratings','Розширені рейтинги','Пашыраныя рэйтынгі'],
                ratings_config: ['Источники и ключи рейтингов','Rating sources and keys','Джерела та ключі рейтингів','Крыніцы і ключы рэйтынгаў'],
                kp: ['Кинопоиск (KP)','Kinopoisk (KP)','Кінопошук (KP)','Кінапошук (KP)'],
                mean: ['Средний балл (~)','Average (~)','Середній бал (~)','Сярэдні бал (~)'],
                needsEither: ['нужен OMDB или MDBList','requires OMDB or MDBList','потрібен OMDB або MDBList','патрэбны OMDB або MDBList'],
                needsMDB: ['нужен MDBList','requires MDBList','потрібен MDBList','патрэбны MDBList'],
                configured: ['Задан','Set','Задано','Зададзены'], unset: ['Не задан','Not set','Не задано','Не зададзены'],
                yes: ['Вкл.','On','Увімк.','Укл.'], no: ['Выкл.','Off','Вимк.','Выкл.'],
                hide_shots: ['Скрыть Shots','Hide Shots','Приховати Shots','Схаваць Shots'],
                top_nav: ['Верхняя навигация','Top navigation','Верхня навігація','Верхняя навігацыя'],
                graphite: ['Графит','Graphite','Графіт','Графіт'], oled: ['Чёрный OLED','OLED black','Чорний OLED','Чорны OLED'],
                auto: ['Авто','Auto','Авто','Аўта'], light: ['Лёгкий','Light','Легкий','Лёгкі'],
                standard: ['Стандарт','Standard','Стандарт','Стандарт'], compact: ['Компактный','Compact','Компактний','Кампактны'],
                large: ['Крупный','Large','Великий','Вялікі']
            };
            var dict = {};
            Object.keys(labels).forEach(function (key) {
                var a = labels[key];
                dict['atvp_' + key] = { ru: a[0], en: a[1], uk: a[2], be: a[3] };
            });
            try { if (lang && lang.add) lang.add(dict); } catch (ignore) {}
            var tr = function (key) {
                var id = 'atvp_' + key;
                try {
                    var text = lang && lang.translate && lang.translate(id);
                    if (typeof text === 'string' && text && !/(#\{|atvp_|undefined|NaN)/.test(text)) return text;
                } catch (ignore) {}
                return labels[key][0];
            };
            if (api.addComponent) {
                try {
                    bridge.section = {component:'atvp_horizon',name:tr('horizon'),icon:'<svg viewBox="0 0 32 32"><path fill="none" stroke="currentColor" stroke-width="3" d="M3 21h26M7 17a9 9 0 0 1 18 0"/></svg>'};
                    api.addComponent(bridge.section);
                    bridge.component = 'atvp_horizon';
                } catch (ignore) {}
            }
            function renderHint(item, row) {
                row = row || document.querySelector('.settings-param[data-name="' + item.param.name + '"]');
                if (!row) return;
                var text = item.field.description || '';
                var node = row.querySelector('.settings-param__descr');
                if (!node && text) {
                    node = make('div','settings-param__descr');
                    row.appendChild(node);
                }
                if (node) {
                    setText(node,text);
                    node.hidden = !text;
                }
            }
            var lastHints;
            bridge.syncHints = function () {
                var shots = !!(compat && compat.hasNoShots && compat.hasNoShots());
                var external = hasExternalRatings();
                var signature = String(shots) + external;
                if (signature === lastHints) return;
                lastHints = signature;
                hint.hide_shots = shots ? 'managedShots' : '';
                hint.ratings_enabled = external ? 'managedRatings' : 'scores';
                bridge.fields.forEach(function (field) {
                    var key = field.param.name.slice(5);
                    if (key === 'hide_shots' || key === 'ratings_enabled') {
                        field.field.description = hint[key] ? tr(hint[key]) : '';
                        renderHint(field);
                    }
                });
            };
            bridge.syncHints();
            options.forEach(function (opt) {
                var key = opt[0], param = {name:'atvp_' + key, type:opt[2] ? 'select' : 'trigger', 'default':opt[1]};
                if (key === 'ratings_config' || key === 'menu_config') param.type = 'button';
                if (opt[2]) {
                    param.values = {};
                    opt[2].forEach(function (v) { param.values[v] = tr(v); });
                }
                var item = {component:bridge.component,param:param,field:{name:tr(key)},onChange:function (v) {
                    if (!bridge.apply) return;
                    if (key === 'menu_config') bridge.sidebar(tr);
                    else if (key === 'ratings_config') bridge.menu(tr);
                    else bridge.apply(key,v);
                }};
                if (hint[key] || key === 'hide_shots') item.field.description = hint[key] ? tr(hint[key]) : '';
                try { api.addParam(item); bridge.fields.push(item); } catch (ignore) {}
            });
            bridge.translate = function (event) {
                bridge.syncHints();
                if (!event || event.name !== 'language') return;
                if (bridge.section) {
                    bridge.section.name = tr('horizon');
                    var title = document.querySelector('[data-component="atvp_horizon"] .settings-folder__name');
                    if (title) title.textContent = bridge.section.name;
                }
                bridge.fields.forEach(function (item) {
                    var param = item.param;
                    var key = param.name.slice(5);
                    item.field.name = tr(key);
                    if (item.field.description) item.field.description = tr(hint[key]);
                    if (param.values) Object.keys(param.values).forEach(function (v) { param.values[v] = tr(v); });
                    var row = document.querySelector('.settings-param[data-name="' + param.name + '"]');
                    if (!row) return;
                    var name = row.querySelector('.settings-param__name');
                    renderHint(item,row);
                    if (name) name.textContent = item.field.name;
                    if (param.values) {
                        var value = row.querySelector('.settings-param__value');
                        var selected = key === 'perf_mode' ? state.perfMode : prefs[key];
                        if (value) value.textContent = param.values[selected] || param.values[param['default']];
                    }
                });
            };
            window.__atvp_settings = bridge;
        }
        var listener = app.Storage && app.Storage.listener;
        if (listener && listener.follow && listener.remove && bridge.translate) {
            try {
                listener.follow('change',bridge.translate);
                bridge.listener = listener;
            } catch (ignore) {}
        }
        bridge.sidebar = menuConfig;
        bridge.menu = ratingMenu;
        bridge.apply = applyOption;
        state.settings = bridge;
    }
    function releaseSettings() {
        var bridge = state.settings;
        if (!bridge || bridge.apply !== applyOption) return;
        bridge.sidebar = bridge.menu = bridge.apply = null;
        if (bridge.listener) {
            try { bridge.listener.remove('change',bridge.translate); } catch (ignore) {}
            bridge.listener = null;
        }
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
        if (hiddenActions.length) applySidebar(true);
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
        bridge.fullCallback = fullUpdate;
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
