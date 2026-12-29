const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
 const p=await browser.newPage({viewport:{width:1376,height:934}});p.setDefaultTimeout(6400);
 const errors=[];p.on('pageerror',err=>errors.push(err.message));
 await p.goto('file://'+process.cwd()+'/Patogh-Goals.html');
 const frame=p.frameLocator('iframe'),rail=frame.locator('.fund-track');
 await rail.waitFor();await p.waitForTimeout(1000);
 assert.equal(await rail.getAttribute('data-progress'),'65');
 await p.click('#tip');await p.waitForTimeout(250);assert.equal(await rail.getAttribute('data-progress'),'75');
 await p.click('#full');await p.waitForTimeout(1000);assert.equal(await rail.getAttribute('data-progress'),'100');
 await p.click('#reset');await p.waitForTimeout(1000);assert.equal(await rail.getAttribute('data-progress'),'0');
 await p.locator('aside button').filter({hasText:'موج آب'}).first().click();
 await p.waitForTimeout(200);const h=frame.locator('.fund-wave').locator('..');
 const before=await h.getAttribute('transform');
 await p.click('#run');await p.waitForTimeout(2300);assert.notEqual(before,await h.getAttribute('transform'));
 await p.click('#run');
 await p.locator('aside button').filter({hasText:'آهن گداخته'}).click();await p.fill('#pct','65');await p.waitForTimeout(1060);
 await p.screenshot({path:'proof/overview.png'});
 await p.selectOption('#power','static');await p.waitForTimeout(200);assert.equal(await rail.evaluate(el=>el.getAnimations({subtree:true}).length),0);
 await p.uncheck('#percent');await p.waitForTimeout(100);assert.equal(await frame.locator('.visual').getAttribute('data-percent'),null);
 assert.deepEqual(errors,[]);console.log('Interactive donation preview passed');
 }finally{await browser.close()}
})()
