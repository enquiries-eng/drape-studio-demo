// Parametric reference body in metres. Circumferences are represented by smooth
// elliptical sections; this is not a body scan or a clinically validated model.
export function ellipseRadius(circumferenceCm,ratio=.72){
  const h=((1-ratio)/(1+ratio))**2;
  const perimeterFactor=Math.PI*(1+ratio)*(1+3*h/(10+Math.sqrt(4-3*h)));
  return circumferenceCm/100/perimeterFactor;
}
export function bodyProfile(design, fitted=false){
  const height=design.height/100,crotch=design.inseam/100+.045;
  const waistY=crotch+height*.125,hipY=crotch+height*.065,chestY=waistY+height*.1;
  const male=design.bodyType==='men';
  const chest=ellipseRadius(fitted?design.fitChest:design.chest,male?.78:.72);
  const waist=ellipseRadius(fitted?design.fitWaist:design.waist,.78);
  const hips=ellipseRadius(fitted?design.fitHips:design.hips,.74);
  const shoulderY=height-.30,shoulder=design.shoulders/200;
  const sections=[
    [crotch-.025,hips*.52,hips*.48],
    [crotch+.035,hips*.90,hips*.70],
    [hipY,hips,hips*.74],
    [waistY,waist,waist*.78],
    [waistY+(chestY-waistY)*.5,(waist+chest)*.5,(waist*.78+chest*(male?.78:.72))*.5],
    [chestY,chest,chest*(male?.78:.72)],
    [shoulderY-.06,Math.max(chest*.96,shoulder*.84),chest*.67],
    [shoulderY-.015,shoulder*.93,chest*.56],
    [shoulderY+.035,shoulder*.63,.066],
    [height-.235,.043,.044],
    [height-.20,.044,.045]
  ].sort((a,b)=>a[0]-b[0]);
  return {height,crotch,waistY,hipY,chestY,shoulderY,shoulder,chest,waist,hips,sections,
    legSpread:Math.max(.072,hips*.44),thigh:Math.max(.064,hips*.43),
    garmentTop:design.garment==='skirt'?waistY:shoulderY-.12};
}
export function bodySection(y,profile){
  const a=profile.sections;
  if(y<a[0][0]||y>a.at(-1)[0])return null;
  for(let i=1;i<a.length;i++)if(y<=a[i][0]){
    const p=a[i-1],q=a[i],raw=(y-p[0])/(q[0]-p[0]||1),t=raw*raw*(3-2*raw);
    return {rx:p[1]+(q[1]-p[1])*t,rz:p[2]+(q[2]-p[2])*t};
  }
  return null;
}
export function legSection(y,p){
  const ankle=.085,knee=p.crotch*.51;
  if(y<ankle||y>p.crotch+.055)return null;
  const sections=[[ankle,.031],[ankle+(knee-ankle)*.55,p.thigh*.69],[knee,p.thigh*.58],[knee+(p.crotch-knee)*.65,p.thigh*.97],[p.crotch+.055,p.thigh]];
  for(let i=1;i<sections.length;i++)if(y<=sections[i][0]){
    const [ya,ra]=sections[i-1],[yb,rb]=sections[i],v=(y-ya)/(yb-ya),t=v*v*(3-2*v);
    return {rx:ra+(rb-ra)*t,rz:(ra+(rb-ra)*t)*1.05};
  }
  return null;
}
