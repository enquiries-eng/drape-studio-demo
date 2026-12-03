import { GARMENTS, normaliseDesign } from './design.js';

// Small position-based cloth demonstrator. Parameters are relative and uncalibrated.
// It does not implement self-collision, cutting/sewing, measured textile calibration,
// pressure analysis, or production pattern reconstruction.
export function bodyRadius(y, size=1) {
  const profile = [[.80,.135],[.88,.185],[.96,.174],[1.04,.132],[1.12,.142],[1.23,.184],[1.34,.183],[1.41,.20],[1.46,.16]];
  if(y<profile[0][0] || y>profile.at(-1)[0]) return 0;
  for(let i=1;i<profile.length;i++) if(y<=profile[i][0]) {
    const [ya,ra]=profile[i-1], [yb,rb]=profile[i];
    return (ra+(rb-ra)*(y-ya)/(yb-ya))*size;
  }
  return 0;
}
export class Cloth {
  constructor(design, columns=48, rows=30) {
    this.design = normaliseDesign(design);
    this.columns=columns; this.rows=rows; this.count=columns*(rows+1);
    this.positions=new Float32Array(this.count*3);
    this.previous=new Float32Array(this.count*3);
    this.rest=new Float32Array(this.count*3);
    this.pinned=new Uint8Array(this.count);
    this.constraints=[]; this.time=0; this.ticks=0;
    const d=this.design, top=GARMENTS[d.garment].top, size=d.body/100;
    for(let row=0;row<=rows;row++) {
      const t=row/rows, y=top-t*d.length/100;
      let radius;
      if(d.garment==='skirt') radius=(.144 + .11*t + .15*d.flare/100*t)*size + d.ease/1200;
      else if(y>=1.02) radius=bodyRadius(y,size)+.012+d.ease/1800;
      else radius=(.155+.035*Math.min(1,(1.02-y)/.2)+d.flare/100*(1.02-y)*.33)*size+d.ease/1300;
      for(let col=0;col<columns;col++) {
        const theta=col/columns*Math.PI*2;
        const pleat=Math.sin(theta*12)*(.002+t*t*.009);
        const idx=(row*columns+col)*3;
        this.positions[idx]=Math.sin(theta)*(radius+pleat);
        this.positions[idx+1]=y;
        this.positions[idx+2]=Math.cos(theta)*(radius*.68+pleat);
        if(row===0) this.pinned[row*columns+col]=1;
      }
    }
    this.rest.set(this.positions); this.previous.set(this.positions);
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
      for(let i=0;i<this.columns*3;i++)p[i]=this.rest[i];
    }
  }
  collide() {
    const p=this.positions,size=this.design.body/100;
    for(let i=this.columns;i<this.count;i++) {
      const k=i*3,y=p[k+1];
      let rx=bodyRadius(y,size);
      if(rx>0) {
        rx+=.009;
        const rz=rx*.68+.008;
        const len=Math.sqrt((p[k]/rx)**2+(p[k+2]/rz)**2);
        if(len<1 && len>1e-6){p[k]/=len;p[k+2]/=len;}
      }
      // Lower-body capsule approximation. No cloth self-collision is claimed.
      if(y<.88 && y>.07)for(const side of [-1,1]) {
        const cx=side*.09*size, rxLeg=(.055+.025*Math.min(1,y/.8))*size;
        const dx=p[k]-cx, dz=p[k+2];
        const len=Math.sqrt((dx/rxLeg)**2+(dz/(rxLeg*.95))**2);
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
