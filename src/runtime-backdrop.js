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
        if (!state.preview) return;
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
            if (state.bridge) state.bridge.classList.add('atvp-releasing');
            bg.classList.remove('atvp-pending');
            state.pendingBg = null;
            if (state.bridge && !state.light && !document.body.classList.contains('no--animation')) state.bridgeTimer = window.setTimeout(releaseBridge, 350);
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
        var previous = state.lastActivityRoot;
        var card = previous ? previous.querySelector('.card.focus') : state.currentCard;
        if (!id || !card || ((target.title || target.name) && (target.title || target.name) !== (cardData(card).title || cardData(card).name)) || String(cardData(card).id) !== String(id)) {
            var sourceRoot = previous || state.root;
            var cards = sourceRoot && id ? sourceRoot.querySelectorAll('.card') : [];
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
        } else if (previous) return;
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
