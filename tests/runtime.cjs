'use strict';
// Behavioural tests: the built apple.js runs inside jsdom against a mock of the Lampa DOM.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync(path.join(__dirname, '../apple.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function setup(width) {
    const dom = new JSDOM('<!doctype html><body><div class="activitys"></div></body>', { pretendToBeVisual: true, runScripts: 'outside-only', url: 'http://localhost/' });
    const w = dom.window, d = w.document;
    w.innerWidth = width || 1920;
    let hidden = false;
    Object.defineProperty(d, 'hidden', { get: () => hidden, configurable: true });
    const requests = [];
    const pending = [];
    Object.defineProperty(w.HTMLImageElement.prototype, 'src', {
        configurable: true,
        get() { return this.getAttribute('src') || ''; },
        set(v) { this.setAttribute('src', v); if (this.classList.contains('atvp-hero__art')) { requests.push(v); pending.push(this); } }
    });
    let dimensions = [1280,720];
    const draws = [];
    w.HTMLCanvasElement.prototype.getContext = function () { return { drawImage() { draws.push([].slice.call(arguments)); } }; };
    const fields = [], storage = {};
    const activities = { current: null };
    const listeners = {};
    w.Lampa = {
        Activity: { active: () => activities.current && { component: activities.current.component, id: activities.current.id, card: activities.current.card, activity: { render: () => activities.current.el } } },
        Api: { img: (p, s) => 'https://image.tmdb.org/t/p/' + s + '/' + p, sources: { tmdb: { getGenresNameFromIds: (t, ids) => ids.map((i) => 'Жанр' + i) } } },
        Storage: { get:(k,d)=>storage[k]??d, set:(k,v)=>{storage[k]=v;} },
        SettingsApi: {addParam:f=>fields.push(f),getParam:()=>fields},
        Listener: { follow: (n, fn) => { (listeners[n] = listeners[n] || []).push(fn); } }
    };
    function activity(component, html) {
        const el = d.createElement('div'); el.className = 'activity'; el.innerHTML = html;
        d.querySelector('.activitys').appendChild(el); return el;
    }
    function card(data, opts) {
        opts = opts || {};
        const c = d.createElement('div'); c.className = 'card selector' + (opts.wide ? ' card--wide' : '');
        c.innerHTML = '<div class="card__view"><img class="card__img" src="' + (opts.src || 'https://image.tmdb.org/t/p/w300/p.jpg') + '"></div><div class="card__title">' + (data.title || data.name) + '</div>';
        const img = c.querySelector('img');
        const dim = opts.dim || [300, 450];
        Object.defineProperty(img, 'complete', { value: true });
        Object.defineProperty(img, 'naturalWidth', { value: dim[0] });
        Object.defineProperty(img, 'naturalHeight', { value: dim[1] });
        Object.defineProperty(img, 'currentSrc', { value: img.getAttribute('src') });
        c.card_data = data; return c;
    }
    function mainActivity(rows) {
        const el = activity('main', '<div class="activity__body"><div class="scroll"><div class="scroll__content"><div class="scroll__body"></div></div></div></div>');
        const body = el.querySelector('.scroll__body'); const out = [];
        rows.forEach((row) => {
            const line = d.createElement('div'); line.className = 'items-line';
            line.innerHTML = '<div class="items-line__head"><div class="items-line__title">' + row.title + '</div></div><div class="items-line__body"><div class="scroll"><div class="scroll__content"><div class="scroll__body"></div></div></div></div>';
            const cards = line.querySelector('.items-line__body .scroll__body');
            row.cards.forEach((c) => cards.appendChild(c));
            body.appendChild(line); out.push(cards);
        });
        activities.current = { component: 'main', el }; return { el, rowBodies: out };
    }
    const focus = (c) => { d.querySelectorAll('.card.focus').forEach((x) => x.classList.remove('focus')); c.classList.add('focus'); c.dispatchEvent(new w.Event('hover:focus', { bubbles: false })); };
    const setHidden = (v) => { hidden = v; d.dispatchEvent(new w.Event('visibilitychange')); };
    const load = () => w.eval(code);
    const finishImages = () => { while (pending.length) { const i = pending.shift(); if (i.onload) {
        for(const [k,v] of [['naturalWidth',dimensions[0]],['naturalHeight',dimensions[1]]])
            Object.defineProperty(i,k,{value:v,configurable:true});
        i.onload();
    } } };
    return { dom, w, d, fields, storage, setDim: v=>{dimensions=v;}, requests, draws, card, mainActivity, activity, activities, focus, setHidden, load, finishImages, listeners };
}
const movie = (n, extra) => Object.assign({ id: n, title: 'Фильм ' + n, release_date: '2024-01-01', vote_average: 7.5, backdrop_path: '/b' + n + '.jpg', overview: 'Описание ' + n, genre_ids: [1, 2] }, extra);


