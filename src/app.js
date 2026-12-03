import {Viewer} from './viewer.js';
import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {Filesystem,Directory} from '@capacitor/filesystem';
import {DEFAULT,FABRICS,GARMENTS,COLOURS,BODY_PRESETS,LIMITS,normaliseDesign,encodeDesign,decodeDesign,parseCollection,parseFabrics,validImage} from './design.js';
import {getItem,setItem,loadImage,squareCanvas,fitCanvas,averageColour} from './media.js';
import {traceSketch,describeShape,classifyShape,fitSketch} from './sketch.js';

const $=(s)=>document.querySelector(s), $$=(s)=>[...document.querySelectorAll(s)];
const esc=(s)=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='drape-lookbook-v1', CURRENT='drape-current-v1';
let storageOK=true;
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
const MAX_FABRICS=16;let fabricsLoaded=false,fabricLibrary=[],currentSketch=null,sketchResult=null,pendingSketch=null;
let design=normaliseDesign(read(CURRENT,DEFAULT)), collection=[],filter='all',compare=new Set(),viewer=null,toastTimer,rebuildTimer;
try {const stored=read(KEY,[]);if(Array.isArray(stored))collection=parseCollection(JSON.stringify({schema:1,designs:stored}));}catch{collection=[];}
try{const shared=new URLSearchParams(location.hash.slice(1)).get('design');if(shared)design=decodeDesign(shared);}catch{setTimeout(()=>toast('That design link could not be read. A fresh design is open.'),500);}
const icons={
  aline:'<path d="M12 4h16l-2 17 9 24H5l9-24Z"/>',
  column:'<path d="M12 4h16l-2 17 3 24H11l3-24Z"/>',
  tshirt:'<path d="M12 8 4 14l5 9 4-2v24h14V21l4 2 5-9-8-6q-8 7-16 0Z"/>',
  trousers:'<path d="M11 5h18l3 40H22l-2-25-2 25H8Z"/>',
  skirt:'<path d="M12 13h16l8 32H4Z"/><path d="M12 17h16"/>'
};
function garmentIcon(id){return `<svg class="garment-icon" viewBox="0 0 40 50" fill="currentColor" fill-opacity=".19" stroke="currentColor" stroke-width="1.2" aria-hidden="true">${icons[id]}</svg>`;}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),4300);}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(collection));storageOK=true;return true;}catch{storageOK=false;toast('Browser storage is full or unavailable. Export your collection to keep it.');return false;}}
function persistCurrent(){try{localStorage.setItem(CURRENT,JSON.stringify(design));}catch{storageOK=false;}}
let renderedBodyType='';
function bodyFields(){
  if(renderedBodyType===design.bodyType)return;
  renderedBodyType=design.bodyType;
  const names={height:'Height',chest:design.bodyType==='women'?'Bust':'Chest',waist:'Waist',hips:'Hips',inseam:'Inside leg (inseam)',ribcage:'Ribcage (underbust)',shoulders:'Shoulder width'};
  const main=design.bodyType==='women'?['chest','waist','hips','height']:['chest','waist','inseam'];
  const extra=design.bodyType==='women'?['ribcage','inseam','shoulders']:['height','hips','shoulders'];
  const fields=keys=>keys.map(key=>`<label class="range-label" for="${key}">${names[key]}<output id="${key}-value"></output></label><input type="range" id="${key}" aria-label="${names[key]}" min="${LIMITS[key][0]}" max="${LIMITS[key][1]}" value="${design[key]}">`).join('');
  $('#body-measurements').innerHTML=fields(main);$('#body-extra').innerHTML=fields(extra);
}
function syncControls(){
  bodyFields();$('#body-type').value=design.bodyType;
  $('#length').min=GARMENTS[design.garment].minLength;$('#length').max=GARMENTS[design.garment].maxLength;
  $('#chest').min=design.bodyType==='women'?Math.max(LIMITS.chest[0],design.ribcage):LIMITS.chest[0];
  for(const key of ['length','flare','ease','height','chest','waist','hips','inseam','shoulders',...(design.bodyType==='women'?['ribcage']:[]),'weight','stretch','stiffness']){
    $(`#${key}`).value=design[key];$(`#${key}-value`).textContent=design[key]+({length:' cm',weight:' g/m²',ease:'',height:' cm',ribcage:' cm',chest:' cm',waist:' cm',hips:' cm',inseam:' cm',shoulders:' cm',flare:'%',stretch:'%',stiffness:'%'}[key]);
  }
  for(const key of ['textureScale','textureAngle']){$(`#${key}`).value=design[key];$(`#${key}-value`).textContent=design[key]+(key==='textureScale'?' cm':'°');}
  $('#textureMirror').checked=design.textureMirror;
  $('#pattern').value=design.pattern;renderPhotos();
  $$('[data-garment]').forEach(el=>{el.hidden=GARMENTS[el.dataset.garment].bodyType!==design.bodyType;const selected=el.dataset.garment===design.garment;el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',selected);});
  $$('[data-fabric]').forEach(el=>{const selected=el.dataset.fabric===design.fabric;el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',selected);});
  $$('[data-colour]').forEach(el=>{const selected=!design.texture&&el.dataset.colour===design.colour;el.classList.toggle('selected',selected);el.setAttribute('aria-pressed',selected);});
  $('#design-title').textContent={aline:'The A-line edit',column:'A quieter silhouette',skirt:'Room to move',tshirt:'The everyday T-shirt',trousers:'A clean, straight cut'}[design.garment];
}
function applyDesign(appearance=false){
  design=normaliseDesign(design);syncControls();persistCurrent();
  if(viewer){if(appearance)viewer.setAppearance(design);else{clearTimeout(rebuildTimer);rebuildTimer=setTimeout(()=>{viewer.setDesign(design);},80);}}
  if(design.texture&&viewer?.photo?.id!==design.texture)ensurePhoto(design.texture);
}
$('#garments').innerHTML=Object.entries(GARMENTS).map(([id,g])=>`<button class="garment-option" data-garment="${id}" aria-pressed="false">${garmentIcon(id)}<span><strong>${g.name}</strong><small>${g.type}</small></span></button>`).join('');
$('#fabrics').innerHTML=Object.entries(FABRICS).map(([id,f])=>`<button class="fabric-option" data-fabric="${id}" aria-pressed="false"><span class="fabric-swatch ${id}" aria-hidden="true"></span><span><strong>${f.name}</strong><small>${f.feel}</small></span></button>`).join('');
$('#colours').innerHTML=COLOURS.map(([name,hex])=>`<button class="swatch" style="--swatch:${hex}" data-colour="${hex}" aria-label="${name}" title="${name}" aria-pressed="false"></button>`).join('');
syncControls();

function page(name){
  const isStudio=name==='studio';$('#studio').hidden=!isStudio;$('#lookbook').hidden=isStudio;
  $$('.topnav [data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===name);if(b.dataset.page===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  if(!isStudio)renderLookbook();else if(viewer)requestAnimationFrame(()=>viewer.resize());
  window.scrollTo({top:0,behavior:'instant'});
}
function openDialog(title,content,wide=false){
  const dialog=$('#dialog');dialog.classList.toggle('compare-dialog',wide);dialog.innerHTML=`<div class="dialog-head"><h2>${esc(title)}</h2><button class="icon-button" data-close aria-label="Close dialog">×</button></div>${content}`;
  dialog.setAttribute('aria-label',title);if(!dialog.open)dialog.showModal();
}
const decisionLabels={shortlist:'Shortlist',revise:'Revise',reject:'Pass'};
function saveDialog(){
  clearTimeout(rebuildTimer);
  if(viewer && JSON.stringify(viewer.design)!==JSON.stringify(design))viewer.setDesign(design);
  openDialog('Give this idea a place.',`<form id="save-form"><label class="dialog-label" for="save-name">Design name</label><input class="dialog-input" id="save-name" required maxlength="80" value="${esc(GARMENTS[design.garment].name)} · ${esc(FABRICS[design.fabric].name)}"><label class="dialog-label">Your first impression</label><div class="decision-options"><label><input type="radio" name="decision" value="shortlist" checked>Shortlist</label><label><input type="radio" name="decision" value="revise">Revise</label><label><input type="radio" name="decision" value="reject">Pass</label></div><label class="dialog-label" for="save-notes">What would you change?</label><textarea class="dialog-input" id="save-notes" maxlength="1000" placeholder="A softer fabric, a little more length…"></textarea><p class="dialog-note">Saved in this browser only. Export from the lookbook to back up or share your collection.</p><div class="dialog-actions"><button type="button" class="secondary" data-close>Keep exploring</button><button class="primary" type="submit">Save to lookbook</button></div></form>`);
  $('#save-form').addEventListener('submit',e=>{
    e.preventDefault();if(collection.length>=24){toast('Your lookbook holds 24 designs. Export it, then remove a design to make room.');return;}
    const name=$('#save-name').value.trim();if(!name){$('#save-name').focus();return;}
    let image='';try{image=viewer?.snapshot()||'';}catch{}
    collection.unshift({id:crypto.randomUUID(),name,notes:$('#save-notes').value.trim(),decision:$('input[name=decision]:checked').value,date:new Date().toISOString(),design:{...design},image,sketch:currentSketch?.thumb||''});
    const saved=persist();updateCount();$('#dialog').close();toast(saved?'Saved to your lookbook.': 'Design kept for this session. Export it to keep a copy.');
  });
}
function updateCount(){$('#saved-count').textContent=collection.length;}
function renderLookbook(){
  updateCount();$$('[data-filter]').forEach(b=>b.classList.toggle('selected',b.dataset.filter===filter));
  const shown=collection.filter(c=>filter==='all'||c.decision===filter);
  $('#saved-grid').innerHTML=shown.length?shown.map(c=>`<article class="design-card"><div class="design-image">${c.image?`<img src="${c.image}" alt="${esc(c.name)} saved garment preview">`:`<div class="empty-state">${garmentIcon(c.design.garment)}</div>`}${c.sketch?`<img class="card-sketch" src="${c.sketch}" alt="Original sketch">`:''}<label class="compare-check"><input type="checkbox" data-compare="${c.id}" ${compare.has(c.id)?'checked':''} aria-label="Compare ${esc(c.name)}">Compare</label><span class="decision-badge ${c.decision}">${decisionLabels[c.decision]}</span></div><div class="design-card-content"><h2>${esc(c.name)}</h2><p>${GARMENTS[c.design.garment].name} · ${FABRICS[c.design.fabric].name}<br>${c.design.length} cm · ${esc(surfaceLabel(c.design))}</p>${c.notes?`<p class="card-notes">${esc(c.notes)}</p>`:''}<div class="card-actions"><button class="text-button" data-edit="${c.id}">Open in studio</button><button class="text-button" data-remove="${c.id}">Remove</button></div></div></article>`).join(''):`<div class="empty-state"><div class="empty-mark">d.</div><h2>${collection.length?'Nothing in this selection.':'Every collection starts with an idea.'}</h2><p>${collection.length?'Try another filter or save a new design.':'Explore a silhouette, try a fabric, then save your favourites here.'}</p><button class="primary" data-page="studio">Back to the studio</button></div>`;
  $('#compare').textContent=`Compare (${compare.size}/2)`;$('#compare').disabled=compare.size!==2;
}
function compareDialog(){
  const items=collection.filter(c=>compare.has(c.id));if(items.length!==2)return;
  const row=(label,fn)=>`<tr><th scope="row">${label}</th>${items.map(c=>`<td>${esc(fn(c))}</td>`).join('')}</tr>`;
  openDialog('A closer look.',`<table class="comparison"><thead><tr><th>Design</th>${items.map(c=>`<th scope="col">${esc(c.name)}</th>`).join('')}</tr></thead><tbody><tr><th>Preview</th>${items.map(c=>`<td>${c.image?`<img src="${c.image}" alt="${esc(c.name)}">`:'No image'}</td>`).join('')}</tr><tr><th>Sketch</th>${items.map(c=>`<td>${c.sketch?`<img src="${c.sketch}" alt="Sketch for ${esc(c.name)}">`:'—'}</td>`).join('')}</tr>${row('Decision',c=>decisionLabels[c.decision])}${row('Surface',c=>surfaceLabel(c.design))}${row('Silhouette',c=>GARMENTS[c.design.garment].name)}${row('Fabric',c=>FABRICS[c.design.fabric].name)}${row('Length',c=>c.design.length+' cm')}${row('Flare',c=>c.design.flare+'%')}${row('Added ease',c=>c.design.ease)}${row('Body model',c=>BODY_PRESETS[c.design.bodyType].name)}${row('Height',c=>c.design.height+' cm')}${row('Bust / chest',c=>c.design.chest+' cm')}${row('Waist',c=>c.design.waist+' cm')}${row('Hips',c=>c.design.hips+' cm')}${row('Inside leg',c=>c.design.inseam+' cm')}${row('Garment reference',c=>c.design.fitChest+' / '+c.design.fitWaist+' / '+c.design.fitHips+' cm')}${row('Weight setting',c=>c.design.weight+' g/m²')}${row('Stretch response',c=>c.design.stretch+'%')}${row('Bend stiffness',c=>c.design.stiffness+'%')}${row('Notes',c=>c.notes||'—')}</tbody></table><p class="dialog-note">Fabric responses are illustrative. Shortlist ideas here; approve real-world fit with a sample.</p>`,true);
}
function help(){openDialog('Before the first stitch.',`<div class="dialog-copy"><p><strong>Explore an idea in three steps.</strong></p><ol><li>Choose a body model and enter measurements. Then choose a garment, or start from a photographed flat sketch, and adjust its length, flare and ease.</li><li>Choose how the fabric moves with a preset, then photograph your own fabric and set how wide the photographed area is so the print appears at its real size. Rotate the model and use front, side and back views.</li><li>Save designs to your lookbook, add notes and choose two to compare.</li></ol><p><strong>What is real in this demo?</strong> A 3D garment mesh responds to gravity, stretch and bend constraints, with approximate mannequin collisions. Colour, surface pattern, camera controls and local saving work.</p><p><strong>Body shape:</strong> bust/chest, waist and hips are circumference targets for a smooth parametric body, not a scan. Selecting the men’s model switches to a crew-neck T-shirt and straight-trouser templates. Women’s controls prioritise bust, waist, hips and height; men’s controls prioritise chest, waist and inside-leg length. The women’s Bust control changes front projection only. Ribcage (underbust), under More proportions, changes the torso frame separately. Bust cannot be smaller than the ribcage. Changing measurements keeps the template cut fixed. Use “Refit template” to size the template to the new proportions.</p><p><strong>What is still experimental?</strong> Fabric presets are uncalibrated. These are supported preview templates, not sewn production patterns. Sketch tracing reads the outer outline of a flat drawing and matches it to the closest template; it does not read seams or create sewing patterns, and length follows the proportions of the drawing. A fabric photo changes the appearance only. There is no cloth self-collision, verified sizing, pressure analysis or walking simulation.</p><p>Use this prototype to explore and shortlist. It cannot certify fit, predict a particular textile reliably, or replace a physical sample.</p><p><strong>On your phone:</strong> open this demo in Chrome. You can add it to your home screen. The Android project uses the same interface; this browser demo is not an APK.</p><p>Your saved designs stay in this browser. Export the collection to keep a backup. A shared design link includes garment settings and body measurements, not your saved notes or lookbook.</p></div><div class="dialog-actions"><button class="primary" data-close>Explore the studio</button></div>`);}
async function download(url,filename){
  if(Capacitor.isNativePlatform()){
    const blob=await (await fetch(url)).blob();
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});
    const file=await Filesystem.writeFile({path:filename,data,directory:Directory.Cache});
    await Share.share({title:'Drape Studio export',files:[file.uri],dialogTitle:'Save or share your design'});
  }else{const link=document.createElement('a');link.href=url;link.download=filename;link.click();}
}

document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-close')){$('#dialog').close();return;}
  if(b.dataset.page){page(b.dataset.page);return;}
  if(b.dataset.garment){const g=GARMENTS[b.dataset.garment];design={...design,garment:b.dataset.garment,length:g.length,flare:g.flare,ease:g.ease};applyDesign();return;}
  if(b.dataset.fabric){const f=FABRICS[b.dataset.fabric];design={...design,fabric:b.dataset.fabric,weight:f.weight,stretch:f.stretch,stiffness:f.stiffness};applyDesign();return;}
  if(b.dataset.colour){design.colour=b.dataset.colour;design.texture='';applyDesign(true);return;}
  if(b.dataset.photo){const f=fabricLibrary.find(f=>f.id===b.dataset.photo);if(f){design.texture=f.id;design.textureScale=f.width||design.textureScale;applyDesign(true);}return;}
  if(b.dataset.width){$('#fabric-width').value=b.dataset.width;return;}
  if(b.dataset.view){viewer?.view(b.dataset.view);$$('[data-view]').forEach(v=>v.classList.toggle('selected',v===b));return;}
  if(b.hasAttribute('data-save')){saveDialog();return;}
  if(b.dataset.filter){filter=b.dataset.filter;renderLookbook();return;}
  if(b.dataset.edit){const c=collection.find(c=>c.id===b.dataset.edit);if(c){design={...c.design};applyDesign();page('studio');toast('Design opened. Saving creates a new version.');}return;}
  if(b.dataset.remove){const c=collection.find(c=>c.id===b.dataset.remove);if(!c)return;openDialog('Remove this saved design?',`<p class="dialog-copy">Remove “${esc(c.name)}” from this browser? Export your lookbook first if you want to keep a copy.</p><div class="dialog-actions"><button class="secondary" data-close>Keep design</button><button class="primary" data-confirm-remove="${c.id}">Remove design</button></div>`);return;}
  if(b.dataset.confirmRemove){collection=collection.filter(c=>c.id!==b.dataset.confirmRemove);compare.delete(b.dataset.confirmRemove);persist();$('#dialog').close();renderLookbook();toast('Design removed.');return;}
  switch(b.id){
    case 'help':case 'limits':help();break;
    case 'reset':design={...DEFAULT};applyDesign();showSketch(null);if(viewer){viewer.breeze=false;viewer.running=true;viewer.setWire(false);viewer.showBodyOnly(false);viewer.view('front');}$('#body-only').checked=false;$('#breeze').checked=false;$('#pause').textContent='Ⅱ';$('#pause').setAttribute('aria-label','Pause simulation');$('#pause').setAttribute('aria-pressed','false');$('#wireframe').setAttribute('aria-pressed','false');toast('Fresh canvas. Default design restored.');break;
    case 'refit':design.fitChest=design.chest;design.fitRibcage=design.ribcage;design.fitWaist=design.waist;design.fitHips=design.hips;applyDesign();toast('Template proportions refitted. This is not a production pattern.');break;
    case 'zoom-in':viewer?.zoom(.9);break;
    case 'zoom-out':viewer?.zoom(1.1);break;
    case 'wireframe':if(viewer){viewer.setWire(!viewer.wire);b.setAttribute('aria-pressed',viewer.wire);}break;
    case 'pause':if(viewer){viewer.running=!viewer.running;b.textContent=viewer.running?'Ⅱ':'▷';b.setAttribute('aria-pressed',!viewer.running);b.setAttribute('aria-label',viewer.running?'Pause simulation':'Resume simulation');}break;
    case 'compare':compareDialog();break;
    case 'download':if(viewer){try{await download(viewer.png(),'drape-studio-preview.png');toast('Image export requested.');}catch{toast('Image export was cancelled or could not complete.');}}else toast('3D preview is needed to export an image.');break;
    case 'share':{
      const url=new URL(Capacitor.isNativePlatform()?'https://enquiries-eng.github.io/drape-studio-demo/':location.href);url.hash=new URLSearchParams({design:encodeDesign(design)}).toString();
      if(Capacitor.isNativePlatform()){try{await Share.share({title:'My Drape Studio design',url:url.href,dialogTitle:'Share design settings'});}catch{toast('Sharing was cancelled or could not complete.');}break;}
      if(!['http:','https:'].includes(url.protocol)){toast('Share the public GitHub demo link from the browser version.');break;}
      try{await navigator.clipboard.writeText(url.href);toast(design.texture?'Link copied. Fabric photos stay on this device, so the link shows plain colour.':'Link copied. It includes garment settings and body measurements.');}
      catch{openDialog('Share this design.',`<p class="dialog-copy">Copy this link to share the current design settings. Your notes and lookbook remain private.</p><label class="dialog-label" for="share-url">Design link</label><input id="share-url" class="dialog-input" readonly value="${esc(url.href)}">`);$('#share-url').select();}break;
    }
    case 'export':{
      if(!collection.length){toast('Save a design before exporting your lookbook.');break;}
      const blob=new Blob([JSON.stringify({schema:1,app:'Drape Studio',exportedAt:new Date().toISOString(),designs:collection,fabrics:fabricLibrary.filter(f=>collection.some(c=>c.design.texture===f.id)).map(({id,name,image})=>({id,name,image}))},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);try{await download(url,'drape-studio-lookbook.json');toast('Collection export requested.');}catch{toast('Export was cancelled or could not complete.');}finally{setTimeout(()=>URL.revokeObjectURL(url),3000);}break;
    }
    case 'import':$('#import-file').click();break;
    case 'fabric-camera':$('#fabric-camera-input').click();break;
    case 'fabric-pick':$('#fabric-file-input').click();break;
    case 'sketch-start':case 'sketch-again':sketchIntro();break;
    case 'sketch-camera':$('#sketch-camera-input').click();break;
    case 'sketch-pick':$('#sketch-file-input').click();break;
    case 'sketch-hide':showSketch(null);break;
    case 'sketch-apply':applySketch();break;
    case 'photo-off':design.texture='';applyDesign(true);break;
    case 'photo-delete':{const f=fabricLibrary.find(f=>f.id===design.texture);if(!f)break;openDialog('Delete this fabric photo?',`<p class="dialog-copy">Remove “${esc(f.name)}” from this device? Saved designs that use it will show plain colour.</p><div class="dialog-actions"><button class="secondary" data-close>Keep photo</button><button class="primary" id="photo-delete-confirm">Delete photo</button></div>`);break;}
    case 'photo-delete-confirm':fabricLibrary=fabricLibrary.filter(f=>f.id!==design.texture);saveFabrics();design.texture='';applyDesign(true);$('#dialog').close();toast('Fabric photo deleted.');break;
  }
});
document.addEventListener('input',e=>{const input=e.target;if(!input.matches('input[type=range]')||!Object.hasOwn(LIMITS,input.id))return;const previousHeight=design.height;design[input.id]=Number(input.value);if(input.id==='height'&&design.bodyType==='women')design.inseam=Math.round(design.inseam*design.height/previousHeight);if(input.id.startsWith('texture')){applyDesign(true);rememberWidth();}else applyDesign();});
$('#body-type').addEventListener('change',()=>{const type=$('#body-type').value,{name,...measurements}=BODY_PRESETS[type];design={...design,...measurements,bodyType:type,garment:type==='men'?'tshirt':'aline',length:type==='men'?66:98,flare:type==='men'?8:65,ease:type==='men'?18:12,fitChest:measurements.chest,fitRibcage:measurements.ribcage,fitWaist:measurements.waist,fitHips:measurements.hips};applyDesign();});
$('#body-only').addEventListener('change',()=>viewer?.showBodyOnly($('#body-only').checked));
$('#pattern').addEventListener('change',()=>{design.pattern=$('#pattern').value;design.texture='';applyDesign(true);});
$('#textureMirror').addEventListener('change',()=>{design.textureMirror=$('#textureMirror').checked;applyDesign(true);});
$('#breeze').addEventListener('change',()=>{if(viewer)viewer.breeze=$('#breeze').checked;});
$('#saved-grid').addEventListener('change',e=>{
  const id=e.target.dataset.compare;if(!id)return;
  if(e.target.checked){if(compare.size===2){e.target.checked=false;toast('Choose two designs to compare.');return;}compare.add(id);}else compare.delete(id);
  $('#compare').textContent=`Compare (${compare.size}/2)`;$('#compare').disabled=compare.size!==2;
});
$('#import-file').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{if(file.size>9_000_000)throw new Error('Choose a collection smaller than 9 MB.');const text=await file.text(),imported=parseCollection(text);for(const f of parseFabrics(text))if(!fabricLibrary.some(x=>x.id===f.id)&&fabricLibrary.length<MAX_FABRICS)fabricLibrary.push({...f,width:20});saveFabrics();if(collection.length+imported.length>24)throw new Error('Import would exceed 24 designs. Export and remove some existing designs first.');collection=[...imported,...collection];const saved=persist();filter='all';renderLookbook();toast(saved?`Imported ${imported.length} design${imported.length===1?'':'s'}.`:'Imported for this session. Export to keep a copy.');}catch(error){toast(error instanceof SyntaxError?'That file is not valid JSON.':error.message);}finally{e.target.value='';}
});

// ---- Fabric photos ----
function surfaceLabel(d){if(d.texture){const f=fabricLibrary.find(f=>f.id===d.texture);return (f?f.name:'Fabric photo')+` · ${d.textureScale} cm repeat`;}return d.pattern==='solid'?'Solid colour':d.pattern==='stripe'?'Fine stripe':'Woven check';}
function renderPhotos(){
  const grid=$('#photo-fabrics');if(!grid)return;
  grid.innerHTML=fabricLibrary.map(f=>`<button class="photo-chip${f.id===design.texture?' selected':''}" data-photo="${f.id}" aria-pressed="${f.id===design.texture}" title="${esc(f.name)}"><img src="${f.image}" alt="${esc(f.name)}"></button>`).join('');
  $('#photo-controls').hidden=!fabricLibrary.some(f=>f.id===design.texture);
}
async function saveFabrics(){const ok=await setItem('fabrics',fabricLibrary);renderPhotos();if(!ok)toast('Fabric photos are kept for this session only. Browser storage is unavailable.');}
let widthTimer;function rememberWidth(){clearTimeout(widthTimer);widthTimer=setTimeout(()=>{const f=fabricLibrary.find(f=>f.id===design.texture);if(f&&f.width!==design.textureScale){f.width=design.textureScale;saveFabrics();}},400);}
async function ensurePhoto(id){
  const f=fabricLibrary.find(f=>f.id===id);
  if(!f){if(fabricsLoaded&&design.texture===id){design.texture='';applyDesign(true);}return;}
  try{const img=await loadImage(f.image),canvas=squareCanvas(img,512);if(design.texture===id&&viewer)viewer.setPhoto({id,canvas,average:averageColour(canvas)});}
  catch{toast('That fabric photo could not be loaded.');}
}
async function fabricDialog(file){
  let img;try{img=await loadImage(file);}catch(e){toast(e.message);return;}
  const canvas=squareCanvas(img,512),preview=canvas.toDataURL('image/jpeg',.86);
  openDialog('How big is this piece of fabric?',`<form id="fabric-form"><img class="fabric-preview" src="${preview}" alt="Cropped fabric photo"><p class="dialog-note">The centre square of your photo is used. Enter how wide that square is in real life — measure with a ruler, or put one in the photo.</p><label class="dialog-label" for="fabric-name">Fabric name</label><input class="dialog-input" id="fabric-name" maxlength="60" required value="Fabric ${fabricLibrary.length+1}"><label class="dialog-label" for="fabric-width">Width shown (cm)</label><input class="dialog-input" id="fabric-width" type="number" inputmode="decimal" min="3" max="150" step="1" required value="20"><div class="quick-widths"><button type="button" class="secondary" data-width="10">Close-up · 10</button><button type="button" class="secondary" data-width="21">A4 width · 21</button><button type="button" class="secondary" data-width="30">30</button><button type="button" class="secondary" data-width="60">Large · 60</button></div><p class="dialog-note">You can fine-tune the size on the model afterwards. Photos stay on this device.</p><div class="dialog-actions"><button type="button" class="secondary" data-close>Cancel</button><button class="primary" type="submit">Use this fabric</button></div></form>`);
  $('#fabric-form').addEventListener('submit',async e=>{
    e.preventDefault();
    if(fabricLibrary.length>=MAX_FABRICS){toast(`You can keep ${MAX_FABRICS} fabric photos. Delete one to add another.`);return;}
    const width=Math.max(3,Math.min(150,Math.round(Number($('#fabric-width').value)||20)));
    const id='f-'+(crypto.randomUUID?.()||Date.now().toString(36)).toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,30);
    fabricLibrary.unshift({id,name:$('#fabric-name').value.trim().slice(0,60)||'Fabric photo',image:preview,width});
    await saveFabrics();$('#dialog').close();
    design.texture=id;design.textureScale=width;design.textureAngle=0;applyDesign(true);
    toast('Fabric applied. Adjust “Width shown in photo” if the print looks too big or small.');
  },{once:true});
}
for(const id of ['#fabric-camera-input','#fabric-file-input'])$(id).addEventListener('change',e=>{const file=e.target.files?.[0];e.target.value='';if(file)fabricDialog(file);});

