// Pure geometry for the Studio preview.
// All coordinates and sizes are logical source/scene pixels, never screen px.
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export function sizeInRange(value, min, max, fallback) {
  return Number.isFinite(Number(value)) && String(value).trim() !== ''
    ? clamp(Math.round(Number(value)), min, max) : fallback;
}
export function maxPlacementScale(scene, source) {
  return Math.min(2.5, scene.width / source.width, scene.height / source.height);
}
export function placement(scene, source, requested, position = {x: .5, y: .5}) {
  const max = maxPlacementScale(scene, source);
  const zoom = clamp(requested, Math.min(.025, max), max);
  const width = source.width * zoom, height = source.height * zoom;
  return {zoom,width,height,x:clamp(scene.width*position.x-width/2,0,Math.max(0,scene.width-width)),
    y:clamp(scene.height*position.y-height/2,0,Math.max(0,scene.height-height))};
}
export function centerFor(scene, box, left, top) {
  return { x:(clamp(left,0,Math.max(0,scene.width-box.width))+box.width/2)/scene.width,
    y:(clamp(top,0,Math.max(0,scene.height-box.height))+box.height/2)/scene.height };
}
// Resize from the bottom/right without dragging the opposite corner outside.
// The source remains a real width/height, with uniform OBS placement scale.
export function resizePlacement(scene, source, box, dx, dy, axes = 'both') {
  const width = axes !== 'height'
    ? sizeInRange(source.width+dx/box.zoom,150,Math.max(150,Math.min(3840,Math.floor((scene.width-box.x+.00001)/box.zoom))),source.width)
    : source.width;
  const height = axes !== 'width'
    ? sizeInRange(source.height+dy/box.zoom,100,Math.max(100,Math.min(3840,Math.floor((scene.height-box.y+.00001)/box.zoom))),source.height)
    : source.height;
  const newBox=placement(scene,{width,height},box.zoom,{x:0,y:0});
  return {width,height,position:centerFor(scene,newBox,box.x,box.y)};
}
