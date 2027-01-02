'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {PNG}=require('playwright-core/lib/utilsBundle');
async function checkSeam(page,y,width) {
 const img=PNG.sync.read(await page.screenshot({clip:{x:0,y:Math.floor(y)-2,width,height:5}}));
 for(let x=0;x<img.data.length;x+=4){
  const rgb=[...img.data.subarray(x,x+3)];
  assert.ok(rgb.every((n,k)=>Math.abs(n-[7,8,11][k])<=2),'seam '+rgb+' at '+x/4);
 }
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try {
  const page=await browser.newPage(), errors=[];
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  page.on('pageerror',e=>errors.push(e.message));
  for(const [width,height] of [[390,844],[768,1024],[789,600],[790,600],[800,600],[1366,768],[3440,1440],[960,540],[1280,720],[1920,1080],[2560,1080],[3840,2160]]){
   await page.setViewportSize({width,height});
   await page.goto('about:blank');
   await page.setContent(`<style>
    body{margin:0}.head{position:fixed;top:0}.activity{position:relative;height:calc(100vh - 2.75em)}
    .head__body{display:flex;align-items:center}
    .head__logo-cap{position:absolute;top:-.32em;left:-.12em;width:2.25em;height:.9em}
    .card{height:10em}.full-start__button{display:flex;padding:.35em 1em}
   </style><div class="head"><div class="head__body"><div class="head__logo-icon"><img alt="Lampa" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' id='logo-icon' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='16'/%3E%3C/svg%3E"></div><div class="head__title">Главная - CUB</div></div></div><div class="wrap__content"><div class="activitys">
    <div class="activity activity--active"><div class="activity__body"><div><div class="scroll"><div class="scroll__content">
    <div class="scroll__body"><div class="items-line items-line--type-default"><div class="items-line__title">Выбор недели</div>
    <div class="scroll__body"><div class="card focus"></div></div></div></div></div></div></div></div></div>
    </div></div>`);
   await page.evaluate(()=>{
    const root=document.querySelector('.activity');
    document.querySelector('.card').card_data={timeline:{percent:50,duration:3600},title:'Приключения на краю Вселенной '.repeat(6),overview:'Далеко за горизонтом '.repeat(22),genres:['Фантастика'.repeat(24)],vote_average:8.2};
    window.active={component:'main',activity:{render:()=>root}};
    window.Lampa={Activity:{active:()=>window.active},Storage:{get:(k,d)=>d},SettingsApi:{addParam:f=>{if(f.param.name==="atvp_hero_enabled")window.field=f;else if(f.param.name==="atvp_perf_mode")window.perf=f;else (window.opts=window.opts||{})[f.param.name]=f}}};
   });
   await page.addScriptTag({path:'apple.js'});
   await page.waitForFunction(()=>document.querySelector('.atvp-hero__title')?.textContent);
   assert.equal(await page.locator('.head__logo-icon img').evaluate(el=>getComputedStyle(el).opacity),'1');
   const checkHeader=()=>page.evaluate(()=>{
    const icon=document.querySelector('.head__logo-icon'),img=icon.querySelector('img');
    const box=el=>el.getBoundingClientRect(),head=box(document.querySelector('.head'));
    const title=box(document.querySelector('.head__title')),logo=box(img);
    if(!img.naturalWidth || getComputedStyle(icon).overflow!=='visible' ||
       getComputedStyle(icon,'::after').content!=='none' || !logo.width ||
       Math.abs(logo.top+logo.bottom-head.top-head.bottom)>.2 || logo.right>=title.left) return false;
    icon.insertAdjacentHTML('beforeend','<svg class="head__logo-cap" viewBox="0 0 50 20"><path d="M0 20L25 0L50 20Z"/></svg>');
    const cap=icon.lastChild,hat=box(cap);
    const ok=hat.top<logo.top && hat.top>=head.top && hat.right<title.left &&
      hat.bottom<=head.bottom && box(img).left===logo.left &&
      box(document.querySelector('.head__title')).left===title.left;
    cap.remove();
    return ok;
   });
   for(const scale of [.9,1,1.05,1.3]){
    const d=await page.evaluate(font=>{
     document.body.style.fontSize=font+'px';
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const hero=box('.atvp-hero'), head=box('.head'), list=box('.atvp-main-scroll');
     const lines=['eyebrow','title','meta','overview'].map(k=>box('.atvp-hero__'+k));
     return {head:head.bottom,top:hero.top,end:hero.bottom,first:lines[0].top,last:box('.atvp-progress').bottom,
      list:list.top,card:box('.card').top,ordered:lines.every((b,i)=>b.height>0&&(!i||b.top>=lines[i-1].bottom-.1)),
      rating:box('.atvp-hero__rating').bottom<=lines[2].bottom+.1,
      text:lines.every(b=>b.left>=innerWidth*.03&&b.right<=innerWidth*.97)};
    },Math.max(width/84.17*scale,10.6));
    const info=JSON.stringify({width,height,scale,...d});
    assert.ok(await checkHeader(),'seasonal logo geometry');
    assert.ok(d.top>=d.head-.1&&d.first>=d.top+height*.025&&d.last<=d.end-height*.03,info);
    assert.ok(d.ordered&&d.text&&d.rating&&Math.abs(d.end-d.list)<.1&&d.card>=d.end,info);
   }
   const fits=await page.evaluate(()=>{
    const stage=document.querySelector('.atvp-hero__stage');
    const hero=stage.parentNode.getBoundingClientRect();
    const art=stage.querySelector('img');
    return [4/3,16/9,2.39,3.6].every(ratio=>{
     stage.style.setProperty('--atvp-frame-ratio',ratio);
     const frame=art.getBoundingClientRect();
     return getComputedStyle(art).objectFit==='cover'&&Math.abs(frame.width-frame.height*ratio)<.15&&
      frame.top>=hero.top-.1&&frame.bottom<=hero.bottom+.1&&frame.left>=hero.left-.1&&frame.right<=hero.right+.1&&
      Math.abs(frame.width-Math.min(hero.width,hero.height*.88*ratio))<.15;
    });
   });
   assert.ok(fits,'frame fit '+width+'x'+height);
   if(width===1280||width===1920){
    const seam=await page.evaluate(()=>{
     document.querySelector('.activity__body').style.background='#b54c03';
     document.querySelector('.atvp-hero').style.background='#b54c03';
     return document.querySelector('.atvp-hero').getBoundingClientRect().bottom;
    });
    for(const mode of ['light','standard','auto']){
     const result=await page.evaluate(mode=>{
      window.perf.onChange(mode);
      return [window.__apple_tv_plus_ui.perfMode,document.body.classList.contains('atvp-light')];
     },mode);
     assert.equal(result[0],mode);
     if(mode!=='auto')assert.equal(result[1],mode==='light');
     await checkSeam(page,seam,width);
    }
   }
   if(width===1280 || width===1920){
    await page.evaluate(()=>{
     const card=document.querySelector('.card');
     // Model hosts where card--loaded changes opacity after the download.
     const native=document.createElement('style');
     native.textContent='.card:not(.card--loaded) .card__img{opacity:.08}';
     document.head.appendChild(native);
     card.innerHTML='<div class="card__view"><img class="card__img"></div>';
    });
    for(const hero of [true,false])for(const mode of ['auto','standard','light']){
     await page.evaluate(({hero,mode})=>{
      window.field.onChange(hero);
      window.perf.onChange(mode);
      window.opts.atvp_palette.onChange('oled');
      window.opts.atvp_dim_backdrop.onChange(true);
      if(!document.body.matches('.atvp-dim.atvp-oled'))throw Error('OLED dimmer');
      if(hero){
       const sample=document.createElement('div');
       sample.className='atvp-hero__art atvp-image-visible';
       document.querySelector('.atvp-hero').appendChild(sample);
       if(getComputedStyle(sample).opacity!=='0.54')throw Error('Hero dim');
       sample.remove();
      }
      window.opts.atvp_dim_backdrop.onChange(false);
      window.opts.atvp_palette.onChange('graphite');
     },{hero,mode});
     const fade=await page.evaluate(async()=>{
      const card=document.querySelector('.card'),img=card.querySelector('img');
      const start=Number(getComputedStyle(img).opacity);
      card.classList.add('card--loaded');
      getComputedStyle(img).opacity;
      const anim=img.getAnimations().find(a=>a.transitionProperty==='opacity');
      if(!anim)return false;
      anim.pause();anim.currentTime=100;
      const mid=Number(getComputedStyle(img).opacity);
      anim.finish();
      img.src=document.querySelector('.head__logo-icon img').src;
      await img.decode();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const early=img.getAnimations().find(a=>!a.transitionProperty);
      if(!early)return false;
      early.finish();
      return start<mid&&mid<1&&getComputedStyle(img).transform==='none';
     });
     assert.ok(fade,'poster opacity midpoint '+hero+' '+mode);
     for(const pref of ['normal','native','reduce']){
      await page.emulateMedia({reducedMotion:pref==='reduce'?'reduce':'no-preference'});
      const styles=await page.evaluate(pref=>{
       document.body.classList.toggle('no--animation',pref==='native');
       return Array.from(document.querySelectorAll('.card__img,.atvp-hero__art,.atvp-hero__cover'),el=>{
        const c=getComputedStyle(el);
        return [c.transitionProperty,c.transitionDuration,c.transform,el.matches('body.atvp-light .atvp-hero__art,body.atvp-light .atvp-hero__cover')];
       });
      },pref);
      assert.equal(styles.length,hero?4:1);
      for(const [prop,duration,transform,lightHero] of styles){
       assert.equal(transform,'none');
       if(pref==='normal'&&!lightHero){assert.equal(prop,'opacity');assert.ok(parseFloat(duration)>0)}
       else assert.equal(duration,'0s');
      }
     }
     await page.evaluate(()=>{
      document.querySelector('.card').classList.remove('card--loaded');
      getComputedStyle(document.querySelector('.card__img')).opacity;
     });
     await page.emulateMedia({reducedMotion:'no-preference'});
    }
    await page.evaluate(()=>{window.perf.onChange('auto');window.field.onChange(true)});
   }
   if([390,1280,1920].includes(width))await page.evaluate(()=>{
    const set=(key,v)=>window.opts['atvp_'+key].onChange(v);
    const card=document.querySelector('.card'),line=card.closest('.items-line');
    if(!card.querySelector('img'))card.innerHTML='<div class="card__view"><img class="card__img"></div>';
    document.querySelector('.head__body').insertAdjacentHTML('beforeend','<div class="head__actions"></div><div class="head__time">12:00</div>');
    document.body.insertAdjacentHTML('beforeend','<div class="menu__item" data-action="main">Home</div>');
    let actions=0;
    const jq=el=>({
     on(types,fn){for(const type of types.split(' '))el.addEventListener(type,fn)},
     off(){},remove(){el.remove()},data(){},first(){return this},
     trigger(){actions++}
    });
    jq.fn={on:true};
    const copy=line.cloneNode(true);
    copy.querySelector('.card').classList.remove('focus');
    line.parentNode.appendChild(copy);
    for(const palette of ['graphite','oled']){
     set('palette',palette);
     if(palette==='oled'){
      for(const cls of ['menu','settings__content','selectbox__content','modal__content','context-menu','card__vote','card__quality','card__type']){
       const surface=document.createElement('div');surface.className=cls;document.body.appendChild(surface);
       if(getComputedStyle(surface).backgroundColor!=='rgb(10, 10, 12)')throw Error(cls);
       surface.remove();
      }
     }
     for(const hero of [true,false]){
     window.field.onChange(hero);
     if(!!document.querySelector('.atvp-hero')!==hero)throw Error('Hero state');
     const widths={};
     for(const size of ['large','compact','standard']){
      set('poster_size',size);
      widths[size]=card.offsetWidth;
      card.classList.remove('focus');
      const next=copy.querySelector('.card');
      next.classList.add('focus');
      next.dispatchEvent(new Event('hover:focus'));
      if(!next.offsetWidth || !next.matches('.focus') || getComputedStyle(next.querySelector('img')).visibility==='hidden')throw Error('row 2');
      next.classList.remove('focus');card.classList.add('focus');
     }
     if(!(widths.compact<widths.standard&&widths.standard<widths.large))throw Error('Poster widths '+innerWidth+' '+hero+' '+JSON.stringify(widths));
    }
    const clock=document.querySelector('.head__time');
    const shots=document.createElement('button');
    shots.className='shots-view-button player-panel';
    shots.innerHTML='<span data-controller="player_panel"><svg><circle fill="#FF0707"/></svg></span>';
    document.body.appendChild(shots);
    set('hide_shots',true);
    if(!shots.querySelector('.atvp-shots-control') || getComputedStyle(shots).display!=='none')throw Error('Shots visible');
    set('hide_shots',false);
    if(shots.querySelector('.atvp-shots-control') || getComputedStyle(shots).display==='none')throw Error('Shots not restored');
    shots.remove();
    set('head_clock',true);
    if(!clock.offsetWidth)throw Error('Clock missing');
    window.$=jq;
    set('head_clock',false);set('top_nav',true);
    const nav=document.querySelector('.atvp-nav-item'),before=actions;
    if(nav.matches('.selector')!==(innerWidth>800)||nav.getAttribute('role')!=='button'||!nav.getAttribute('aria-label'))throw Error('nav focus');
    if(clock.offsetWidth||!nav||!!nav.offsetWidth!==(innerWidth>800))throw Error('Header controls');
    nav.click();nav.dispatchEvent(new Event('hover:enter'));
    if(actions!==before+1)throw Error('Duplicate navigation');
    set('top_nav',false);
    delete window.$;
    if(document.querySelector('.atvp-nav'))throw Error('Navigation cleanup');
    const category=document.createElement('div'),home=document.querySelector('.atvp-home');
    category.className='activity activity--active';
    home.parentNode.appendChild(category);
    home.classList.remove('activity--active');
    if(getComputedStyle(category).backgroundColor!==(palette==='oled'?'rgb(0, 0, 0)':'rgb(7, 8, 11)')||getComputedStyle(home).visibility!=='hidden')throw Error('OLED category');
    category.appendChild(line.cloneNode(true));
    const checkPoster=root=>{
     const img=root.querySelector('.card__img');
     for(let n=img;n&&n!==document.body;n=n.parentNode){
      const style=getComputedStyle(n);
      if(style.visibility==='hidden'||style.display==='none'||Number(style.opacity)===0)throw Error('Hidden poster '+n.className);
     }
    };
    checkPoster(category);
    category.remove();home.classList.add('activity--active');
    checkPoster(home);
    }
    copy.remove();
    set('theme_enabled',false);
    if(document.body.classList.contains('atvp-oled'))throw Error('OLED cleanup');
    if(document.querySelector('.atvp-ui,.atvp-nav,.atvp-home'))throw Error('theme off');
    set('theme_enabled',true);set('palette','graphite');set('head_clock',true);set('top_nav',false);
    window.field.onChange(true);
   });
   const off=await page.evaluate(()=>{
    window.field.onChange('false');
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    return [!!document.querySelector('.atvp-hero'),rect('.atvp-main-scroll').top-rect('.head').bottom,
     rect('.atvp-main-scroll').bottom-innerHeight,!!document.querySelector('.card.focus')];
   });
   assert.ok(await checkHeader(),'seasonal logo without Hero');
   assert.ok(!off[0]&&Math.abs(off[1])<.1&&Math.abs(off[2])<.1&&off[3],JSON.stringify(off));
   const checks=await page.evaluate(()=>{
    const card=document.querySelector('.card');
    card.innerHTML='<div class="card__view" style="position:relative;height:10em"><div class="card__quality" style="position:absolute;background:#ffe216;left:-.8em"><div>BDRIP</div></div><div class="card__type" style="position:absolute">TV</div><div class="card__icons" style="position:absolute"></div><div class="card__vote" style="position:absolute">7.9</div></div>';
    const box=s=>card.querySelector(s).getBoundingClientRect();
    const q=box('.card__quality'),v=box('.card__vote'),poster=box('.card__view');
    const watched=document.createElement('div');
    watched.className='card-watched';
    watched.innerHTML='<div class="card-watched__item"><span>Episode 12</span><div class="time-line"><div></div></div></div><div class="card-watched__item">Next</div>';
    card.querySelector('.card__view').appendChild(watched);
    if(watched.querySelector('span').offsetHeight||box('.time-line').top<v.bottom||box('.time-line').width<poster.width*.75||box('.time-line').height!==3||watched.lastChild.offsetHeight||Math.abs(box('.card-watched').bottom-poster.bottom)>1)throw Error('Episode progress');
    const row=document.createElement('div');
    row.className='torrent-item';
    const trackers=Array.from({length:7},(_,i)=>'tracker-'+i+'.long-example-domain.org').join(', ');
    const fields={date:'01.01.2027',tracker:trackers,bitrate:'Битрейт: 42 Мбит/с',seeds:'Сиды: 1234',grabs:'Личи: 345',size:'72.34 GB'};
    row.style.width='90vw';
    row.style.fontSize='16px';
    row.innerHTML='<div class="torrent-item__details">'+Object.entries(fields).map(([key,value])=>
      '<div class="torrent-item__'+key+'">'+value+'</div>').join('')+'</div>';
    document.body.appendChild(row);
    const details=row.firstChild,tracker=details.children[1];
    details.lastChild.style.padding='.3em .5em';
    const size=getComputedStyle(details.lastChild);
    const normal=size.color!==size.backgroundColor;
    row.classList.add('focus');
    if(details.scrollWidth>details.clientWidth+1)throw Error('Torrent overflow '+innerWidth);
    if(innerWidth===1280||innerWidth===1920){
     const centers=Array.from(details.children,el=>{const r=el.getBoundingClientRect();return r.top+r.height/2;});
     if(Math.max(...centers)-Math.min(...centers)>1 || tracker.clientWidth===0 ||
        tracker.scrollWidth<=tracker.clientWidth || getComputedStyle(tracker).textOverflow!=='ellipsis')
       throw Error('Torrent alignment '+innerWidth+' '+centers);
    }else if(innerWidth<=789 && (tracker.scrollWidth>tracker.clientWidth+1 ||
       tracker.scrollHeight>tracker.clientHeight+1 || getComputedStyle(tracker).whiteSpace!=='normal')){
     throw Error('Clipped mobile trackers '+innerWidth);
    }
    return [normal,size.color==='rgb(17, 19, 24)',size.backgroundColor==='rgb(245, 245, 247)',
     q.right<=box('.card__type').left&&q.bottom<=box('.card__icons').top&&q.left>=poster.left&&q.left<poster.left+poster.width*.15&&q.top>=poster.top&&q.top<poster.top+poster.height*.15&&q.right<=poster.right&&q.bottom<=v.top,
     getComputedStyle(card.querySelector('.card__quality')).backgroundColor!=='rgb(255, 226, 22)',
     !window.__apple_tv_plus_ui.inputBound,poster.width>=(innerWidth<=innerHeight ? innerWidth*.25 : Math.min(innerHeight*.19,innerWidth*.165))];
   });
   assert.ok(checks.every(Boolean),JSON.stringify(checks));
   await page.evaluate(()=>{
    window.field.onChange('true');
    window.active.component='full';
    const root=document.createElement('div');root.className='activity activity--active';
    root.innerHTML='<div class="full-start-new__rate-line"><div class="full-start__rate">7.5</div><div class="full-start__rate">8.6</div></div><div class="full-start-new__buttons">'+['Смотреть','Избранное','Реакции'].map((t,i)=>'<div class="selector full-start__button '+(i?'':'button--play')+'"><span>'+t+'</span></div>').join('')+'</div>';
    document.querySelector('.activitys').appendChild(root);
    window.active.activity.render=()=>root;
    window.__apple_tv_plus_ui.refresh();
   });
   await page.waitForSelector('.atvp-full');
   await page.evaluate(()=>{
    const full=document.querySelector('.atvp-full');
    window.active.card={id:123,vote_average:7.5,imdb_rating:8.5,cub_rating:8};
    const line=full.querySelector('.full-start-new__rate-line');
    line.insertAdjacentHTML('beforeend','<div class="full-start__rate rate--kp"><div>8.7</div></div>');
    const sample=document.createElement('img');
    sample.className='full-start__background loaded';
    full.appendChild(sample);
    window.opts.atvp_dim_backdrop.onChange(true);
    sample.style.transition='none';
    if(getComputedStyle(sample).opacity!=='0.54')throw Error('Detail dim');
    if(innerWidth>=790){
     const preview=document.createElement('div');
     preview.className='atvp-preview';
     preview.innerHTML='<img class="atvp-preview__wide">';
     full.appendChild(preview);
     const bridge=preview.firstChild;
     if(getComputedStyle(bridge).opacity!=='0.54')throw Error('Preview flash');
     bridge.className='atvp-bridge';
     full.insertBefore(bridge,sample);preview.remove();
     sample.style.removeProperty('transition');
     sample.classList.add('atvp-pending');
     if(getComputedStyle(bridge).opacity!=='0.54'||getComputedStyle(sample).opacity!=='0')throw Error('Bridge flash');
     sample.classList.remove('atvp-pending');
     bridge.classList.add('atvp-releasing');
     const animations=[...sample.getAnimations(),...bridge.getAnimations()].filter(a=>a.transitionProperty==='opacity');
     if(animations.length!==2)throw Error('Expected synchronized fades '+animations.length);
     for(const time of [0,80,160,240,320]){
      for(const a of animations){a.pause();a.currentTime=time}
      const bg=Number(getComputedStyle(sample).opacity),old=Number(getComputedStyle(bridge).opacity);
      if(Math.abs(bg+old-.54)>.001||bg+(1-bg)*old>.541)throw Error('Dim flash');
     }
     for(const a of animations)a.finish();
     for(const cls of ['atvp-light','no--animation']){
      document.body.classList.add(cls);
      if([bridge,sample].some(n=>getComputedStyle(n).transitionDuration!=='0s'))throw Error(cls);
      document.body.classList.remove(cls);
     }
     bridge.remove();
    }
    window.opts.atvp_dim_backdrop.onChange(false);
    sample.remove();
    window.opts.atvp_ratings_enabled.onChange(true);
    const kp=full.querySelector('.atvp-rating-kp');
    if(!kp || kp.offsetHeight!==full.querySelector('.atvp-rating-imdb').offsetHeight ||
       line.querySelector('.rate--kp').offsetHeight ||
       Math.abs(kp.offsetHeight-line.querySelector('.full-start__rate').offsetHeight)>1)throw Error('KP height');
    for(const cls of ['full-start__pg','full-start__status']){
     const badge=document.createElement('div');badge.className=cls;badge.textContent='16+';line.appendChild(badge);
     if(badge.offsetHeight!==kp.offsetHeight)throw Error('Badge height');
     badge.remove();
    }
    const avg=full.querySelector('.atvp-rating-mean');
    if(!avg || avg.textContent!=='~ 8.2' || !avg.offsetWidth)throw Error('Average');
    for(const pill of full.querySelectorAll('.atvp-rating-pill')){
     if(pill.getBoundingClientRect().right>innerWidth+1)throw Error('Rating overflow');
    }
    window.opts.atvp_ratings_enabled.onChange(false);
    line.querySelector('.rate--kp').remove();
    const layers=document.createElement('div');
    layers.className='activity__body';
    layers.innerHTML='<div class="layer--wheight"><div class="full-start-new"></div></div><div class="atvp-preview"></div>';
    full.appendChild(layers);
    const set=palette=>window.opts.atvp_palette.onChange(palette);
    const transparent='rgba(0, 0, 0, 0)';
    let baseline;
    for(const palette of ['graphite','oled']){
     set(palette);
     const panel=getComputedStyle(layers.querySelector('.full-start-new'));
     if(innerWidth>=790){
      if(panel.backgroundImage!=='none'||panel.backgroundColor!==transparent)throw Error(palette+' duplicate detail vignette at '+innerWidth);
     }else if(!panel.backgroundImage.startsWith('linear-gradient('))throw Error(palette+' mobile gradient missing');
     full.classList.add('atvp-entering');
     if(getComputedStyle(full).backgroundColor!==transparent)throw Error(palette+' opaque entry');
     full.classList.remove('atvp-entering');
     const snapshot=['.head','.atvp-hero','.atvp-hero__stage','.atvp-hero__stage:after','.atvp-hero__shade','.full-start-new','.layer--wheight:before','.atvp-preview:before'].map(key=>{
      const [selector,pseudo]=key.split(':');
      const node=document.querySelector(selector);
      const c=getComputedStyle(node,pseudo?'::'+pseudo:null);
      const normalize=color=>color.replace(/(rgba?\()\d+, \d+, \d+/g,'$1RGB');
      return [key,c.width,c.height,c.opacity,normalize(c.backgroundColor),normalize(c.backgroundImage)];
     });
     if(baseline && JSON.stringify(snapshot)!==baseline)throw Error('Palette geometry or transparency mismatch at '+innerWidth);
     baseline=JSON.stringify(snapshot);
    }
    set('graphite');
    layers.remove();
   });
   await page.evaluate(()=>{
    const style=document.createElement('style');
    style.textContent='.activity{transition:opacity .3s;opacity:0}.activity--active{opacity:1}';
    document.head.appendChild(style);
    const home=document.querySelector('.atvp-home'), full=document.querySelector('.atvp-full');
    const wasActive=home.classList.contains('activity--active');
    for(const entering of [false,true,false]){
     home.classList.toggle('activity--active',!entering);
     full.classList.toggle('activity--active',entering);
     for(const slide of [home,full]){
      const css=getComputedStyle(slide);
      if(css.transitionDuration!=='0s'||Number(css.opacity)!==Number(slide.classList.contains('activity--active')))throw Error('Slide overlap');
     }
    }
    full.classList.add('activity--active');
    const height=full.offsetHeight;
    full.classList.add('atvp-leaving');
    const hidden=getComputedStyle(full);
    if(hidden.visibility!=='hidden'||hidden.opacity!=='0'||hidden.pointerEvents!=='none'||!height||full.offsetHeight!==height)throw Error('Outgoing slide');
    full.classList.remove('atvp-leaving');
    if(getComputedStyle(full).visibility!=='visible')throw Error('Cached detail hidden');
    style.remove();
    home.classList.toggle('activity--active',wasActive);
   });
   for(const index of [0,1,2,-1]){
    const result=await page.evaluate(i=>{
     const buttons=Array.from(document.querySelectorAll('.full-start__button'));
     buttons.forEach((el,k)=>el.classList.toggle('focus',i===k));
     const styles=buttons.map(el=>getComputedStyle(el));
     const separated=selector=>Array.from(document.querySelectorAll(selector)).every((el,k,a)=>!k||el.getBoundingClientRect().left>a[k-1].getBoundingClientRect().right);
     return {colors:styles.map(s=>s.backgroundColor),outline:styles.map(s=>s.outlineStyle),
      spaced:separated('.full-start__button')&&separated('.full-start__rate')};
    },index);
    assert.ok(result.spaced&&result.outline.every(x=>x==='none'));
    result.colors.forEach((color,i)=>assert.equal(color==='rgb(245, 245, 247)',index===i));
    if(index!==0)assert.equal(result.colors[0],'rgba(255, 255, 255, 0.16)');
   }
   if(width===1280||width===1920){
    await page.evaluate(()=>{
     const root=document.querySelector('.atvp-full');
     root.style.cssText='position:fixed;top:0;left:0;right:0;height:100vh;background:#07080b';
     root.innerHTML='<div class="activity__body"><div class="layer--wheight"><div class="full-start__background loaded" style="background:#b54c03"></div></div></div>';
    });
    await checkSeam(page,height*.92,width);
   }
   console.log('PASS',width,height,'4 font scales, hero on/off, focus and spacing');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