// ---- Sketches ----
function showSketch(sketch){
  currentSketch=sketch;$('#sketch-card').hidden=!sketch;if(sketch)$('#sketch-card-image').src=sketch.thumb;
  setItem('sketch',sketch);
}
function sketchIntro(message=''){
  openDialog('Start from a sketch.',`<div class="dialog-copy">${message?`<p class="dialog-error" role="alert">${esc(message)}</p>`:''}<p>Draw the garment on its own, front view, as a closed outline in dark pen on plain paper (a “flat”). Then photograph it straight on.</p><p>The studio traces the outline, picks the closest garment — dress, skirt, T-shirt or trousers — and sets its length and flare on the model. Draw it roughly to scale: length comes from the drawing’s proportions.</p></div><div class="dialog-actions"><button class="secondary" id="sketch-pick">Choose image</button><button class="primary" id="sketch-camera">Take photo</button></div>`);
}
const garmentNames=id=>GARMENTS[id].name;
function renderSketchResult(){
  const {fit,shape,trace,canvas}=sketchResult,d=fit.design;
  openDialog('Here’s what we traced.',`<div class="sketch-result"><canvas id="sketch-trace" width="${canvas.width}" height="${canvas.height}" aria-label="Your sketch with the traced outline shaded"></canvas><div><label class="dialog-label" for="sketch-garment">Closest garment</label><select id="sketch-garment" class="dialog-input">${Object.keys(GARMENTS).map(id=>`<option value="${id}"${id===fit.garment?' selected':''}>${garmentNames(id)}${id===classifyShape(shape)?' (detected)':''}</option>`).join('')}</select><ul class="sketch-facts"><li>Length: <strong>${d.length} cm</strong></li><li>Hem flare: <strong>${d.flare}%</strong></li><li>Model: <strong>${BODY_PRESETS[d.bodyType].name}’s</strong>${fit.switchedBody?' — this garment uses the other model, so it will switch':''}</li></ul><p class="dialog-note">Shaded area = the outline we read. If it missed part of the garment, close the gaps in the drawing and try again. Your colour and fabric choices are kept.</p></div></div><div class="dialog-actions"><button class="secondary" id="sketch-again">Try another sketch</button><button class="primary" id="sketch-apply">Put it on the model</button></div>`,true);
  const ctx=$('#sketch-trace').getContext('2d');ctx.drawImage(canvas,0,0);
  const overlay=ctx.getImageData(0,0,canvas.width,canvas.height);for(let i=0;i<trace.mask.length;i++)if(trace.mask[i]){const o=i*4;overlay.data[o]=overlay.data[o]*.55+116*.45;overlay.data[o+1]=overlay.data[o+1]*.55+88*.45;overlay.data[o+2]=overlay.data[o+2]*.55+160*.45;}
  ctx.putImageData(overlay,0,0);
  $('#sketch-garment').addEventListener('change',e=>{sketchResult.fit=fitSketch(shape,design,e.target.value);renderSketchResult();});
}
async function readSketch(file){
  openDialog('Reading your sketch…','<div class="dialog-copy"><p>Tracing the outline and matching it to the model.</p></div>');
  try{
    const img=await loadImage(file),canvas=fitCanvas(img,320),data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    await new Promise(r=>setTimeout(r,30));
    const trace=traceSketch(data),shape=describeShape(trace),fit=fitSketch(shape,design);
    sketchResult={trace,shape,fit,canvas,thumb:fitCanvas(img,240).toDataURL('image/jpeg',.8)};renderSketchResult();
  }catch(error){sketchIntro(error.message||'That sketch could not be read.');}
}
function applySketch(){
  if(!sketchResult)return;const {fit,thumb}=sketchResult;
  design={...fit.design,colour:design.colour,pattern:design.pattern,fabric:design.fabric,weight:design.weight,stretch:design.stretch,stiffness:design.stiffness,texture:design.texture,textureScale:design.textureScale,textureAngle:design.textureAngle,textureMirror:design.textureMirror};
  applyDesign();showSketch({thumb:validImage(thumb,200_000),garment:fit.garment});$('#dialog').close();
  toast(fit.switchedBody?`Sketch applied as ${garmentNames(fit.garment)} on the ${BODY_PRESETS[design.bodyType].name.toLowerCase()}’s model.`:`Sketch applied as ${garmentNames(fit.garment)}. Fine-tune with the sliders.`);
  sketchResult=null;
}
for(const id of ['#sketch-camera-input','#sketch-file-input'])$(id).addEventListener('change',e=>{const file=e.target.files?.[0];e.target.value='';if(file)readSketch(file);});
$('#dialog').addEventListener('click',e=>{if(e.target===$('#dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
updateCount();
try{viewer=new Viewer($('#viewer'),design,status=>$('#fabric-status').textContent=status);$('#loading').remove();}
catch(error){console.error('3D preview unavailable:',error);$('#loading')?.remove();$('#viewer').innerHTML='<div class="error-state"><h2>3D needs a little more support.</h2><p>Open this demo in an up-to-date browser with WebGL 2 and hardware acceleration enabled.</p><p>You can still explore settings and save design ideas on this device.</p></div>';$('#fabric-status').textContent='3D unavailable on this device';}
Promise.all([getItem('fabrics',[]),getItem('sketch',null)]).then(([fabrics,sketch])=>{
  if(Array.isArray(fabrics))fabricLibrary=fabrics.filter(f=>f&&typeof f.id==='string'&&validImage(f.image,1_500_000)).slice(0,MAX_FABRICS);
  fabricsLoaded=true;renderPhotos();if(design.texture)ensurePhoto(design.texture);
  if(sketch&&validImage(sketch.thumb,200_000)){currentSketch=sketch;$('#sketch-card').hidden=false;$('#sketch-card-image').src=sketch.thumb;}
});
if('serviceWorker' in navigator && location.protocol==='https:' && !Capacitor.isNativePlatform()){navigator.serviceWorker.register('./sw.js').catch(()=>{});}
