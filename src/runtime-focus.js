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
        var activities = mount.querySelectorAll('.activity');
        if (state.observedActivities && activities.length === state.observedActivities.length &&
            state.observedActivities.every(function (node,i) { return node === activities[i]; })) return;
        state.observedActivities = Array.prototype.slice.call(activities);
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
        for (var i = 0; i < activities.length; i++) state.activityObserver.observe(activities[i], { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    }
