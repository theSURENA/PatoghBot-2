const fs = require('node:fs');
const paths = ['/cockpit-tg.html','/miniapp','/tg'];
function serve(shell, res, next) {
  fs.readFile(shell,'utf8',(err,html)=>{
    if(err)return next(err);
    res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});
    res.type('html').send(html.replace('<head>', '<head><script src="https://telegram.org/js/telegram-web-app.js?65"></script>'));
  });
}
module.exports={paths,serve};
