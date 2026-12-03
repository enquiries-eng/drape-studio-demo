import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Cloth, bodyRadius } from './cloth.js';
import { FABRICS } from './design.js';
import { CanvasRenderer } from './canvas-renderer.js';

export class Viewer {
  constructor(container, design, onStatus) {
    this.container=container; this.onStatus=onStatus;this.running=true;this.breeze=false;this.wire=false;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#edf0f3');
    try{this.renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});}
    catch{this.renderer=new CanvasRenderer();this.onStatus=status=>onStatus('Compatibility view · '+status);}
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.7));
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.25;
    this.renderer.domElement.setAttribute('aria-label','Interactive 3D mannequin and garment. Drag to rotate or use the view buttons.');
    this.renderer.domElement.setAttribute('role','img');container.append(this.renderer.domElement);
    this.camera=new THREE.PerspectiveCamera(34,1,.05,30);
    this.camera.position.set(1.55,1.24,3.4);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.target.set(0,.9,0);this.controls.enableDamping=true;this.controls.enablePan=false;
    this.controls.minDistance=2.25;this.controls.maxDistance=5;this.controls.minPolarAngle=.55;this.controls.maxPolarAngle=1.8;
    this.scene.add(new THREE.HemisphereLight(0xffffff,0x9b9eac,2.3));
    const key=new THREE.DirectionalLight(0xffffff,3.3);key.position.set(-2.5,4,3);key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-2;key.shadow.camera.right=2;key.shadow.camera.top=2;key.shadow.camera.bottom=-2;
    key.shadow.bias=-.0005;key.shadow.normalBias=.015;this.scene.add(key);
    const rim=new THREE.DirectionalLight(0xd6dcff,2.1);rim.position.set(2,2,-3);this.scene.add(rim);
    const stage=new THREE.Mesh(new THREE.CylinderGeometry(.49,.52,.035,96),new THREE.MeshStandardMaterial({color:'#dce1e6',roughness:.8}));
    stage.position.y=-.018;stage.receiveShadow=true;this.scene.add(stage);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:'#edf0f3',roughness:1}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-.04;floor.receiveShadow=true;floor.userData.skipSoftware=true;this.scene.add(floor);
    const ring=new THREE.Mesh(new THREE.RingGeometry(.64,.642,96),new THREE.MeshBasicMaterial({color:'#c9d0d8',side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=-.035;this.scene.add(ring);
    this.avatarMaterial=new THREE.MeshStandardMaterial({color:'#c8ced4',roughness:.65,metalness:.08});
    this.clothMaterial=new THREE.MeshPhysicalMaterial({side:THREE.DoubleSide,roughness:.75,metalness:0,sheen:.8,sheenRoughness:.75});
    this.setDesign(design);
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);this.resize();
    this.last=0;this.accumulator=0;this.frames=0;
    this.renderer.setAnimationLoop((now)=>this.animate(now));
    this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.onStatus('Graphics paused — reload to recover');});
  }
  disposeObject(object){object.traverse(o=>{if(o.geometry)o.geometry.dispose();});this.scene.remove(object);}
  createAvatar(size) {
    if(this.avatar)this.disposeObject(this.avatar);
    this.avatar=new THREE.Group();this.scene.add(this.avatar);
    const ellipsoid=(x,y,z,sx,sy,sz)=>{
      const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,28,20),this.avatarMaterial);
      mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;this.avatar.add(mesh);
    };
    const vertices=[],indices=[],segments=48,rows=70;
    for(let r=0;r<=rows;r++){
      const y=.8+r/rows*.66, radius=bodyRadius(y,size);
      for(let s=0;s<=segments;s++){
        const a=s/segments*Math.PI*2;vertices.push(Math.sin(a)*radius,y,Math.cos(a)*radius*.68);
        if(r<rows&&s<segments){const i=r*(segments+1)+s;indices.push(i,i+1,i+segments+1,i+1,i+segments+2,i+segments+1);}
      }
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
    const torso=new THREE.Mesh(geo,this.avatarMaterial);torso.castShadow=true;torso.receiveShadow=true;this.avatar.add(torso);
    ellipsoid(0,1.475,0,.055*size,.07,.052*size);ellipsoid(0,1.64,0,.086,.124,.083);
    for(const side of [-1,1]){
      ellipsoid(side*.09*size,.67,0,.078*size,.245,.077*size);
      ellipsoid(side*.09*size,.29,0,.053*size,.22,.057*size);
      ellipsoid(side*.09*size,.041,.043,.061*size,.044,.117);
      const upper=new THREE.Mesh(new THREE.CapsuleGeometry(.043*size,.23,8,20),this.avatarMaterial);
      upper.position.set(side*.245*size,1.27,0);upper.rotation.z=side*.24;upper.castShadow=true;this.avatar.add(upper);
      const lower=new THREE.Mesh(new THREE.CapsuleGeometry(.032*size,.22,8,20),this.avatarMaterial);
      lower.position.set(side*.315*size,1.02,.005);lower.rotation.z=side*.27;lower.castShadow=true;this.avatar.add(lower);
      ellipsoid(side*.354*size,.855,.013,.031*size,.066,.022);
    }
  }
  setDesign(design) {
    this.design={...design};this.createAvatar(design.body/100);
    if(this.garment){this.garment.geometry.dispose();this.scene.remove(this.garment);}
    this.cloth=new Cloth(design);this.accumulator=0;
    const {columns,rows}=this.cloth,positions=new Float32Array((columns+1)*(rows+1)*3),uv=[],indices=[];
    for(let r=0;r<=rows;r++)for(let c=0;c<=columns;c++) {
      uv.push(c/columns,r/rows);
      if(r<rows&&c<columns){const i=r*(columns+1)+c;indices.push(i,i+columns+1,i+1,i+1,i+columns+1,i+columns+2);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
    this.garment=new THREE.Mesh(geometry,this.clothMaterial);this.garment.castShadow=true;this.garment.receiveShadow=true;this.garment.frustumCulled=false;this.scene.add(this.garment);
    this.setAppearance(design);this.updateGeometry();this.onStatus('Settling fabric…');
  }
  setAppearance(design) {
    this.design={...design};this.clothMaterial.color.set(design.colour);this.clothMaterial.sheenColor.set(design.colour);
    this.clothMaterial.roughness=FABRICS[design.fabric].roughness;
    if(this.clothMaterial.map)this.clothMaterial.map.dispose();
    this.clothMaterial.map=null;
    if(design.pattern!=='solid'){
      const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,128,128);ctx.fillStyle='#8c8c8c';ctx.fillRect(0,0,32,128);
      if(design.pattern==='check'){ctx.fillStyle='#b4b4b4';ctx.fillRect(0,0,128,32);}
      const tex=new THREE.CanvasTexture(c);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(9,12);tex.colorSpace=THREE.SRGBColorSpace;
      this.clothMaterial.map=tex;
    }
    this.clothMaterial.needsUpdate=true;
  }
  updateGeometry(){
    const {columns,rows,positions}=this.cloth,arr=this.garment.geometry.attributes.position.array;
    for(let r=0;r<=rows;r++)for(let c=0;c<=columns;c++){
      const source=(r*columns+c%columns)*3,dest=(r*(columns+1)+c)*3;
      arr[dest]=positions[source];arr[dest+1]=positions[source+1];arr[dest+2]=positions[source+2];
    }
    this.garment.geometry.attributes.position.needsUpdate=true;this.garment.geometry.computeVertexNormals();
  }
  animate(now){
    const elapsed=Math.min((now-(this.last||now))/1000,.05);this.last=now;
    if(!document.hidden && this.running){
      this.accumulator=Math.min(this.accumulator+elapsed,.05);
      let steps=0;while(this.accumulator>=1/90 && steps<4){this.cloth.step(1/90,this.breeze?1:0);this.accumulator-=1/90;steps++;}
      if(steps)this.updateGeometry();
    }
    if(this.frames++%50===0)this.onStatus(!this.running?'Simulation paused':this.cloth.time<2?'Settling fabric…':this.breeze?'Breeze on · experimental':'Fabric settled · experimental');
    this.controls.update();this.renderer.render(this.scene,this.camera);
  }
  resize(){const {width,height}=this.container.getBoundingClientRect();if(!width||!height)return;this.camera.aspect=width/height;this.camera.updateProjectionMatrix();this.renderer.setSize(width,height);}
  view(name){const distance=3.75;const angle={front:0,side:Math.PI/2,back:Math.PI}[name]??.45;this.camera.position.set(Math.sin(angle)*distance,1.16,Math.cos(angle)*distance);this.controls.target.set(0,.9,0);this.controls.update();}
  zoom(amount){this.camera.position.sub(this.controls.target).multiplyScalar(amount).add(this.controls.target);this.controls.update();}
  setWire(enabled){this.wire=enabled;this.clothMaterial.wireframe=enabled;}
  snapshot(){this.renderer.render(this.scene,this.camera);const canvas=document.createElement('canvas');canvas.width=380;canvas.height=440;const ctx=canvas.getContext('2d');ctx.fillStyle='#edf0f3';ctx.fillRect(0,0,380,440);const src=this.renderer.domElement;const scale=Math.min(380/src.width,440/src.height),w=src.width*scale,h=src.height*scale;ctx.drawImage(src,(380-w)/2,(440-h)/2,w,h);return canvas.toDataURL('image/jpeg',.84);}
  png(){this.renderer.render(this.scene,this.camera);return this.renderer.domElement.toDataURL('image/png');}
}
