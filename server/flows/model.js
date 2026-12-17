const {httpError}=require('../errors')
function check(ok,msg='تنظیمات فلو معتبر نیست.'){
 if(!ok) throw httpError(400,msg)
}
const integer=(n,min=0,max=1000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const string=(s,max=400)=>typeof s==='string'&&s.trim()&&s.length<=max
const time=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)
const limits=['cooldown','perUser','minute','hour','session','target']
function validateAction(a,nested=false){
 check(a&&typeof a==='object')
 switch(a.type){
 case 'delay':check(integer(a.seconds,1,86400));break
 case 'points':check(integer(a.delta,-1000000)&&a.delta!==0);break
 case 'switch':check(typeof a.on==='boolean');break
 case 'add':case 'remove':case 'draw':case 'reset':break
 case 'random':
 check(!nested&&Array.isArray(a.choices)&&a.choices.length>1&&a.choices.length<=12)
 a.choices.forEach(choice=>validateAction(choice,true));break
 default:require('./actions').validate(a)
 
 }
}
function validate(input){
 check(input&&JSON.stringify(input).length<=16000&&string(input.name,80)&&typeof input.enabled==='boolean')
 const {name,enabled,trigger,actions,condition=null,reset='manual',live=false}=input
 require('./triggers').validateTrigger(trigger,{check,integer,string,time})
 if(condition!==null)require('./conditions').validate(condition)
 check(['manual','day','session'].includes(reset)&&typeof live==='boolean')
 check(Array.isArray(actions)&&actions.length&&actions.length<=24,'یک تا ۲۴ مرحله انتخاب کنید.')
 actions.forEach(a=>validateAction(a))
 let f={name:name.trim(),enabled,trigger,actions,condition,reset,live}
 for(const k of limits){ f[k]=input[k]??0;check(integer(f[k])) }
 return f
}
// Portable files contain only structure and public parameters. Even arbitrary
// free text (including names, URLs and regexes) can contain private data.
function portable(input){
 const f=validate(input)
 function clean(o){
 if(Array.isArray(o))return o.map(clean)
 if(!o||typeof o!=='object')return {}
 const out={}
 for(const [k,v] of Object.entries(o)){
 if(['type','op','field','role','grant','provider','compare','reset'].includes(k)&&typeof v==='string'&&/^[a-z_<>!=]{1,32}$/.test(v))out[k]=v
 if([...limits,'minimum','delta','seconds','interval','chance','value','volume','quiet'].includes(k)&&Number.isSafeInteger(v))out[k]=v
 if(['live','on','enabled'].includes(k)&&typeof v==='boolean')out[k]=v
 if(['trigger','actions','items','condition','choices'].includes(k)&&v) out[k]=clean(v)
 }
 return out
 }
 return {version:1,...clean(f),enabled:false,name:'قالب واردشده'}
}
module.exports={validate,portable,check,integer,string,time}
