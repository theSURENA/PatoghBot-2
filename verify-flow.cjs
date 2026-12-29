const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
(async()=>{let b;try{
 b=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const p=await b.newPage({viewport:{width:1380,height:940}});
 p.setDefaultTimeout(5400);
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+process.cwd()+'/Patogh-Flow.html');
 const frame=p.frameLocator('iframe').first();
 await frame.locator('.chat-line').first().waitFor();
 const shot=async n=>p.screenshot({path:'proof/'+n+'.jpg',quality:92});
 await p.waitForTimeout(1300);await shot('offline');
 const modes=['reply','code','label','focus','clear','comic','rail','ticket','strip'];
 const seen=new Set();
 for(const [i,m] of modes.entries()){
   await p.locator('article').first().locator('select').nth(1).selectOption(m);
   await frame.locator('main[data-chat-flow="'+m+'"]').waitFor();
   await p.click('#send');await p.waitForTimeout(110);
   const name=await frame.locator('.chat-line[data-arrived]').last().evaluate(el=>getComputedStyle(el).animationName);
   console.log(m,name);seen.add(name);
   await p.waitForTimeout(440);
   if(i%2===0)await shot('model-'+m);
 }
 assert.equal(seen.size,9);
 await p.click('#goal');
 await frame.locator('main[data-simple=slim]').waitFor();
 await p.waitForTimeout(850);await shot('bars');
 for(let i=0;i<5;i++){
   await p.locator('article').first().locator('select').first().selectOption(String(i));
   await p.waitForTimeout(220);
   const d=await frame.locator('main').evaluate(el=>[el.dataset.simple,el.style.fontSize,el.querySelector('#card').scrollWidth-el.querySelector('#card').clientWidth,el.querySelector('#card').scrollHeight-el.querySelector('#card').clientHeight]);
   console.log('Bar render',d);assert.ok(parseFloat(d[1])>=20);
 }
 assert.deepEqual(errs,[]);
}finally{await b?.close()}})()
