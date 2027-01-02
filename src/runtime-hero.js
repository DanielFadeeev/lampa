    function stopNext() {
        window.clearTimeout(state.nextTimer);
        state.nextTimer = 0;
        state.nextImages.forEach(resetBitmap);
        state.nextImages.length = 0;
    }
    function prepareNext(card) {
        stopNext();
        if (state.light || !state.heroEnabled || (!card.nextElementSibling && !card.previousElementSibling)) return;
        state.nextTimer = window.setTimeout(function () {
            state.nextTimer = 0;
            if (state.light || !state.heroEnabled || !state.homeActive || state.currentCard !== card ||
                document.hidden || !state.root.contains(card)) return;
            var queued = [];
            var forward = state.movingLeft ? 'previousElementSibling' : 'nextElementSibling';
            var first = card[forward];
            var behind = state.movingLeft ? card.nextElementSibling : card.previousElementSibling;
            [first, first && first[forward], behind].forEach(function (neighbor) {
                if (!neighbor || !neighbor.classList.contains('card')) return;
                var url = artwork(cardData(neighbor));
                if (!url || cachedFrame(url) || url === state.loadedImageURL || queued.indexOf(url) >= 0) return;
                queued.push(url);
                var img = make('img', 'atvp-hero__art');
                state.nextImages.push(img);
                img.decoding = 'async';
                img.fetchPriority = 'low';
                function finish(ok) {
                    var index = state.nextImages.indexOf(img);
                    if (index < 0) return;
                    state.nextImages.splice(index, 1);
                    img.onload = img.onerror = null;
                    if (ok && img.naturalHeight && img.naturalWidth > img.naturalHeight &&
                        !state.light && state.homeActive && state.currentCard === card && !cachedFrame(url)) {
                        rememberFrame(url, img, true);
                    } else resetBitmap(img);
                }
                img.onload = function () { finish(true); };
                img.onerror = function () { finish(false); };
                img.src = url;
            });
        }, 150);
    }
    function cancelImage() {
        stopNext();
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
    // The two on-screen buffers count towards the six-frame memory limit.
    function rememberFrame(url, image, prefetched) {
        if (state.light) return;
        for (var i = state.frames.length - 1; i >= 0; i--) {
            if (state.frames[i].image === image) state.frames.splice(i, 1);
        }
        // A speculative load must not displace the currently displayed frame.
        state.frames.splice(prefetched ? 1 : 0, 0, { url: url, image: image });
        if (state.frames.length > 6) releaseFrame(state.frames.pop().image);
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
        hideCover(state.refs.cover);
        var image = state.refs.images[slot];
        // CSS recomputes the fit on resize.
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
        if (!image.classList.contains('atvp-image-visible')) {
            if (!state.light) void image.offsetWidth;
            image.classList.add('atvp-image-visible');
        }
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
        var progress = make('div','atvp-progress');
        var track = make('div','time-line');
        track.appendChild(make('div','atvp-progress-fill'));
        progress.appendChild(track);
        progress.appendChild(make('span','atvp-remaining'));
        progress.hidden = true;
        [eyebrow, title, meta, overview, progress].forEach(function (node) { content.appendChild(node); });
        hero.appendChild(content);
        root.appendChild(hero);
        root.classList.add('atvp-home');
        scroll.classList.add('atvp-main-scroll');
        state.scroll = scroll;
        state.hero = hero;
        state.refs = {
            progress: progress, images: images, cover: cover, eyebrow: eyebrow, title: title, meta: meta,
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
        if (cover.complete && cover.naturalWidth && cover.onload) cover.onload();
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
        if (url === state.failedImageURL && Date.now() < state.imageRetryAfter) { hideSlots(); state.imageURL = ''; state.imageSettled = true; showCover(card); return; }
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
    function watchProgress(card, data) {
        var row = state.refs.progress;
        var t = data.timeline || card.timeline || {};
        var nativeBar = card.querySelector('.card-watched .time-line > div') || card.querySelector('.time-line > div');
        var api = window.Lampa && Lampa.Timeline;
        try {
            var hash = (nativeBar && nativeBar.parentNode.getAttribute('data-hash')) || t.hash || data.hash;
            if (!hash && data.original_title && !data.original_name && Lampa.Utils) hash = Lampa.Utils.hash(data.original_title);
            if (hash && api && api.view) {
                var saved = api.view(hash);
                if (saved && saved.percent) t = saved;
            }
        } catch (ignore) {}
        var series = isSeries(data,card);
        var episode = '', lang = words();
        if (series) {
            var last;
            try {
                var history = Lampa.Storage.get('online_watched_last','{}');
                if (typeof history === 'string') history = JSON.parse(history);
                var name = data.original_name || data.original_title || data.name;
                last = history && ((name && Lampa.Utils && Lampa.Utils.hash && history[Lampa.Utils.hash(name)]) || history[data.id]);
            } catch (ignoreHistory) {}
            if (!last || !last.episode) {
                try {
                    var list = api && api.watched && api.watched(data,true);
                    if (list && list.length) last = list[list.length - 1];
                } catch (ignoreWatched) {}
            }
            if (last) {
                var season = Number(last.season || last.season_number);
                var number = Number(last.episode || last.ep || last.episode_number);
                if (number > 0 && isFinite(number)) {
                    if (season > 0 && isFinite(season)) episode = lang.season.replace('%',season) + (lang === WORDS.en ? ' ' : ', ');
                    episode += lang.episode.replace('%',number);
                    if (!t.percent && last.view) t = last.view;
                }
            }
        }
        var duration = Number(t.duration) || (series ? 0 : Number(data.runtime) * 60);
        var percent = Number(t.percent) || (duration && t.time * 100 / duration) ||
            (nativeBar && /%$/.test(nativeBar.style.width) && parseFloat(nativeBar.style.width));
        var partial = percent > 0 && percent < 100;
        row.hidden = !partial && !episode;
        row.firstChild.hidden = !partial;
        if (row.hidden) return;
        row.firstChild.firstChild.style.width = percent + '%';
        var left = Math.ceil((duration - (Number(t.time) || duration * percent / 100)) / 60);
        var remaining = partial && left > 0 && isFinite(left) ? lang.left.replace('%',left) : '';
        setText(row.lastChild,episode + (episode && remaining ? ' · ' : '') + remaining);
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
        if (state.currentCard !== card) {
            state.movingLeft = !!(state.currentCard && state.currentCard.parentNode === card.parentNode &&
                (card.compareDocumentPosition(state.currentCard) & 4));
        }
        state.currentCard = card;
        watchProgress(card,data);
        observeCard(card);
        var desiredArtwork = artwork(data);
        if (!desiredArtwork) {
            hideSlots();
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
        state.imageTimer = window.setTimeout(function () { updateImage(card); }, state.light ? 180 : 90);
    }
