const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isPublicResourcePath}=require('./public-resource-routes');

test('explicit public resource paths do not swallow asset, API, OBS, admin, login or unknown routes',()=>{
  for (const path of ['/blog','/blog/','/blog/15','/blog/15/','/calendar','/calendar/']) assert.equal(isPublicResourcePath(path),true,path);
  for (const path of ['/app','/api/calendar','/blog/0','/blog/../admin','/blog/other','/blog/23/extra','/blog/1234567890123456','/calendar/extra','/obs-monitor','/widget/chat','/auth/kick/callback','/admin']) assert.equal(isPublicResourcePath(path),false,path);
});
