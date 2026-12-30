// Quality inspection never changes the logical source, placement or save.
// At 100%, one logical OBS output pixel occupies one physical screen pixel.
export function inspectScale(placementScale,deviceScale=1,magnification=1){
  return placementScale*(magnification===2?2:1)/Math.max(.25,Number(deviceScale)||1);
}
const rounded=n=>Math.max(1,Math.round(n));
export function rasterLimit(native,render,placementScale=1){
  if(![native.width,native.height,render.width,render.height,placementScale].every(n=>Number.isFinite(n)&&n>0))return null;
  const output={width:rounded(render.width*placementScale),height:rounded(render.height*placementScale)};
  const ratio=Math.max(output.width/native.width,output.height/native.height);
  return ratio>1.12 ? {native:{...native},output}:null;
}
export function inspectRasterQuality(doc,placementScale){
  const main=doc.querySelector('main');
  if(!main||main.hidden)return [];
  const warnings=[];
  const win=doc.defaultView;
  for(const media of main.querySelectorAll('img,video')){
    const r=media.getBoundingClientRect(),style=win.getComputedStyle(media);
    if(style.visibility==='hidden'||style.display==='none'||style.imageRendering==='pixelated')continue;
    const native={width:media.naturalWidth||media.videoWidth,height:media.naturalHeight||media.videoHeight};
    const warning=rasterLimit(native,r,placementScale);
    if(warning)warnings.push({kind:'media',...warning});
  }
  // The transparent companion atlas has 5×4 tiles, each 120×120 pixels.
  if(main.dataset.companion){
    const chat=['W09','W38'].includes(main.dataset.kind);
    const target=main.querySelector(chat?'strong':'#card');
    if(target){
      const pseudo=win.getComputedStyle(target,chat?'::before':'::after');
      if(pseudo.backgroundImage.includes('companions.webp')&&pseudo.content!=='none'&&pseudo.display!=='none'){
        const width=parseFloat(pseudo.width),height=parseFloat(pseudo.height)||width;
        const warning=rasterLimit({width:120,height:120},{width,height},placementScale);
        if(warning)warnings.push({kind:'companion',...warning});
      }
    }
  }
  return warnings;
}
