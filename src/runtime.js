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

    var css = /* ATVP_THEME_CSS */ "";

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
