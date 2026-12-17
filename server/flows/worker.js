const engine=require('./engine')
function start(){
 engine.recover()
 let active=0
 function drain(){
 while(active<4){
 active++
 engine.tick().then(work=>{
 if(work)setImmediate(drain)
 }).catch(()=>console.warn('flow worker failed')).finally(()=>active--)
 }
 }
 setInterval(drain,500).unref()
}
module.exports={start}
