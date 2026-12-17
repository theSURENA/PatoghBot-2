const engine=require('./engine')
function start(){
 engine.recover()
 setInterval(()=>{try{require("./triggers").timers()}catch{console.warn("flow clock failed")}},5000).unref()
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
