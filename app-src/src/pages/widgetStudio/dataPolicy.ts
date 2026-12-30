import {quickOptionKeys} from './controlPolicy';
import { options, ruleFields } from './registry';

// The basic tab intentionally keeps only the primary inputs for a fast start.
// Rich data-driven tools move to Data, visual/canvas tools retain their native
// editing tab and never show a second copy of controls.
const special = new Set(['W02','W03','W04','W06','W07','W08','W10','W11','W14','W16',
  'W18','W19','W20','W21','W22','W23','W25','W27','W28','W30','W34','W35','W46']);
export function dataOwnsSpecial(id:string){return special.has(id)||id.startsWith('W17');}
export type FieldSchema=Record<string,any>;
export function selectFields(schema:FieldSchema,keys:readonly string[]):FieldSchema{
  return Object.fromEntries(keys.filter(k=>Object.hasOwn(schema,k)).map(k=>[k,schema[k]]));
}
export function eventTokens(type:string){
  return ['name','message',...({
    donation:['amount'],sub:['months'],resub:['months'],giftsub:['count'],giftsub_bulk:['count'],
    platform_currency:['amount','count','reward'],raid:['viewers'],host:['viewers'],
    points_redeem:['reward'],membership:['reward'],level_up:['count'],streak:['count'],purchase:['amount'],
  }[type]||[])];
}
export function alertRuleGroups(type:string,rule:Record<string,any>){
  const schema=ruleFields(type);
  // The real event only has an amount object for finance events; months are
  // meaningful on subscription events. Surface any old non-zero threshold
  // so a dormant legacy filter can be repaired rather than silently dropped.
  return {
    main:selectFields(schema,['enabled','review',...(type==='donation'||rule.minAmount?['minAmount']:[]),
      ...(['sub','resub'].includes(type)||rule.minMonths?['minMonths']:[]),'duration','delay']),
    text:selectFields(schema,['line1','line2','hideMessage','wordFilter']),
    visual:selectFields(schema,['layout','icon','media','position','mediaScale','line1Color','line2Color','nameSize','messageSize','effect']),
    audio:selectFields(schema,['sound','audio'])
  };
}
export function optionSections(schema:FieldSchema){
  const groups=[
    ['منبع و نوع داده',['source','event','label','timer','screen','format','game','modeLabel','command','trigger','keyword','pin','period']],
    ['محدوده و مقدارها',['minimum','count','target','unit','step','limit','threshold','premium','matchBy','rule','hideZero','order','maxSeconds','extra','addFollow','addSub','addCurrency','rateLimit','offline','cooldown','maxChars']],
    ['زمان و نمایش',['seconds','clock','work','rest','finish','zeroSound','rate','pitch','display','speed','method','city','both','medal']],
    ['متن و فهرست',['list','caption','template','headline','special','prompt','home','away','left','right']]
  ] as const;
  const used=new Set<string>();
  const rows:Array<{label:string;fields:FieldSchema}>=groups.flatMap(([label,keys])=>{
    const fields=selectFields(schema,keys);Object.keys(fields).forEach(k=>used.add(k));
    return Object.keys(fields).length ? [{label,fields}] : [];
  });
  const rest=Object.fromEntries(Object.entries(schema).filter(([k])=>!used.has(k)));
  if(Object.keys(rest).length)rows.push({label:'جزئیات اختصاصی',fields:rest});
  return rows;
}
export function dataSchema(id:string,o:Record<string,any>,layout:Record<string,any>,theme:string):FieldSchema{
  const {sound,volume,filter,...schema}=options(id);
  for(const key of quickOptionKeys(id))delete schema[key];
  if(id.startsWith('W05')&&(layout.instrument||layout.model||theme.startsWith('art-')))delete schema.shape;
  for(const key of ['baseline','priorBaseline','priorCount','resetAt','frames','favorites','variants','qr','pixels','board','start','elapsed'])delete schema[key];
  if(id==='W06'){
    const recent=o.label==='رویدادهای اخیر';
    for(const key of recent?['medal','template','hideZero','period','speed']:['event','order'])delete schema[key];
    if(recent&&schema.display && o.display!=='چرخش')schema.display=['نمایش',['فهرست','نوار روان']];
    if(!recent&&o.display!=='چرخش')delete schema.speed;
    if(!recent&&o.label!=='برترین حامیان')delete schema.medal;
  }
  if(id==='W02'&&o.variants?.length)for(const key of ['threshold','premium','special','headline'])delete schema[key];
  if(id.startsWith('W17')){
    if(id!=='W17')delete schema.timer;
    if(o.timer!=='دوناتون')for(const key of ['extra','maxSeconds','addFollow','addSub','addCurrency'])delete schema[key];
    if(o.timer!=='افطار و سحر')for(const key of ['method','city','both'])delete schema[key];
    else if(o.method==='دستی'){delete schema.city;delete schema.both}
    if(o.timer!=='تمرکز و استراحت')for(const key of ['work','rest'])delete schema[key];
    if(o.timer!=='کارها')delete schema.list;
    if(!['شمارش معکوس','دوناتون'].includes(o.timer))for(const key of ['seconds','finish','zeroSound'])delete schema[key];
    if(o.trigger!=='دستی')delete schema.zeroSound; // Actual completion chime requires manual start.
    if(!['شمارش معکوس','دوناتون','کرنومتر','تمرکز و استراحت'].includes(o.timer))delete schema.trigger;
    if(['کرنومتر','تمرکز و استراحت'].includes(o.timer)&&schema.trigger&&o.trigger!=='ساعت هدف')schema.trigger=['آغاز',['دستی','باز شدن منبع']];
    if(o.trigger!=='ساعت هدف'&&!(o.timer==='افطار و سحر'&&o.method==='دستی'))delete schema.clock;
    if(['کرنومتر','تمرکز و استراحت'].includes(o.timer))delete schema.clock;
  }
  return schema;
}
