const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
 const p=await browser.newPage({viewport:{width:1540,height:1040}});p.setDefaultTimeout(7500);
 p.on('pageerror',e=>console.log('Page error',e.message));
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
 await p.goto('file://'+process.cwd()+'/Patogh-Arena.html');
 const chat=p.frameLocator('iframe').first();
 await chat.locator('.chat-line').first().waitFor();
 await p.waitForTimeout(700);await p.screenshot({path:'proof/overview.png'});
 await p.fill('#line','متن جدید 🎮');await p.press('#line','Enter');
 await chat.locator('.chat-message').filter({hasText:'متن جدید'}).first().waitFor();
 await p.click('#tools');await p.locator('aside button').filter({hasText:'فقط تصویر'}).click();
 await p.setInputFiles('#image','proof/overview.png');
 await chat.locator('.own-art').waitFor();
 await p.waitForTimeout(500);
 assert.ok(await chat.locator('.own-art').evaluate(n=>n.naturalWidth>0));
 await p.locator('aside button').filter({hasText:'نوار پیوسته'}).click();
 await chat.locator('.run-art').waitFor();
 await p.waitForTimeout(1980);await p.screenshot({path:'proof/ticker.png'});
 await p.click('#remove');
 await p.locator('aside button').filter({hasText:'ساعت عقربه‌ای'}).click();
 await chat.locator('.time-face').waitFor();
 console.log('Offline controls, chat and creator media passed');
 }finally{await browser.close()}
})()
