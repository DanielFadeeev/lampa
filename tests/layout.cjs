const {chromium}=require('playwright-core'), assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try {
 const p=await b.newPage(), errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 for(const [width,height] of [[960,540],[1280,720],[1920,1080],[2560,1080],[3840,2160]]){
 await p.setViewportSize({width,height});
 await p.goto('about:blank');
 await p.setContent('<style>body{margin:0;font-size:'+Math.max(width/84.17*1.05,10.6)+'px}.activity{position:relative;height:90vh}</style><div class="activitys"><div class="activity"><div class="activity__body"><div><div class="scroll"><div class="scroll__content"><div class="scroll__body"><div class="items-line"><div class="items-line__title">Выбор недели</div><div class="scroll__body"><div class="card focus"></div></div></div></div></div></div></div></div></div></div>');
 await p.evaluate(()=>{
 document.querySelector('.card').card_data={title:'Приключения на краю Вселенной '.repeat(6),overview:'Далеко за горизонтом '.repeat(22),genres:['Фантастика'.repeat(24)],vote_average:8.2};
 window.Lampa={Activity:{active:()=>({component:'main',activity:{render:()=>document.querySelector('.activity')}})}};
 });
 await p.addScriptTag({path:'apple.js'});
 await p.waitForFunction(()=>document.querySelector('.atvp-hero__title')?.textContent);
 const dims=await p.evaluate(()=>{
 const rect=s=>document.querySelector(s).getBoundingClientRect();
 return [rect('.atvp-hero__content').top,rect('.atvp-hero__overview').bottom,rect('.atvp-main-scroll').top]
 });
 console.log(width,dims);assert(dims[0]>=0 && dims[1]<dims[2]);
 }
 assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
