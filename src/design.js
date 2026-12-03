export const FABRICS = {
  cotton: { name: 'Cotton poplin', feel: 'Crisp & structured', weight: 140, stretch: 12, stiffness: 62, roughness: .76 },
  satin: { name: 'Fluid satin', feel: 'Soft & flowing', weight: 90, stretch: 18, stiffness: 16, roughness: .3 },
  linen: { name: 'Linen blend', feel: 'Relaxed & textured', weight: 190, stretch: 8, stiffness: 48, roughness: .92 },
  denim: { name: 'Light denim', feel: 'Firm & substantial', weight: 320, stretch: 6, stiffness: 90, roughness: .85 }
};
export const GARMENTS = {
  aline: { name: 'A-line dress', type: 'Bandeau · flared', length: 98, flare: 65, ease: 12, top: 1.34 },
  column: { name: 'Column dress', type: 'Bandeau · straight', length: 108, flare: 12, ease: 10, top: 1.34 },
  skirt: { name: 'Midi skirt', type: 'Waist-supported · flared', length: 70, flare: 75, ease: 16, top: 1.01 }
};
export const COLOURS = [
  ['Mulberry', '#72516d'], ['Sage', '#698477'], ['Ink', '#283952'], ['Clay', '#bd705c'], ['Ivory', '#e8dfcf'], ['Cobalt', '#4465b4']
];
export const DEFAULT = { garment:'aline', fabric:'cotton', colour:'#72516d', pattern:'solid', length:98, flare:65, ease:12, body:100, weight:140, stretch:12, stiffness:62 };
export const LIMITS = { length:[40,118], flare:[0,100], ease:[0,40], body:[85,120], weight:[60,400], stretch:[0,100], stiffness:[0,100] };
export function normaliseDesign(input = {}) {
  if(!input || typeof input !== 'object' || Array.isArray(input)) input={};
  const d = {...DEFAULT};
  if(Object.hasOwn(GARMENTS,input.garment)) d.garment = input.garment;
  if(Object.hasOwn(FABRICS,input.fabric)) d.fabric = input.fabric;
  if(typeof input.colour === 'string' && /^#[\da-f]{6}$/i.test(input.colour)) d.colour = input.colour;
  if(['solid','stripe','check'].includes(input.pattern)) d.pattern = input.pattern;
  for(const [key,[min,max]] of Object.entries(LIMITS)) {
    const v = input[key];
    if(typeof v === 'number' && Number.isFinite(v)) d[key] = Math.max(min,Math.min(max,v));
  }
  if(d.garment === 'skirt') d.length = Math.min(90,d.length);
  return d;
}
export function encodeDesign(design) { return btoa(JSON.stringify(normaliseDesign(design))); }
export function decodeDesign(encoded) {
  if(typeof encoded !== 'string' || encoded.length>2500) throw new Error('Invalid design link');
  return normaliseDesign(JSON.parse(atob(encoded)));
}
export function parseCollection(text) {
  if(text.length > 9_000_000) throw new Error('Choose a collection smaller than 9 MB.');
  const data = JSON.parse(text);
  if(data.schema !== 1 || !Array.isArray(data.designs) || data.designs.length > 24) throw new Error('This is not a Drape Studio collection (maximum 24 designs).');
  if(data.designs.some(item=>!item || typeof item!=='object' || Array.isArray(item))) throw new Error('The collection contains an invalid design.');
  return data.designs.map((item,i)=>({
    id:globalThis.crypto?.randomUUID?.() || `import-${Date.now()}-${i}`,
    name:String(item.name || 'Imported design').slice(0,80),
    notes:String(item.notes || '').slice(0,1000),
    decision:['shortlist','revise','reject'].includes(item.decision)?item.decision:'shortlist',
    date:new Date().toISOString(),
    design:normaliseDesign(item.design),
    image:typeof item.image === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(item.image) && item.image.length < 500_000 ? item.image : ''
  }));
}
