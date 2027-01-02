    var ratingNames = {mean:'~', tmdb:'TMDB', imdb:'IMDb', kp:'KP', rt:'Rotten Tomatoes', mc:'Metacritic', cub:'CUB', letterboxd:'Letterboxd', trakt:'Trakt'};
    var ratingFailures = {};
    function resetRatingsCache() {
        ratingCache = [];
        ratingFailures = {};
    }
    var ratingCache = [], ratingView = null;

    function ratingOption(id) {
        var key = id === 'omdb' || id === 'mdblist';
        var value = Lampa.Storage.get(key ? 'atvp_' + id + '_key' : 'atvp_rating_' + id, key ? '' : 'true');
        return key ? (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '') : enabled(value);
    }
    function cleanRatingKey(value) {
        value = value.trim();
        if (!value) return '';
        var match = /[?&]apikey=([^&#]*)/i.exec(value.split('#')[0]);
        if (match) {
            try { value = decodeURIComponent(match[1]).trim(); }
            catch (ignore) { return null; }
        }
        // A malformed link must not replace a working key.
        return value && !/[\s:/?&#]/.test(value) ? value : null;
    }
    function ratingMenu(tr, selected) {
        if (state.destroyed || !Lampa.Select || !Lampa.Input || !Lampa.Controller || !Lampa.Storage) return;
        var controller = Lampa.Controller.enabled().name;
        var omdb = !!ratingOption('omdb'), mdb = !!ratingOption('mdblist');
        function signup(id) {
            return id === 'omdb' ? 'omdbapi.com/apikey.aspx' : 'mdblist.com/preferences';
        }
        function subtitle(id) {
            if (id === 'omdb' || id === 'mdblist') {
                var first = id === 'omdb';
                var sources = first ? 'RT, Metacritic' : 'RT, MC, Letterboxd, Trakt';
                return tr((first ? omdb : mdb) ? 'configured' : 'unset') + ' · ' + signup(id) + ' (' + sources + ')';
            }
            var status = tr(ratingOption(id) ? 'yes' : 'no');
            if (!mdb && !omdb && (id === 'rt' || id === 'mc')) return status + ' · ' + tr('needsEither');
            if (!mdb && (id === 'letterboxd' || id === 'trakt')) return status + ' · ' + tr('needsMDB');
            return status;
        }
        var items = Object.keys(ratingNames).concat(['omdb','mdblist']).map(function (id) {
            var key = !ratingNames[id];
            var title = key ? (id === 'omdb' ? 'OMDB' : 'MDBList') + ' API Key' : (id === 'mean' || id === 'kp') ? tr(id) : ratingNames[id];
            return {id:id, title:title, selected:id === selected, subtitle:subtitle(id)};
        });
        function back() { Lampa.Controller.toggle(controller); }
        Lampa.Select.show({
            nomark:true, title:tr('ratings_config'), items:items, onBack:back,
            onSelect:function (item) {
                if (state.destroyed) return;
                var id = item.id;
                if (!items.some(function (option) { return option.id === id; })) return;
                back();
                function save(value) {
                    if (state.destroyed) return;
                    if (ratingNames[id]) Lampa.Storage.set('atvp_rating_' + id, value);
                    else if (typeof value === 'string' && (id === 'omdb' || id === 'mdblist')) {
                        var token = cleanRatingKey(value);
                        if (token === null) return ratingMenu(tr, id);
                        Lampa.Storage.set('atvp_' + id + '_key', token);
                        resetRatingsCache();
                        clearRatings();
                        refresh();
                    }
                    if (ratingView) syncRatings(ratingView.root, ratingView.movie);
                    ratingMenu(tr, id);
                }
                if (ratingNames[id]) save(!ratingOption(id));
                else {
                    var example = id === 'omdb' ? 'a1b2c3d4' : 'a1b2c3d4e5f6g7h8i9j0k1l2m';
                    Lampa.Input.edit({
                        title:item.title + ' · ' + signup(id) + ' (' + tr('example') + ' ' + example + ')',
                        desc:tr('freeKey') + ' · ' + signup(id),
                        placeholder:tr('example') + ' ' + example,
                        value:'', free:true, nosave:true, nomic:true, confirmOnly:true
                    }, save);
                }
            }
        });
    }
    function clearRatings() {
        var view = ratingView;
        ratingView = null;
        if (!view) return;
        if (view.watch) view.watch.disconnect();
        view.line.classList.remove('atvp-rated');
        if (view.box.parentNode) view.box.parentNode.removeChild(view.box);
    }
    function hasExternalRatings() {
        if (window.lampa_omdb_plugin_loaded) return true;
        try {
            var plugins = window.Lampa && Lampa.Plugins;
            return !!(plugins && plugins.get && plugins.get().some(function (p) {
                if (!p || (p.status !== undefined && Number(p.status) !== 1)) return false;
                var url = typeof p === 'string' ? p : p.url;
                return /(?:^|\/)(?:avgrating|kp_rating|cub_rating|omdb|mdblist|ratings?)(?:[._-](?:min|v?\d[\d.]*))?\.js$/i.test(String(url || '').split(/[?#]/)[0]);
            }));
        } catch (ignore) { return false; }
    }
    function externalRatings(root) {
        return hasExternalRatings() || root.querySelector('.omdb-mdb-yarik-rate');
    }
    function score(value, scale) {
        var n = parseFloat(String(value).replace(',', '.'));
        return n > 0 && n <= scale ? n * 10 / scale : 0;
    }
    function drawRatings() {
        var v = ratingView;
        if (!v || externalRatings(v.root)) return clearRatings();
        var data = v.movie, remote = v.entry, total = 0, count = 0;
        function nativeRating(id, value) {
            var node = v.line.querySelector('.rate--' + id + ' > div');
            return score(value,10) || score(node && node.textContent,10);
        }
        var native = {tmdb:nativeRating('tmdb',data.vote_average), imdb:nativeRating('imdb',data.imdb_rating),
            kp:nativeRating('kp',data.kp_rating || data.kinopoisk_rating || data.rating_kp),
            cub:nativeRating('cub',data.cub_rating || data.rating_cub)};
        var rows = [];
        Object.keys(ratingNames).forEach(function (id) {
            if (id === 'mean' || !ratingOption(id)) return;
            var n = remote.omdb[id] || remote.mdblist[id] || native[id];
            if (!n) return;
            total += n;
            count++;
            rows.push([id,n]);
        });
        if (count && ratingOption('mean')) rows.unshift(['mean',total/count]);
        var label = rows.map(function (row) { return row.join(':'); }).join('|');
        if (v.label === label) return;
        v.label = label;
        v.box.textContent = '';
        rows.forEach(function (row) {
            var id = row[0];
            var title = id === 'rt' ? 'RT' : id === 'mc' ? 'MC' : ratingNames[id];
            v.box.appendChild(make('span','atvp-rating-pill atvp-rating-' + id,title + ' ' + row[1].toFixed(1)));
        });
        v.line.classList.add('atvp-rated');
        if (count && !v.box.parentNode) v.line.insertBefore(v.box,v.line.firstChild);
        if (!count && v.box.parentNode) v.line.removeChild(v.box);
        if (v.watch) v.watch.takeRecords();
    }
    function requestScores(entry, source, url) {
        if (entry[source].sent || !Lampa.Network || !Lampa.Network.silent) return;
        var scores = entry[source];
        var failures = ratingFailures;
        var key = ratingOption(source);
        var previous = failures[source];
        if (previous && previous.key === key && previous.until > Date.now()) return;
        scores.sent = true;
        function failed(error) {
            scores.sent = false;
            var detail = error && (error.responseJSON || error);
            var auth = Number(error && error.status || error) === 401 || Number(detail && detail.code) === 401 ||
                /invalid.*key|key.*invalid|unauthori[sz]ed/i.test(detail && (detail.Error || detail.error || detail.message || detail));
            var current = failures[source];
            if (!current || current.key !== key || current.until !== Infinity || auth)
                failures[source] = {key:key, until:auth ? Infinity : Date.now() + 120000};
        }
        try {
            Lampa.Network.silent(url, function (data) {
                if (!data || data.Response === 'False' || data.error || data.Error || Number(data.status) === 401 || (source === 'mdblist' && !Array.isArray(data.ratings))) return failed(data);
                if (source === 'omdb') {
                    scores.imdb = score(data.imdbRating,10);
                    scores.mc = score(data.Metascore,100);
                    if (Array.isArray(data.Ratings)) data.Ratings.forEach(function (r) {
                        if (r && r.Source === 'Rotten Tomatoes') scores.rt = score(r.Value,100);
                    });
                } else if (Array.isArray(data.ratings)) {
                    var map = {imdb:'imdb',tomatoes:'rt',metacritic:'mc',letterboxd:'letterboxd',trakt:'trakt'};
                    data.ratings.forEach(function (r) {
                        if (!r || !Object.prototype.hasOwnProperty.call(map,r.source)) return;
                        var id = map[r.source];
                        scores[id] = score(r.score,100) || score(r.value,id === 'letterboxd' ? 5 : id === 'imdb' ? 10 : 100);
                    });
                }
                if (ratingView && ratingView.entry === entry) drawRatings();
            }, failed, false, {timeout:7000});
        } catch (ignore) { failed(); }
    }
    function syncRatings(root, movie) {
        if (state.destroyed || !prefs.theme_enabled || !prefs.ratings_enabled || !root || externalRatings(root)) return clearRatings();
        var line = root.querySelector('.full-start-new__rate-line');
        if (!line) return clearRatings();
        movie = movie || {};
        var imdb = movie.imdb_id || (movie.external_ids || {}).imdb_id;
        var type = movie.first_air_date || movie.media_type === 'tv' || (movie.name && !movie.title) ? 'show' : 'movie';
        var key = type + ':' + (movie.id || imdb);
        if (ratingView && (ratingView.line !== line || ratingView.entry.key !== key)) clearRatings();
        var entry = ratingView && ratingView.entry;
        if (!entry) {
            var now = Date.now();
            ratingCache = ratingCache.filter(function (item) { return now - item.time < 300000; });
            entry = ratingCache.filter(function (item) { return item.key === key; })[0];
            if (!entry) {
                entry = {key:key,time:now,omdb:{},mdblist:{}};
                if (movie.id || imdb) ratingCache.unshift(entry);
                if (ratingCache.length > 50) ratingCache.pop();
            }
            ratingView = {root:root,line:line,entry:entry,box:make('div','atvp-ratings'),movie:movie};
            if (window.MutationObserver) {
                var watch = ratingView.watch = new MutationObserver(drawRatings);
                if (line.parentNode) watch.observe(line.parentNode,{childList:true});
                watch.observe(line,{childList:true, subtree: true,characterData:true});
            }
        } else if (movie.imdb_id || !ratingView.movie.imdb_id) ratingView.movie = movie;
        drawRatings();
        if (!ratingView) return;
        var omdb = ratingOption('omdb'), mdb = ratingOption('mdblist');
        if (omdb && /^tt\d+$/.test(imdb)) requestScores(entry,'omdb','https://www.omdbapi.com/?i=' + imdb + '&apikey=' + encodeURIComponent(omdb));
        var path = /^tt\d+$/.test(imdb) ? 'imdb/' + type + '/' + imdb :
            /^\d+$/.test(movie.id) ? 'tmdb/' + type + '/' + movie.id : '';
        if (mdb && path) requestScores(entry,'mdblist','https://api.mdblist.com/' + path + '?apikey=' + encodeURIComponent(mdb));
    }
    function fullUpdate(event) {
        if (prefs.theme_enabled && event && event.type === 'complite' && event.data && event.data.movie) {
            var active = activeActivity();
            if (active && active.component === 'full' && (!event.object || !active.id || String(active.id) === String(event.object.id))) {
                movieEnd(active.root,event.data.movie);
                syncRatings(active.root,event.data.movie);
            }
        }
        warmDetail(event);
    }
