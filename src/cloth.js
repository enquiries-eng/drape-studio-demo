import { normaliseDesign } from './design.js';
import {bodyProfile,bodySection,legSection} from './body.js';

// Small position-based cloth demonstrator. Parameters are relative and uncalibrated.
// It does not implement self-collision, cutting/sewing, measured textile calibration,
// pressure analysis, or production pattern reconstruction.
export class Cloth {
  constructor(design, columns=48, rows=30) {
    this.design = normaliseDesign(design);
    this.columns=columns; this.rows=rows; this.count=columns*(rows+1);
    this.positions=new Float32Array(this.count*3);
    this.previous=new Float32Array(this.count*3);
    this.rest=new Float32Array(this.count*3);
    this.pinned=new Uint8Array(this.count);
    this.constraints=[]; this.time=0; this.ticks=0;
    const d=this.design;
    this.body=bodyProfile(d);this.fitBody=bodyProfile(d,true);
    const top=this.body.garmentTop,fit=this.fitBody;
    for(let row=0;row<=rows;row++) {
      const t=row/rows, y=top-t*d.length/100;
      let radius;
      const section=bodySection(y,fit);
      if(y>=fit.hipY && section)radius=section.rx+.012+d.ease/1800;
      else radius=fit.hips+.012+d.ease/1300+d.flare/100*Math.max(0,fit.hipY-y)*.38;
      const depth=section&&y>=fit.hipY?section.rz+.012+d.ease/1800:radius*.74;
      for(let col=0;col<columns;col++) {
        const theta=col/columns*Math.PI*2;
        const pleat=Math.sin(theta*12)*(.002+t*t*.009);
        const idx=(row*columns+col)*3;
        this.positions[idx]=Math.sin(theta)*(radius+pleat);
        this.positions[idx+1]=y;
        this.positions[idx+2]=Math.cos(theta)*(depth+pleat);
        if(row===0) this.pinned[row*columns+col]=1;
      }
    }
    this.rest.set(this.positions); this.previous.set(this.positions);
    this.support=this.positions.slice(0,columns*3);
    const supportSection=bodySection(top,this.body);
    if(supportSection)for(let c=0;c<columns;c++){
      const k=c*3,rx=supportSection.rx+.009,rz=supportSection.rz+.009;
      const distance=Math.sqrt((this.support[k]/rx)**2+(this.support[k+2]/rz)**2);
      if(distance<1&&distance>0){this.support[k]/=distance;this.support[k+2]/=distance;}
    }
    const add=(a,b,kind)=>{
      let dist=0; for(let k=0;k<3;k++)dist+=(this.rest[a*3+k]-this.rest[b*3+k])**2;
      this.constraints.push({a,b,length:Math.sqrt(dist),kind,lambda:0});
    };
    for(let row=0;row<=rows;row++)for(let col=0;col<columns;col++) {
      const a=row*columns+col, next=row*columns+(col+1)%columns;
      add(a,next,0); add(a,row*columns+(col+2)%columns,2);
      if(row<rows) {add(a,a+columns,0);add(a,next+columns,1);add(next,a+columns,1);}
      if(row<rows-1) add(a,a+columns*2,2);
    }
  }
  step(dt=1/90, breeze=0) {
    // Fixed step and capped external caller prevent tab-resume instability.
    dt=Math.min(1/60,Math.max(1/240,dt));
    const d=this.design,p=this.positions,prev=this.previous;
    const invMass=140/d.weight;
    const compliance=[.00000015+d.stretch/100*.000008,.000003+d.stretch/100*.000018,.000002+(1-d.stiffness/100)**3*.004];
    this.time+=dt; this.ticks++;
    for(let i=0;i<this.count;i++)if(!this.pinned[i]) {
      const k=i*3;
      for(let axis=0;axis<3;axis++) {
        const now=p[k+axis];
        let acc=axis===1 ? -9.81 : 0;
        if(axis===2) acc=breeze*(Math.sin(this.time*3+i*.025)*1.1+1.5)*invMass;
        p[k+axis]=now+(now-prev[k+axis])*.985+acc*dt*dt;
        prev[k+axis]=now;
      }
    }
    for(const c of this.constraints)c.lambda=0;
    for(let iteration=0;iteration<6;iteration++) {
      for(const c of this.constraints) {
        const a=c.a*3,b=c.b*3,wa=this.pinned[c.a]?0:invMass,wb=this.pinned[c.b]?0:invMass;
        if(wa+wb===0)continue;
        const x=p[a]-p[b], y=p[a+1]-p[b+1], z=p[a+2]-p[b+2];
        const len=Math.sqrt(x*x+y*y+z*z);
        if(len<1e-8)continue;
        const alpha=compliance[c.kind]/(dt*dt);
        const dl=(-(len-c.length)-alpha*c.lambda)/(wa+wb+alpha);
        c.lambda+=dl;
        const s=dl/len;
        p[a]+=wa*s*x;p[a+1]+=wa*s*y;p[a+2]+=wa*s*z;
        p[b]-=wb*s*x;p[b+1]-=wb*s*y;p[b+2]-=wb*s*z;
      }
      this.collide();
      for(let i=0;i<this.columns*3;i++)p[i]=this.support[i];
    }
  }
  collide() {
    const p=this.positions;
    for(let i=this.columns;i<this.count;i++) {
      const k=i*3,y=p[k+1];
      const section=bodySection(y,this.body);
      if(section) {
        const rx=section.rx+.009,rz=section.rz+.009;
        const len=Math.sqrt((p[k]/rx)**2+(p[k+2]/rz)**2);
        if(len<1 && len>1e-6){p[k]/=len;p[k+2]/=len;}
      }
      // Lower-body capsule approximation. No cloth self-collision is claimed.
      const leg=legSection(y,this.body);
      if(leg)for(const side of [-1,1]) {
        const cx=side*this.body.legSpread, rxLeg=leg.rx+.006;
        const dx=p[k]-cx, dz=p[k+2];
        const len=Math.sqrt((dx/rxLeg)**2+(dz/(leg.rz+.006))**2);
        if(len<1 && len>1e-6){p[k]=cx+dx/len;p[k+2]=dz/len;}
      }
      p[k+1]=Math.max(.035,p[k+1]);
    }
  }
  maxStretch() {
    let max=1;
    for(const c of this.constraints)if(c.kind===0) {
      let len=0;for(let k=0;k<3;k++)len+=(this.positions[c.a*3+k]-this.positions[c.b*3+k])**2;
      max=Math.max(max,Math.sqrt(len)/c.length);
    }
    return max;
  }
}
