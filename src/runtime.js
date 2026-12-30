/*
 * Горизонт (Horizon) theme for Lampa 1.5.7 — Android TV / low-paint edition.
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

    var VERSION = '1.5.7';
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
            console.warn('AppleTVPlusUI: restart Lampa to apply version ' + VERSION);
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
        coverTimer: 0, pendingTimer: 0, warmImages: [], alignTimer: 0, frame: 0, bootstrapAttempts: 0, mount: null,
        mountObserver: null, activityObserver: null, homeObserver: null, cardObserver: null,
        homeObserverRoot: null, homeObserverMode: '', rowBodies: nodeSet(), rowCount: 0,
        homeBootstrapTimer: 0, jqueryBound: false, jquery: null, boundCards: [], boundCardSet: nodeSet(),
        stats: { refreshes: 0, heroUpdates: 0, imageRequests: 0, rowSyncs: 0, lateCards: 0 }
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
    function cancelImage() {
        window.clearTimeout(state.coverTimer);
        state.coverTimer = 0;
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
    function releaseFrame(image) {
        image.onload = image.onerror = null;
        image.classList.remove('atvp-image-visible');
        image.removeAttribute('src');
    }
    function clearFrames() {
        state.frames.forEach(function (entry) { releaseFrame(entry.image); });
        state.frames.length = 0;
        if (state.refs) {
            state.refs.images.forEach(releaseFrame);
            state.refs.cover.hidden = true;
            state.refs.cover.removeAttribute('src');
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
        state.refs.cover.hidden = true;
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
        cover.onerror = function () { cover.hidden = true; };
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
    function showCover(card) {
        if (!state.refs || !state.homeActive || document.hidden || card !== state.currentCard) return;
        var poster = card.querySelector('.card__img');
        var cover = state.refs.cover;
        if (!poster || !poster.naturalWidth || !poster.complete) return;
        var src = poster.currentSrc || poster.src;
        if (!src || src.indexOf('img_broken') >= 0 || (src === cover.getAttribute('src') && !cover.hidden)) return;
        cover.src = src;
        cover.hidden = false;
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
            return;
        }
        var requestID = state.imageRequestID;
        state.requestedImage = image;
        image.classList.remove('atvp-image-visible');
        var smaller = url.replace('/t/p/w1280/', '/t/p/w780/');
        state.coverTimer = window.setTimeout(function () { state.coverTimer = 0; showCover(card); }, 1100);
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
            image.removeAttribute('src');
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
            state.refs.cover.hidden = true;
            state.refs.cover.removeAttribute('src');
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
        if (restoring || !desiredArtwork || desiredArtwork === state.loadedImageURL || cachedFrame(desiredArtwork)) {
            updateImage(card);
            return;
        }
        // Metadata reacts promptly; image requests wait for deliberate dwell.
        state.imageTimer = window.setTimeout(function () { updateImage(card); }, state.light ? 400 : 240);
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
            state.mountObserver = new MutationObserver(scheduleRefresh);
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
                var before = String(record.oldValue || '').replace(/\batvp-(?:home|no-hero|full|previewing)\b/g, '').replace(/\s+/g, ' ').trim();
                var after = String(record.target.className || '').replace(/\batvp-(?:home|no-hero|full|previewing)\b/g, '').replace(/\s+/g, ' ').trim();
                return before !== after;
            })) scheduleRefresh();
        });
        var activities = mount.querySelectorAll('.activity');
        for (var i = 0; i < activities.length; i++) state.activityObserver.observe(activities[i], { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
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
    function activityEvent(event) {
        if (state.destroyed || document.hidden) return;
        // These signals run after Lampa has made the destination slide active.
        // Apply before the browser paints, not after a 160ms debounce.
        if (event && (event.type === 'start' || event.type === 'archive' || event.type === 'create' && (activeActivity() || {}).component === 'full')) {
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
                if (image.removeAttribute) image.removeAttribute('src');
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
        if (state.light && state.bridge) state.bridge.removeAttribute('src');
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
            if (unused) unused.removeAttribute('src');
            preview.parentNode.classList.remove('atvp-previewing');
            preview.parentNode.removeChild(preview);
        }
        state.preview = null;
    }
    // Paint only information the user already saw on the selected tile.
    // Native Lampa retains all access checks, buttons and request handling.
    function previewDetail(active) {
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
        var active = activeActivity();
        var root = active && active.root;
        // Activity events alone suffice when all banner work is disabled.
        // Retain the navigation fallback only for hosts without a listener API.
        if (state.heroEnabled || (active && active.component === 'full') || !window.Lampa || !Lampa.Listener || !Lampa.Listener.follow) observeActivities(root);
        else if (state.mountObserver || state.activityObserver) {
            if (state.mountObserver) state.mountObserver.disconnect();
            if (state.activityObserver) state.activityObserver.disconnect();
            state.mount = state.mountObserver = state.activityObserver = null;
        }
        if (state.fullRoot && (!active || !root || active.component !== 'full' || state.fullRoot !== root)) {
            stopWarmup();
            releaseBridge();
            // Keep the outgoing slide hidden until Lampa destroys it.
            if (!active || root === state.fullRoot) state.fullRoot.classList.remove('atvp-full');
            state.fullRoot = null;
        }
        if (active && active.component === 'full' && root && state.fullRoot !== root) {
            root.classList.add('atvp-full');
            state.fullRoot = root;
        }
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
        if (compat && compat.destroy) compat.destroy();
        stopWarmup();
        releaseBridge();
        clearPreview();
        releaseSettings();
        cancelRefresh();
        [state.mountObserver, state.activityObserver, state.homeObserver].forEach(function (observer) { if (observer) observer.disconnect(); });
        detachHome();
        var cached = document.querySelectorAll('.atvp-full');
        for (var j = 0; j < cached.length; j++) cached[j].classList.remove('atvp-full');
        state.fullRoot = state.mount = null;
        bindHeroInput(false);
        document.removeEventListener('visibilitychange', visibilityChange);
        document.removeEventListener('DOMContentLoaded', start);
        if (state.jquery && state.jqueryBound) state.jquery(document).off('hover:focus.atvp hover:hover.atvp', '.card', focusEvent);
        state.jqueryBound = false;
        state.jquery = null;
        var bridge = window.__apple_tv_plus_activity_bridge;
        if (bridge && bridge.callback === activityEvent) bridge.callback = null;
        if (bridge && bridge.fullCallback === warmDetail) bridge.fullCallback = null;
        if (bridge && bridge.lineCallback === lineEvent) bridge.lineCallback = null;
        var style = document.getElementById(STYLE_ID);
        if (style && style.parentNode) style.parentNode.removeChild(style);
        if (document.body) {
            document.body.classList.remove('atvp-ui');
            document.body.classList.remove('atvp-light');
        }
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
        document.addEventListener('visibilitychange', visibilityChange);
        scheduleRefresh();
        console.info('AppleTVPlusUI ready', VERSION);
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();
//# sourceURL=apple_tv_plus_ui.js
