// Optional screenshots of the exact built UI in isolated browser fixtures.
// No screenshots of real user accounts or production tokens.
const fs=require('node:fs');
const path=require('node:path');
async function featureShot(page,name) {
  const dir=process.env.PB_FEATURE_SHOTS;
  if(!dir)return;
  if(!/^[a-z0-9-]+$/.test(name))throw Error('Invalid screenshot name');
  fs.mkdirSync(dir,{recursive:true});
  await page.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});
}
module.exports={featureShot};