(async () => {
    for(const [lang,label] of [['ru','2 сезон, 5 серия · Осталось 29 мин'],['uk','2 сезон, 5 серія · Залишилось 29 хв'],
        ['be','2 сезон, 5 серыя · Засталося 29 хв'],['en','S2 E5 · 29 min left'],['fr','S2 E5 · 29 min left']]){
        const g=setup(1280);
        Object.assign(g.storage,{language:lang,online_watched_last:{abc:{season:2,episode:5}},atvp_hide_shots:true});
        g.w.Lampa.Utils={hash:()=> 'abc'};
        const series=g.card({id:3,original_name:'Series',name:'Series',timeline:{duration:3480,percent:50}});
        g.mainActivity([{title:'Test',cards:[series]}]);
        const split='<div class="menu__split"></div>';
        const group=id=>'<div class="menu__case"><ul class="menu__list"><li class="menu__item" data-action="'+id+'">'+id+'</li></ul></div>';
        g.d.body.insertAdjacentHTML('beforeend','<div class="menu">'+split+group('main')+split+group('hidden')+split+group('settings')+split+'</div>');
        g.storage.atvp_hidden_menu=['hidden'];
        let disconnects=0;
        const proto=g.w.MutationObserver.prototype, disconnect=proto.disconnect;
        proto.disconnect=function(){disconnects++;return disconnect.call(this)};
        g.load();await sleep(100);
        const ui=g.w.__apple_tv_plus_ui;
        const visible=()=>g.d.querySelectorAll('.menu__split:not(.atvp-menu-hidden)').length;
        assert.equal(visible(),1);
        const before=disconnects;
        g.w.__atvp_noshots_compat.markControl(true);
        assert.equal(disconnects,before);
        let activityDisconnects=0;
        ui.activityObserver.disconnect=function(){activityDisconnects++;disconnect.call(this)};
        ui.refresh();ui.refresh();assert.equal(activityDisconnects,0);
        assert.equal(g.d.querySelector('.atvp-remaining').textContent,label);
        if(lang==='fr'){
            g.storage.online_watched_last={};
            g.w.Lampa.Timeline={watched:()=>[{ep:5,view:{percent:40}}]};
            series.card_data.timeline={percent:40};
            g.focus(series);await sleep(100);
            assert.equal(g.d.querySelector('.atvp-remaining').textContent,'E5');
        }
        g.fields[2].onChange(false);assert.equal(visible(),4);
        ui.destroy();g.w.close();
    }
    for(const loaded of [true,false]){
        const g=setup(1280);
        const el=g.activity('category_full',''),c=g.card(movie(76),{dim:loaded?[300,450]:[0,0]});
        c.classList.add('focus');el.appendChild(c);
        const img=c.querySelector('img');

        g.activities.current={component:'category_full',el};
        g.load();await sleep(90);
        const ui=g.w.__apple_tv_plus_ui,full=g.activity('full','<div class="activity__body"></div>');
        full.classList.add('activity--load');
        g.activities.current={component:'full',el:full,id:76,card:c.card_data};
        ui.refresh();await sleep(70);
        if(loaded)assert.equal(full.querySelector('.atvp-preview__poster').src,img.src);
        else assert.ok(!full.querySelector('.atvp-preview'));
        ui.destroy();assert.equal(ui.lastActivityRoot,null);g.w.close();
    }
    for(const [language,left,end] of [['ru','Осталось 34 мин','до'],['en','34 min left','ends'],['uk','Залишилось 34 хв','до'],['be','Засталося 34 хв','да']]){
        const g=setup(1280),w=g.w;
        Object.assign(g.storage,{language,atvp_top_nav:true});
        const card=g.card(movie(1,{timeline:{duration:4080,time:2040,percent:50}}));
        g.mainActivity([{title:'Test',cards:[card]}]);
        g.d.body.insertAdjacentHTML('afterbegin','<div class="head__actions"></div>'+['main','settings','movie'].map(id=>'<div class="menu__item selector" data-action="'+id+'">'+id+'</div>').join(''));
        w.$=el=>({on(){},off(){},remove(){el.remove()}});
        w.$.fn={on:true};
        let menu;
        w.Lampa.Select={show:p=>{menu=p}};
        g.load();await sleep(100);
        const set=(key,v)=>g.fields.find(f=>f.param.name==='atvp_'+key).onChange(v);
        assert.equal(g.d.querySelector('.atvp-remaining').textContent,left);
        assert.equal(g.d.querySelector('.atvp-progress-fill').style.width,'50%');
        const row=g.d.querySelector('[data-action="movie"]');
        function check(hidden){
            assert.equal(row.matches('.selector'),!hidden);
            assert.equal(row.matches('.atvp-menu-hidden'),hidden);
            assert.equal(g.d.querySelectorAll('.atvp-nav-item').length,hidden?1:2);
        }
        set('menu_config');assert.deepEqual(Array.from(menu.items,i=>i.id),['movie']);
        const flip=()=>{
            menu.onSelect(menu.items[0]);
            assert.ok(menu.nomark && menu.items[0].selected);
        };
        flip();check(true);flip();check(false);flip();check(true);
        g.d.body.insertAdjacentHTML('beforeend','<div class="menu__item selector" data-component="anime">Anime</div>');
        set('menu_config');
        menu.onSelect(menu.items.find(i=>i.id==='anime'));
        assert.ok(g.d.querySelector('[data-component="anime"].atvp-menu-hidden:not(.selector)'));
        set('dim_backdrop',true);assert.ok(g.d.body.matches('.atvp-dim'));
        set('theme_enabled',false);assert.ok(row.matches('.selector')&&!g.d.body.matches('.atvp-dim'));
        set('theme_enabled',true);check(true);
        const el=g.activity('full','<div class="full-start-new__details"></div>');
        const data=movie(2,{runtime:90});
        g.activities.current={component:'full',el,card:data};
        w.Date.now=()=>new w.Date(2026,1,1,22,15).getTime();
        for(let i=0;i<2;i++)g.listeners.full[0]({type:'complite',data:{movie:data}});
        assert.equal(el.querySelectorAll('.atvp-finish').length,1);
        assert.equal(el.querySelector('.atvp-finish').textContent,end+' 23:45');
        w.__apple_tv_plus_ui.destroy();
        assert.ok(row.matches('.selector')&&!g.d.querySelector('.atvp-finish,.atvp-menu-hidden,.atvp-dim'));
        w.close();
    }
    for (const keys of [false,true]) {
        const g=setup(1280), calls=[];
        const el=g.activity('full','<div class="full-start-new__rate-line"><div class="rate--imdb"><div>8.5</div></div><div class="full-start__rate rate--kp"><div>8.7</div><div>KP</div></div></div>');
        el.classList.add('activity--active');
        g.activities.current={el,id:21,component:'full',card:movie(21,{imdb_id:'tt0123456'})};
        if(keys)Object.assign(g.storage,{atvp_omdb_key:'test-one',atvp_mdblist_key:'test-two'});
        const original=el.innerHTML;
        g.w.Lampa.Network={silent:(url,ok,fail)=>calls.push({url,ok,fail})};
        g.load();await sleep(80);
        assert.equal(el.innerHTML,original);
        assert.equal(calls.length,0);
        const toggle=g.fields.find(f=>f.param.name==='atvp_ratings_enabled').onChange;
        g.w.lampa_omdb_plugin_loaded=true;
        toggle(true);assert.equal(calls.length,0);assert.equal(el.innerHTML,original);
        g.w.lampa_omdb_plugin_loaded=false;
        g.w.Lampa.Plugins={get:()=>[{url:'https://example.org/kp_rating.min.js?v=2',status:'1'}]};
        toggle(true);assert.equal(calls.length,0);assert.equal(el.innerHTML,original);
        g.w.Lampa.Plugins.get=()=>[{url:'rating_filter.js'},{url:'kp_rating_extra.js'},{url:'omdb.js',status:0},{url:'apple.js?url=/ratings.js'},{url:'horizon.js'}];
        toggle(true);
        const average=()=>el.querySelector('.atvp-rating-mean').textContent;
        assert.equal(average(),'~ 8.2');
        assert.equal(el.querySelector('.atvp-rating-kp').textContent,'KP 8.7');
        assert.equal(calls.length,keys?2:0);
        if(keys){
            assert.ok(calls[0].url.startsWith('https://www.omdbapi.com/'));
            assert.ok(calls[1].url.startsWith('https://api.mdblist.com/'));
            calls[0].ok({Response:'False',Error:'Invalid API key!'});
            calls[1].fail({status:0});
            toggle(true);
            assert.equal(calls.length,2);
            const clock=g.w.Date.now;
            g.w.Date.now=()=>clock()+121000;
            toggle(true);
            assert.equal(calls.length,3);
            calls[2].fail({status:401});
            toggle(true);
            assert.equal(calls.length,3);
            g.w.Date.now=clock;
            toggle(false); calls.length=0; toggle(true);
            calls[0].ok({imdbRating:'8.0',Metascore:'75',Ratings:[{Source:'Rotten Tomatoes',Value:'90%'}]});
            calls[1].ok({ratings:[{source:'letterboxd',value:4},{source:'trakt',score:80}]});
            assert.equal(average(),'~ 8.1');
            assert.equal(el.querySelectorAll('.atvp-rating-pill').length,8);
        }
        el.insertAdjacentHTML('beforeend','<div class="omdb-mdb-yarik-rate"></div>');
        await sleep(10);
        assert.ok(!el.querySelector('.atvp-ratings'));
        el.lastChild.remove();
        toggle(true);assert.equal(calls.length,keys?2:0);
        let menu;
        g.w.Lampa.Controller={enabled:()=>({name:'settings'}),toggle:()=>{}};
        g.w.Lampa.Input={edit:(options,save)=>save('edited-key')};
        g.w.Lampa.Select={show:m=>menu=m};
        g.fields.find(f=>f.param.name==='atvp_ratings_config').onChange();
        assert.equal(menu.items.length,11);
        const item=id=>menu.items.find(i=>i.id===id);
        if(!keys){
            assert.equal(item('omdb').subtitle,'Не задан · omdbapi.com/apikey.aspx (RT, Metacritic)');
            assert.equal(item('mdblist').subtitle,'Не задан · mdblist.com/preferences (RT, MC, Letterboxd, Trakt)');
            for(const id of ['rt','mc'])assert.equal(item(id).subtitle,'Вкл. · нужен OMDB или MDBList');
            for(const id of ['letterboxd','trakt'])assert.equal(item(id).subtitle,'Вкл. · нужен MDBList');
        }
        const kp=menu.items.find(i=>i.id==='kp');
        assert.equal(kp.title,'Кинопоиск (KP)');
        menu.onSelect(kp);
        assert.ok(menu.nomark && item('kp').selected);
        assert.equal(average(),'~ 8.0');
        assert.ok(!el.querySelector('.atvp-rating-kp'));
        menu.onSelect(kp);
        assert.ok(menu.nomark && item('kp').selected);
        assert.ok(!JSON.stringify(menu.items).includes('test-one'));
        menu.onSelect(menu.items[0]);assert.ok(!el.querySelector('.atvp-rating-mean'));
        menu.onSelect(menu.items.find(i=>i.id==='omdb'));assert.equal(g.storage.atvp_omdb_key,'edited-key');
        assert.ok(!JSON.stringify(menu.items).includes('edited-key'));
        assert.equal(item('omdb').subtitle,'Задан · omdbapi.com/apikey.aspx (RT, Metacritic)');
        assert.equal(item('rt').subtitle,'Вкл.');
        if(!keys)assert.equal(item('trakt').subtitle,'Вкл. · нужен MDBList');
        const paste=(id,url)=>{
            g.w.Lampa.Input.edit=(input,save)=>{assert.ok(input.title.includes(id==='omdb'?'omdbapi.com/apikey.aspx':'mdblist.com/preferences'));
                assert.ok(input.title.includes(id==='omdb'?'a1b2c3d4':'a1b2c3d4e5f6g7h8i9j0k1l2m'));
                assert.match(input.desc,/apikey=/);assert.match(input.placeholder,/a1b2c3d4/);save(url)};
            menu.onSelect(item(id));
        };
        paste('omdb',' http://www.omdbapi.com/?i=tt123&apikey=abc%2D123&plot=full ');
        paste('mdblist','https://api.mdblist.com/?APIKEY=sample456#info');
        assert.equal(g.storage.atvp_omdb_key,'abc-123');
        assert.equal(g.storage.atvp_mdblist_key,'sample456');
        assert.equal(item('mdblist').subtitle,'Задан · mdblist.com/preferences (RT, MC, Letterboxd, Trakt)');
        assert.equal(item('trakt').subtitle,'Вкл.');
        assert.doesNotMatch(JSON.stringify(menu.items),/abc-123|sample456/);
        paste('omdb','https://www.omdbapi.com/?apikey=%zz');
        assert.equal(g.storage.atvp_omdb_key,'abc-123');
        paste('omdb','  ');
        assert.equal(g.storage.atvp_omdb_key,'');
        toggle(false);assert.equal(el.innerHTML,original);
        toggle(true);
        g.w.__apple_tv_plus_ui.destroy();
        calls.at(-1).ok({imdbRating:'10'});
        assert.equal(el.innerHTML,original);
        g.dom.window.close();
    }
    {
        const g=setup(1280), calls=[];
        const el=g.activity('full','<div class="full-start-new__rate-line"></div>');
        el.classList.add('activity--active');
        g.storage.atvp_mdblist_key='mock';
        g.storage.atvp_ratings_enabled=true;
        g.w.Lampa.Network={silent:(url,ok)=>{calls.push(url);ok({ratings:[{source:'trakt',score:90}]});}};
        const open=id=>{
            g.activities.current={el,id,component:'full',card:movie(id)};
            g.listeners.full.forEach(fn=>fn({type:'complite',object:{id},data:{movie:g.activities.current.card}}));
        };
        g.load();await sleep(80);
        for(let id=1;id<=51;id++)open(id);
        assert.equal(calls.length,51);
        open(2);assert.equal(calls.length,51);
        open(1);assert.equal(calls.length,52);
        g.fields[2].onChange(false);
        assert.ok(!el.querySelector('.atvp-ratings'));
        g.w.__apple_tv_plus_ui.destroy();g.dom.window.close();
    }
    // 1. mount: hero, eyebrow, meta, genres, w1280 on wide screens
    let t = setup(1920);
    const cards = [1, 2, 3].map((n) => t.card(movie(n)));
    const wideCard = t.card(movie(9, { backdrop_path: '', background_image:'https://example.com/poster.jpg', title: 'Широкая' }), { wide: true, dim: [1280, 720] });
    const home = t.mainActivity([{ title: 'Популярное', cards: cards }, { title: 'Новое', cards: [wideCard] }]);
    t.load(); await sleep(100); focusInit(t, cards[0]); await sleep(50);
    function focusInit(t, c) { t.focus(c); }
    let hero = t.d.querySelectorAll('.atvp-hero');
    assert.equal(hero.length, 1, 'one hero');
    const q = (s) => t.d.querySelector(s);
    assert.equal(q('.atvp-hero__eyebrow').textContent, 'Популярное');
    assert.equal(q('.atvp-hero__title').textContent, 'Фильм 1');
    assert.equal(q('.atvp-hero__rating-value').textContent, '7.5');
    assert.match(q('.atvp-hero__facts').textContent, /2024.*Фильм.*Жанр1, Жанр2/);
    assert.equal(q('.atvp-hero canvas'),null);
    assert.deepEqual(t.requests, ['https://image.tmdb.org/t/p/w1280/b1.jpg'], 'cold Hero requests w1280 before debounce on 1080p');
    t.finishImages(); await sleep(400);
    assert.equal(t.draws.length,0);
    assert.equal(Number(q('.atvp-hero__stage').style.getPropertyValue('--atvp-frame-ratio')),16/9);
    assert.ok(t.d.querySelector('.atvp-hero img.atvp-image-visible'));

    // 2. burst of 15 focus events -> one request
    const many = Array.from({ length: 15 }, (_, i) => t.card(movie(20 + i)));
    many.forEach((c) => home.rowBodies[0].appendChild(c));
    await sleep(60);
    t.requests.length = 0;
    many.forEach((c) => t.focus(c));
    await sleep(500);
    assert.equal(t.requests.length, 1, 'burst => single image request');
    assert.match(t.requests[0], /b34\.jpg$/);

    // 3. late cards in an existing row are bound (row-scoped observer)
    const late = t.card(movie(50));
    home.rowBodies[0].appendChild(late); await sleep(80);
    t.focus(late); await sleep(60);
    assert.equal(q('.atvp-hero__title').textContent, 'Фильм 50', 'late card drives the hero');
    assert.ok(t.w.__apple_tv_plus_ui.stats.lateCards >= 1);

    // 4. wide card without backdrop: gradient only, no extra request
    t.requests.length = 0; t.draws.length = 0;
    t.focus(wideCard); await sleep(350);
    assert.equal(t.requests.length, 0, 'no re-request of the poster as backdrop');
    assert.equal(q('.atvp-hero__eyebrow').textContent, 'Новое');
    assert.equal(q('.atvp-image-visible'),null);
    const portrait=t.card(movie(60));
    home.rowBodies[0].appendChild(portrait); await sleep(60);
    t.focus(portrait); await sleep(350); t.setDim([300,450]); t.finishImages();
    assert.equal(q('.atvp-image-visible'),null,'reject vertical backdrop');
    t.setDim([1280,720]);

    const broken=t.card(movie(65));
    home.rowBodies[0].appendChild(broken);
    Object.defineProperties(broken.querySelector('img'),{naturalWidth:{value:300},complete:{value:true}});
    await sleep(70); t.focus(broken); await sleep(640);
    assert.ok(q('.atvp-hero__cover').hidden,'no timed cover while waiting for a backdrop');
    const failed=t.w.__apple_tv_plus_ui.requestedImage;
    failed.onerror();
    assert.match(failed.src,/w780/);
    failed.onerror();
    const cover=q('.atvp-hero__cover');
    assert.equal(cover.hidden,false);
    assert.ok(!cover.classList.contains('atvp-image-visible'));
    const lateCover=cover.onload;
    lateCover();
    assert.ok(cover.classList.contains('atvp-image-visible'));
    t.focus(portrait); await sleep(65);
    lateCover();
    assert.equal(cover.hidden,true);
    assert.ok(!cover.hasAttribute('src')&&!cover.onload&&!cover.onerror&&!cover.classList.contains('atvp-image-visible'));
    Object.defineProperties(cover,{complete:{value:true,configurable:true},naturalWidth:{value:300,configurable:true}});
    broken.card_data.backdrop_path='';
    t.focus(broken);await sleep(80);
    assert.ok(cover.classList.contains('atvp-image-visible'),'cached fallback without load event');
    delete cover.complete;delete cover.naturalWidth;
    t.focus(portrait);await sleep(65);
    // 5. main -> full -> back; fullRoot class handling
    const full = t.activity('full', '<div class="activity__body"></div>');
    full.classList.add('activity--load');
    t.activities.current = { component: 'full', id:60, card:portrait.card_data, el: full };
    t.w.__apple_tv_plus_ui.refresh(); await sleep(60);
    assert.ok(full.classList.contains('atvp-full'));
    assert.ok(!home.el.classList.contains('atvp-hold'), 'no second screen behind detail preview');
    assert.equal(full.querySelector('.atvp-preview__title').textContent, 'Фильм 60');
    assert.equal(full.querySelector('.selector'), null);
    assert.equal(full.querySelectorAll('.atvp-preview__action').length,3);
    const warm=[];
    t.w.Lampa.Api.sources.tmdb.img=(path,size)=>'https://example.com/'+size+path;
    t.w.Image=function(){warm.push(this)};
    t.listeners.full[0]({type:'complite',object:{id:60},link:{rows:[['persons',{results:[1,2,3,4,5].map(n=>({profile_path:'/'+n+'.jpg'}))}]]}});
    await sleep(210);
    assert.equal(warm.length,2);
    warm[0].onload(); assert.equal(warm.length,3);
    full.querySelector('.atvp-preview').insertAdjacentHTML('afterbegin','<img class="atvp-preview__wide">');
    full.querySelector('.activity__body').innerHTML='<img class="full-start__background">';
    full.classList.remove('activity--load'); await sleep(60);
    assert.ok(!home.el.classList.contains('atvp-hold'));
    assert.equal(full.querySelector('.atvp-preview'),null);
    assert.ok(full.querySelector('.atvp-bridge'));
    const nativeBg=full.querySelector('.full-start__background');
    let decoded;
    nativeBg.decode=()=>new Promise(resolve=>{decoded=resolve});
    nativeBg.classList.add('loaded');
    await sleep(20);
    assert.ok(nativeBg.classList.contains('atvp-pending'));
    decoded();await sleep(20);
    assert.ok(full.querySelector('.atvp-bridge.atvp-releasing'));
    assert.equal(t.w.__apple_tv_plus_ui.pendingTimer,0);
    assert.ok(!nativeBg.classList.contains('atvp-pending'));
    await sleep(360);
    assert.equal(full.querySelector('.atvp-bridge'),null);
    cards[0].style.visibility='hidden';
    t.w.Lampa.Layer={visible:line=>{
        if(line.contains(cards[0]))cards[0].style.visibility='visible';
    }};
    t.activities.current = { component: 'main', el: home.el };
    t.w.__apple_tv_plus_ui.refresh(); await sleep(80);
    assert.equal(cards[0].style.visibility,'visible','recheck cached posters on Back');
    delete t.w.Lampa.Layer;
    assert.equal(warm[1].onload,null);assert.equal(warm[2].onerror,null);assert.equal(warm[1].src,'');assert.equal(warm.length,3);
    assert.ok(full.classList.contains('atvp-full'), 'outgoing detail keeps geometry through native fade');
    assert.equal(t.d.querySelectorAll('.atvp-hero').length, 1);
    t.activities.current = { component: 'full', el: full }; t.w.__apple_tv_plus_ui.refresh(); await sleep(40);
    t.activities.current = null; t.w.__apple_tv_plus_ui.refresh(); await sleep(40);
    assert.ok(!full.classList.contains('atvp-full'), 'atvp-full removed when no active activity');
    t.activities.current = { component: 'main', el: home.el }; t.w.__apple_tv_plus_ui.refresh(); await sleep(80);
    t.focus(cards[1]); await sleep(60);
    assert.equal(q('.atvp-hero__title').textContent, 'Фильм 2', 'hero repopulated after back');

    // 6. visibilitychange: pause and recover with a coherent stage
    t.setHidden(true); const before = t.requests.length; t.focus(cards[2]); await sleep(350);
    assert.equal(t.requests.length, before, 'hidden tab makes no requests');
    t.setHidden(false); await sleep(350);
    t.finishImages(); await sleep(450);
    const layers = Array.from(t.d.querySelectorAll('.atvp-hero img')).filter((n) => n.style.visibility === 'visible');
    assert.ok(layers.length >= 1, 'stage not empty after resume');
    assert.equal(q('.atvp-hero__title').textContent, 'Фильм 3', 'focused card still described');

    // 7. destroy + re-injection idempotence
    const api = t.w.__apple_tv_plus_ui;
    t.w.eval(code); assert.equal(t.d.querySelectorAll('#apple-tv-plus-ui-style').length, 1);
    assert.equal(t.d.querySelectorAll('.atvp-hero').length, 1, 'no duplicate hero');
    api.destroy();
    assert.equal(t.d.querySelectorAll('.atvp-hero').length, 0);
    assert.equal(t.d.querySelectorAll('#apple-tv-plus-ui-style').length, 0);
    assert.ok(!t.d.body.classList.contains('atvp-ui') && !home.el.classList.contains('atvp-home'));
    assert.equal(t.listeners.activity.length, 1);
    t.w.eval(code); await sleep(100);
    assert.equal(t.listeners.activity.length, 1, 'one native dispatcher after re-enable');
    assert.equal(t.d.querySelectorAll('.atvp-hero').length, 1);
    t.w.__apple_tv_plus_ui.destroy();

    // Standard uses w1280 regardless of CSS viewport width.
    t = setup(1000);
    const c2 = [t.card(movie(1))]; t.mainActivity([{ title: 'А', cards: c2 }]);
    t.load(); await sleep(80); t.focus(c2[0]); await sleep(350);
    assert.match(t.requests[0], /\/w1280\//);
    t.w.__apple_tv_plus_ui.destroy();
    // Rebuild a live shelf without a new Activity event.
    t = setup(1280);
    const old = t.card(movie(90)), next = t.card(movie(91, {vote_average:'8,6'}));
    const live = t.mainActivity([{title:'Live', cards:[old, next]}]);
    const row = live.rowBodies[0];
    t.load(); await sleep(120);
    old.remove(); await sleep(180);
    const ui = t.w.__apple_tv_plus_ui;
    assert.equal(ui.boundCards.length, 1);
    assert.equal(ui.currentCard, next);
    assert.equal(ui.refs.ratingValue.textContent, '8.6');
    row.replaceChildren(); await sleep(180);
    assert.equal(ui.hero, null);
    assert.equal(ui.boundCards.length, 0);
    row.appendChild(t.card(movie(92, {vote_average:99}))); await sleep(180);
    assert.equal(ui.refs.title.textContent, 'Фильм 92');
    assert.equal(ui.refs.rating.hidden, true);
    assert.equal(t.d.querySelectorAll('.atvp-hero').length, 1);
    ui.destroy();
    // A cached Lampa slide may retain an offset from before hero insertion.
    for (const clipped of [true, false]) {
        t = setup(1920);
        const selected = t.card(movie(93));
        selected.classList.add('focus');
        const page = t.mainActivity([{title:'Test', cards:[selected]}]);
        const scroll = page.el.querySelector('.scroll');
        const line = selected.closest('.items-line');
        const moves = [];
        const nativeScroll = {render:()=>scroll, immediate:node=>moves.push(node), animated:()=>false};
        t.w.Lampa.Activity.active = () => ({component:'main',activity:{render:()=>page.el,component:{scroll:nativeScroll}}});
        scroll.getBoundingClientRect = () => ({top:460, bottom:1060, height:600});
        selected.querySelector('.card__view').getBoundingClientRect = () =>
            ({top:clipped ? 300 : 520, bottom:clipped ? 600 : 820, height:300});
        t.load(); await sleep(620);
        assert.deepEqual(moves, clipped ? [line] : []);
        t.w.__apple_tv_plus_ui.destroy();
        t.dom.window.close();
    }
    t=setup(1280);
    const selected=t.card(movie(100));selected.classList.add('focus');
    t.mainActivity([{title:'Test',cards:[selected]}]);
    t.load();await sleep(350);
    const toggle=(value)=>{
        const f=t.fields[0];
        assert.equal(f.component,'interface');assert.equal(f.param.default,true);
        t.w.Lampa.Storage.set(f.param.name,value);
        f.onChange(value);
    };
    assert.equal(t.requests.length,1);
    toggle('false');t.finishImages();
    const disabled=t.w.__apple_tv_plus_ui;
    assert.equal(disabled.hero,null);assert.equal(disabled.requestedImage,null);
    assert.equal(disabled.boundCards.length,0);assert.equal(disabled.homeObserverMode,'');
    assert.equal(disabled.observedCard,null);
    for (const name of ['homeObserver','cardObserver']) assert.equal(disabled[name],null);
    assert.equal(t.listeners.line.length,1);
    for(const name of ['focusTimer','rowTimer','alignTimer','imageTimer','homeBootstrapTimer'])assert.equal(disabled[name],0);
    t.focus(selected);await sleep(330);assert.equal(t.requests.length,1);
    const mainOff=t.activities.current;
    assert.ok(disabled.mountObserver && disabled.activityObserver);
    for(const signal of [true,false]){
        const slide=t.activity('full','<div class="activity__body"><img class="full-start__background" src="/wide.jpg"></div>');
        slide.classList.add('activity--load','activity--active');
        t.activities.current={component:'full',el:slide,id:100,card:selected.card_data};
        if(signal)t.listeners.activity[0]({type:'create'});
        else await Promise.resolve();
        assert.ok(slide.classList.contains('atvp-full'));
        assert.ok(mainOff.el.classList.contains('atvp-waiting'));
        assert.equal(slide.querySelector('.atvp-preview'),null);
        if(signal){
            slide.classList.remove('activity--load');await Promise.resolve();
            assert.ok(mainOff.el.classList.contains('atvp-waiting'));
            slide.querySelector('.activity__body').insertAdjacentHTML('beforeend','<div class="full-start-new"></div>');
            await Promise.resolve();
            assert.ok(!mainOff.el.classList.contains('atvp-waiting'));
            const native=slide.querySelector('img');
            assert.equal(native.getAttribute('src'),'/wide.jpg');
            assert.ok(!native.classList.contains('atvp-pending'));
            native.classList.add('loaded');
        }
        t.activities.current=mainOff;t.listeners.activity[0]({type:'archive'});
        assert.ok(!mainOff.el.classList.contains('atvp-waiting'));
        assert.ok(!slide.classList.contains('atvp-entering'));
        assert.equal(disabled.entryHome,null);assert.equal(disabled.fullRoot,null);
        assert.equal(t.requests.length,1);slide.remove();
    }
    t.w.eval(code.replaceAll('1.7.3','1.7.4'));await sleep(100);
    assert.equal(disabled.destroyed,true);assert.equal(t.fields.length,12);
    assert.equal(t.d.querySelector('.atvp-hero'),null);
    toggle('true');await sleep(80);
    assert.equal(t.d.querySelectorAll('.atvp-hero').length,1);
    assert.equal(t.w.__apple_tv_plus_ui.currentCard,selected);
    toggle(false);toggle(true);await sleep(100);
    assert.equal(t.d.querySelectorAll('.atvp-hero').length,1);
    t.w.__apple_tv_plus_ui.destroy();assert.equal(t.fields.length,0);
    assert.equal(t.d.querySelector('.atvp-main-scroll'),null);
    for (const [platform,ua,ram,cores,light] of [
        ['webos','',8,8,true],['tizen','',8,8,true],['','Web0S',4,4,true],
        ['','Chrome/83.0',8,8,true],['android','Android Chrome/114',2,4,true],
        ['android','Android Chrome/114',4,2,true],['android','Android Chrome/114',4,4,false],
        ['apple_tv','AppleTV',4,2,false],['','Chrome/133',8,8,false]
    ]) {
        t=setup();
        t.w.Lampa.Platform={is:key=>key===platform};
        Object.defineProperties(t.w.navigator,{deviceMemory:{value:ram},hardwareConcurrency:{value:cores},userAgent:{value:ua}});
        t.load(); await sleep(50);
        const u=t.w.__apple_tv_plus_ui;
        assert.equal(u.light,light,platform+ua);
        assert.equal(t.fields[1].param.name,'atvp_perf_mode');
        assert.equal(t.fields[1].param.default,'auto');
        t.fields[1].onChange('standard');assert.equal(u.light,false);
        t.fields[1].onChange('light');assert.equal(u.light,true);
        t.fields[1].onChange('auto');assert.equal(u.light,light);
        u.destroy();t.dom.window.close();
    }
    {
        const env=setup(1920);
        const group=[1,2,3,4,5,6,7,8,9,10,11,12].map(n=>env.card(movie(n)));
        env.mainActivity([{title:'Neighbors',cards:group}]);
        env.load();await sleep(75);env.finishImages();
        const ui=env.w.__apple_tv_plus_ui;
        await sleep(205);
        assert.equal(ui.nextImages.length,2);
        const second=ui.nextImages[0];
        env.finishImages();
        assert.ok(ui.frames.some(entry=>entry.image===second));
        const count=env.requests.length;
        env.focus(group[1]);await sleep(65);
        assert.equal(ui.refs.images[ui.imageSlot],second);
        assert.equal(env.requests.length,count);
        env.focus(group[3]);await sleep(135);
        assert.ok(second.classList.contains('atvp-image-visible'));
        env.finishImages();await sleep(210);
        assert.equal(ui.nextImages.length,2);
        env.finishImages();
        assert.equal(ui.frames.length,6);
        assert.equal(ui.frames[0].image,ui.refs.images[ui.imageSlot]);
        for(const n of [3,5])assert.ok(ui.frames.some(entry=>entry.url.endsWith('b'+n+'.jpg')));
        env.focus(group[11]);await sleep(140);env.finishImages();
        env.focus(group[9]);await sleep(140);env.finishImages();await sleep(210);
        assert.ok(ui.movingLeft);
        assert.deepEqual(Array.from(ui.nextImages,img=>img.src.split('/').pop()),['b9.jpg','b8.jpg','b11.jpg']);
        env.finishImages();
        assert.equal(ui.frames.length,6);
        assert.equal(ui.frames[0].image,ui.refs.images[ui.imageSlot]);
        ui.destroy();env.dom.window.close();
    }
    t=setup(3840);
    const series=[1,2,3,4,5,6,7].map(i=>t.card(movie(i)));
    // Separate rows isolate demand LRU from adjacent prefetch.
    t.mainActivity(series.map(card=>({title:'Cache',cards:[card]})));t.load();await sleep(65);
    const u=t.w.__apple_tv_plus_ui;
    for(const n of [0,1,2,3,4,5,0,6,2]){
        t.focus(series[n]);await sleep(310);t.finishImages();
        assert.ok(u.frames.length<=6);
        assert.equal(u.refs.images[u.imageSlot],u.frames[0].image);
    }
    assert.equal(t.requests.length,7);
    assert.ok(!u.frames.some(entry=>entry.url.endsWith('b2.jpg')));
    const kept=u.frames.map(entry=>entry.image);
    t.fields[1].onChange('light');
    assert.equal(u.frames.length,0);assert.ok(kept.every(image=>!image.hasAttribute('src')));
    assert.equal(t.requests.length,7);
    await sleep(100);assert.match(t.requests[7],/w780/);t.finishImages();
    t.focus(series[3]);await sleep(470);t.finishImages();
    assert.equal(u.refs.images.filter(image=>image.hasAttribute('src')).length,1);
    const previousHome=t.activities.current, beforeBack=t.requests.length;
    const detail=t.activity('full','<div class="activity__body"><img class="full-start__background" src="/native.jpg"></div>');
    detail.classList.add('activity--load');
    let decodeCalls=0;
    const bg=detail.querySelector('img');
    bg.decode=()=>{decodeCalls++;return Promise.resolve()};
    t.activities.current={component:'full',el:detail};u.refresh();await sleep(60);
    detail.querySelector('.atvp-preview').insertAdjacentHTML('afterbegin','<img class="atvp-preview__wide" src="/hero.jpg">');
    detail.classList.remove('activity--load');await sleep(30);
    assert.equal(decodeCalls,1);
    assert.ok(bg.classList.contains('atvp-pending'));
    const oldFrame=u.bridge;
    const setSource=oldFrame.setAttribute.bind(oldFrame);
    let resets=0;
    oldFrame.onload=oldFrame.onerror=()=>assert.fail('released image callback');
    oldFrame.setAttribute=(key,value)=>{
        if(key==='src'){
            assert.equal(oldFrame.onload,null);assert.equal(oldFrame.onerror,null);
            assert.match(value,/^data:image\/gif;base64,/);resets++;
        }
        setSource(key,value);
    };
    bg.classList.add('loaded');await sleep(20);
    assert.equal(decodeCalls,1);
    assert.equal(resets,1);
    oldFrame.dispatchEvent(new t.w.Event('error'));
    assert.equal(u.bridge,null);assert.equal(u.bridgeTimer,0);
    assert.ok(!oldFrame.hasAttribute('src'));assert.equal(bg.getAttribute('src'),'/native.jpg');
    assert.ok(!bg.classList.contains('atvp-pending'));

    assert.ok(u.refs.images.every(image=>!image.hasAttribute('src')));
    t.activities.current=previousHome;u.refresh();await sleep(100);
    assert.ok(u.alignTimer);
    t.d.dispatchEvent(new t.w.KeyboardEvent('keydown',{key:'ArrowDown'}));
    assert.equal(u.alignTimer,0);
    assert.equal(t.requests.length,beforeBack+1);
    assert.equal(t.requests[beforeBack],t.requests[beforeBack-1]);
    u.destroy();t.dom.window.close();
    for(const registry of [null,undefined,{},Object.freeze([]),Object.seal([1]),'throws']){
        const g=setup(1280), api=g.w.Lampa.SettingsApi;
        let attempts=0;
        api.addParam=f=>{
            if(f.param.name==='atvp_perf_mode'){attempts++;throw Error('unsupported select')}
            g.fields.push(f);
        };
        api.getParam=()=>{
            if(registry==='throws')throw Error('unavailable');
            return Array.isArray(registry)?(Object.isFrozen(registry)?Object.freeze(g.fields):Object.seal(g.fields)):registry;
        };
        g.load();await sleep(50);
        const ui=g.w.__apple_tv_plus_ui;
        ui.refresh();await sleep(45);
        assert.equal(attempts,1);
        g.fields[0].onChange('false');assert.equal(ui.heroEnabled,false);
        ui.destroy();assert.equal(g.w.__atvp_noshots_compat,null);
        g.dom.window.close();
    }
    const g=setup(1280);
    const timer=g.w.setTimeout.bind(g.w);
    g.w.setTimeout=(fn,ms)=>timer(fn,ms===4000?70:ms);
    const stale=g.activity('full','<div class="activity__body"><img class="full-start__background"></div>');
    stale.classList.add('activity--load');
    g.activities.current={component:'full',id:42,el:stale};
    g.load();await sleep(60);
    stale.classList.remove('activity--load');await sleep(20);
    assert.ok(stale.querySelector('.atvp-pending'));
    await sleep(100);assert.equal(stale.querySelector('.atvp-pending'),null);
    g.w.__apple_tv_plus_ui.destroy();g.dom.window.close();
    for(const hero of [true,false])for(const mode of ['standard','light','auto']){
        const env=setup(1280);
        env.storage.atvp_perf_mode=mode;
        env.storage.atvp_hero_enabled=hero;
        env.mainActivity([{title:'Row',cards:[env.card(movie(1))]}]);
        const main=env.activities.current;
        env.load();await sleep(60);
        const ui=env.w.__apple_tv_plus_ui;
        assert.equal(ui.light,mode==='light');
        const slide=env.activity('full','<div class="activity__body"></div><div class="activity__loader"></div>');
        slide.classList.add('activity--load','activity--active');
        env.activities.current={component:'full',el:slide,id:1};
        env.listeners.activity[0]({type:'start'});
        assert.ok(slide.classList.contains(hero?'atvp-previewing':'atvp-entering'));
        assert.equal(env.w.getComputedStyle(slide.querySelector('.activity__loader')).display,'none');
        const timeoutCase=!hero && mode==='light';
        if(timeoutCase){
            const later=env.w.setTimeout.bind(env.w);
            env.w.setTimeout=(fn,ms)=>later(fn,ms===750?40:ms);
        }
        slide.classList.remove('activity--load');await Promise.resolve();
        if(!hero)assert.ok(ui.entryObserver);
        if(!timeoutCase)slide.querySelector('.activity__body').innerHTML='<div class="full-start-new"></div>';
        await sleep(timeoutCase?90:30);
        assert.ok(!slide.classList.contains('atvp-entering'));
        assert.ok(!ui.entryObserver&&!ui.entryTimer&&!ui.entryHome&&!ui.preview);
        const current=env.activities.current;
        const visible=()=>env.w.getComputedStyle(slide).visibility;
        for(const name of ['modal','selectbox']){
            const overlay=env.d.createElement('div');
            overlay.className=name;env.d.body.appendChild(overlay);
            env.listeners.activity[0]({type:'start'});
            assert.equal(visible(),'visible');
            overlay.remove();
        }
        const child=env.activity('torrents','');
        env.activities.current={component:'torrents',el:child};
        env.listeners.activity[0]({type:'start'});
        assert.ok(slide.matches('.atvp-full.atvp-leaving'));
        assert.equal(visible(),'hidden');
        slide.classList.remove('activity--active');
        env.activities.current=current;
        env.listeners.activity[0]({type:'archive'});
        assert.ok(!slide.classList.contains('atvp-leaving'));
        assert.equal(visible(),'hidden');
        slide.classList.add('activity--active');
        assert.equal(visible(),'visible');
        env.activities.current=main;env.listeners.activity[0]({type:'archive'});
        assert.ok(slide.matches('.atvp-full.atvp-leaving'));
        assert.equal(visible(),'hidden');
        ui.destroy();
        assert.equal(env.d.querySelector('.atvp-leaving,.atvp-full'),null);
        env.dom.window.close();
    }
    for(const [locale,label,mode] of [['ru','Графит','standard'],['en','Graphite','light'],['uk','Графіт','auto']]){
        const g=setup(1280), dict={};
        g.storage.atvp_perf_mode=mode;
        g.storage.atvp_top_nav='';
        g.storage.atvp_palette='corrupt';
        g.storage.atvp_poster_size={};
        g.storage.atvp_head_clock='bad';
        g.d.body.insertAdjacentHTML('afterbegin','<div class="head__actions"></div><div class="menu__item" data-action="main">Home</div>');
        g.w.$=el=>({on(){},off(){},remove(){el.remove()}});
        g.w.$.fn={on:true};
        if(mode==='auto') Object.defineProperty(g.w.navigator,'deviceMemory',{value:2});
        let section;
        g.w.Lampa.SettingsApi.addComponent=value=>{section=value};
        let language=locale, change;
        g.w.Lampa.Storage.listener={
            follow:(type,fn)=>{if(type==='change')change=fn},
            remove:(type,fn)=>{if(type==='change'&&fn===change)change=null}
        };
        g.w.Lampa.Lang={add:d=>Object.assign(dict,d),translate:k=>dict[k][language]};
        const rows=[1,2,3,4].map(n=>g.card(movie(n)));
        g.mainActivity(rows.map((c,i)=>({title:'Row',cards:i?[c]:[c,g.card(movie(8))]})));
        g.load();await sleep(90);g.finishImages();await sleep(700);
        const ui=g.w.__apple_tv_plus_ui;
        assert.equal(g.fields.length,12);
        const shots=g.fields.find(f=>f.param.name==='atvp_hide_shots');
        const hidden=()=>g.d.body.classList.contains('atvp-hide-shots');
        assert.equal(shots.param.default,false);
        assert.ok(!hidden());
        const originalShow=function(params,extra){assert.equal(this,g.w.Lampa.Select);assert.equal(extra,42);return params;};
        const select=g.w.Lampa.Select={show:originalShow};
        const source=Object.freeze({title:'Источник',onSelect:()=>{},items:Object.freeze([
            {title:'Торренты'},{title:'Shots',subtitle:'Смотреть нарезки'},{title:'Трейлеры'},{title:'Добавить источник'}
        ])});
        shots.onChange(true);assert.ok(hidden());
        const filtered=select.show(source,42);
        assert.notEqual(filtered,source);
        assert.equal(filtered.onSelect,source.onSelect);
        assert.deepEqual(filtered.items,[source.items[0],source.items[2],source.items[3]]);
        const button=g.d.createElement('button');button.className='shots-view-button';
        const list=g.d.createElement('div');list.className='menu__list';g.d.body.appendChild(list);
        shots.onChange(false);shots.onChange(true);
        list.innerHTML='<div class="menu__item selector"><i>⚡</i><span class="menu__text">Shots — Смотреть нарезки</span></div>';
        await sleep(10);
        assert.ok(list.firstChild.matches('.atvp-shots-control:not(.selector)'));
        list.insertAdjacentHTML('afterbegin','<div class="menu__split"></div><div class="menu__item selector" data-component="addon">Extra</div><div class="menu__split"></div><div class="menu__split"></div>');
        const splits=()=>Array.from(list.querySelectorAll('.menu__split'),n=>n.classList.contains('atvp-menu-hidden'));
        await sleep(10);
        assert.deepEqual(splits(),[true,true,true]);
        shots.onChange(false);assert.deepEqual(splits(),[true,false,true]);
        shots.onChange(true);
        const settings={title:'Скрыть Shots',name:'atvp_hide_shots'};
        assert.deepEqual(select.show({items:[settings,{button:[button]},{component:'shots'},{action:'shots'},
            {class:'view--shots'},{name:'shots_view'},{template:'shots-player'},{title:' SHOTS '}]},42).items,[settings]);
        assert.equal(select.show(filtered,42),filtered);
        shots.onChange(false);assert.ok(!hidden());
        assert.equal(select.show,originalShow);
        assert.equal(select.show(source,42),source);
        g.w.Lampa.Plugins={get:()=>[{url:'https://example.org/noshots.js?v=1',status:1}]};
        shots.onChange(true);assert.ok(!hidden());
        assert.equal(select.show(source,42),source);
        g.w.Lampa.Plugins.get=()=>[{url:'noshots.js',status:0}];
        shots.onChange(true);assert.ok(hidden());
        assert.equal(new Set(g.fields.map(f=>f.param.name)).size,12);
        assert.ok(!g.d.querySelector('.atvp-nav,.atvp-oled,.atvp-clock-off,.atvp-compact,.atvp-large'));
        assert.equal(!!ui.nextImages.length,mode==='standard');
        assert.equal(g.fields[3].param.values.graphite,label);
        g.d.body.insertAdjacentHTML('beforeend','<div data-component="atvp_horizon"><span class="settings-folder__name"></span></div><div class="settings-param" data-name="atvp_palette"><span class="settings-param__name"></span><span class="settings-param__value"></span></div>');
        g.d.body.insertAdjacentHTML('beforeend','<div class="settings-param" data-name="atvp_hide_shots"></div><div class="settings-param" data-name="atvp_ratings_enabled"></div>');
        const help=key=>g.d.querySelector('[data-name="atvp_'+key+'"] .settings-param__descr').textContent;
        for(language of ['ru','en','uk','be']){

            change({name:'language',value:language});
            assert.equal(g.d.querySelector('.settings-folder__name').textContent,dict.atvp_horizon[language]);
            assert.equal(g.d.querySelector('.settings-param__name').textContent,dict.atvp_palette[language]);
            assert.equal(g.d.querySelector('.settings-param__value').textContent,dict.atvp_graphite[language]);
            for(const {field,param} of g.fields){
                for(const text of [field.name,field.description||'ok',...Object.values(param.values||{})]){
                    assert.ok(text && !/#\{|atvp_|undefined|NaN/.test(text));
                }
            }
            assert.ok(g.fields[8].field.description && g.fields[9].field.description);
            assert.equal(g.fields[8].field.description,dict.atvp_scores[language]);
            g.w.Lampa.Plugins.get=()=>['noshots.js','avgrating.js'];
            change({name:'language'});
            assert.ok(dict.atvp_managedShots[language] && dict.atvp_managedRatings[language]);
            assert.equal(help('hide_shots'),dict.atvp_managedShots[language]);
            assert.equal(help('ratings_enabled'),dict.atvp_managedRatings[language]);
            assert.equal(g.fields[7].field.description,dict.atvp_managedShots[language]);
            assert.equal(g.fields[8].field.description,dict.atvp_managedRatings[language]);
            g.w.Lampa.Plugins.get=()=>[];
            change({name:'language'});
            assert.equal(help('hide_shots'),'');
            assert.equal(help('ratings_enabled'),dict.atvp_scores[language]);
            assert.equal(g.fields[7].field.description,'');
            assert.equal(g.fields[9].field.description,dict.atvp_sources[language]);
            for(const [i,key,hint] of [[10,'menu_config','menuHint'],[11,'dim_backdrop','dimHint']]){
                assert.ok(dict['atvp_'+hint][language]);
                assert.equal(g.fields[i].field.description,dict['atvp_'+hint][language]);
                assert.equal(g.fields[i].field.name,dict['atvp_'+key][language]);
            }
            assert.equal(section.name,dict.atvp_horizon[language]);
            assert.equal(g.fields[0].field.name,dict.atvp_hero_enabled[language]);
            assert.equal(g.fields[0].field.description,dict.atvp_summary[language]);
            assert.equal(g.fields[3].param.values.graphite,dict.atvp_graphite[language]);
        }
        for(const hero of [true,false]){
            g.fields[0].onChange(hero);
            for(const c of rows){
                g.focus(c);await sleep(45);
                assert.equal(g.d.querySelector('.card.focus'),c);
                if(hero)assert.equal(ui.currentCard,c);
            }
        }
        assert.ok(!ui.nextImages.length);
        g.fields[3].onChange('oled');g.fields[4].onChange('large');g.fields[5].onChange(false);g.fields[6].onChange(true);
        assert.ok(g.d.querySelector('.atvp-nav .selector'));
        assert.ok(g.d.body.matches('.atvp-oled') && g.d.body.matches('.atvp-large.atvp-clock-off'));
        g.fields[2].onChange(false);assert.deepEqual(splits(),[false,false,false]);assert.ok(!hidden());assert.ok(!g.d.querySelector('.atvp-ui,.atvp-home,.atvp-nav'));
        g.fields[2].onChange(true);assert.ok(g.d.body.matches('.atvp-ui.atvp-large'));
        assert.ok(hidden());
        assert.equal(select.show(source,42).items.length,3);
        ui.destroy();
        assert.equal(select.show,originalShow);
        assert.equal(select.show(source,42),source);
        assert.ok(!hidden());assert.equal(change,null);assert.ok(!g.d.querySelector('.atvp-ui,.atvp-large,.atvp-clock-off'));
        g.dom.window.close();
    }
    {
        const g=setup(1280);
        const w=g.w, listeners=new Set();
        for(const method of ['addEventListener','removeEventListener']){
            const original=w[method];
            w[method]=function(type,fn,options){
                if(type==='resize')listeners[method==='addEventListener'?'add':'delete'](fn);
                return original.call(this,type,fn,options);
            };
        }
        Object.assign(g.storage,{atvp_hero_enabled:false,atvp_top_nav:true});
        g.d.body.insertAdjacentHTML('afterbegin','<div class="head__actions"></div><div class="menu__item" data-action="main">Home</div>');
        w.$=el=>({on(){},off(){},remove(){el.remove()}});
        w.$.fn={on:true};
        g.load();await sleep(90);
        const set=(key,on)=>g.fields.find(f=>f.param.name==='atvp_'+key).onChange(on);
        assert.equal(w.__apple_tv_plus_ui.heroEnabled,false);
        for(const width of [1280,600,800,801,1280]){
            w.innerWidth=width;
            w.dispatchEvent(new w.Event('resize'));
            assert.equal(g.d.querySelector('.atvp-nav-item').matches('.selector'),width>800);
        }
        for(const key of ['top_nav','theme_enabled']){
            assert.equal(listeners.size,1);
            set(key,false);
            assert.equal(listeners.size,0);
            assert.equal(g.d.querySelector('.atvp-nav'),null);
            set(key,true);
        }
        assert.equal(listeners.size,1);
        w.__apple_tv_plus_ui.destroy();
        assert.equal(listeners.size,0);
        w.close();
    }
    {
        const g=setup(1280);
        g.storage.atvp_theme_enabled=false;
        g.storage.atvp_perf_mode='invalid';
        g.storage.atvp_palette='oled';
        g.load();
        assert.ok(!g.d.querySelector('.atvp-ui,.atvp-oled'));
        await sleep(60);
        assert.equal(g.fields[3].param.values.graphite,'Графит');
        const ui=g.w.__apple_tv_plus_ui, count=ui.stats.refreshes;
        assert.equal(ui.perfMode,'auto');
        g.fields[0].onChange(false);
        assert.equal(ui.heroEnabled,false);
        assert.equal(ui.stats.refreshes,count);
        g.fields[2].onChange(true);
        assert.ok(g.d.body.matches('.atvp-ui.atvp-oled'));
        g.fields[3].onChange('invalid');g.fields[4].onChange('invalid');
        assert.ok(!g.d.querySelector('.atvp-oled,.atvp-large,.atvp-compact'));
        ui.destroy();g.dom.window.close();
    }
    console.log('PASS profiles, LRU, cleanup, runtime behaviour');
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
