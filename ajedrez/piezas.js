// Piezas de ajedrez en 3D con el acabado del arte de marca: ébano brillante con detalles en plata,
// marfil para las blancas, mármol negro y luz azul de contorno. Unidades: una casilla = 1.
import * as THREE from 'three';

const V=(x,y)=>new THREE.Vector2(x,y);
const base=[V(0,0),V(.36,0),V(.37,.04),V(.33,.07),V(.33,.1),V(.28,.13)];
const PERFILES={
  peon:[...base,V(.2,.16),V(.14,.22),V(.11,.38),V(.17,.42),V(.17,.45),V(.1,.48),V(.13,.53),V(.15,.6),V(.13,.67),V(.08,.71),V(0,.72)],
  torre:[...base,V(.24,.17),V(.21,.24),V(.19,.6),V(.24,.64),V(.25,.68),V(.27,.7),V(.27,.84),V(.21,.84),V(.21,.79),V(0,.79)],
  alfil:[...base,V(.21,.17),V(.15,.24),V(.12,.52),V(.19,.56),V(.19,.6),V(.11,.63),V(.15,.68),V(.17,.76),V(.16,.84),V(.12,.91),V(.07,.96),V(0,.985)],
  dama:[...base,V(.23,.17),V(.16,.25),V(.12,.62),V(.21,.67),V(.21,.71),V(.13,.74),V(.17,.86),V(.23,.98),V(.2,1),V(.12,1.02),V(.07,1.06),V(0,1.07)],
  rey:[...base,V(.24,.17),V(.17,.25),V(.13,.66),V(.22,.71),V(.22,.75),V(.14,.78),V(.18,.92),V(.21,1.02),V(.16,1.05),V(.08,1.07),V(0,1.07)]
};
// aros de plata: [altura, radio] sobre cada perfil
const AROS={
  peon:[[.115,.31],[.435,.172]],
  torre:[[.115,.31],[.66,.252],[.84,.24]],
  alfil:[[.115,.31],[.58,.192]],
  dama:[[.115,.31],[.69,.212],[.99,.215]],
  rey:[[.115,.31],[.73,.222],[1.035,.19]],
  caballo:[[.115,.31],[.16,.225]]
};
const cache={};
function torneada(tipo){const g=new THREE.LatheGeometry(PERFILES[tipo],64);g.computeVertexNormals();return g}

// Caballo: silueta con crin, extruida con biseles amplios y adelgazada hacia el hocico y la cabeza,
// para que tenga volumen y no se vea como una lámina.
function caballoGeo(){
  const s=new THREE.Shape();
  s.moveTo(-.25,0);s.lineTo(.25,0);
  s.bezierCurveTo(.3,.12,.24,.24,.17,.33);
  s.bezierCurveTo(.13,.4,.13,.48,.2,.54);
  s.bezierCurveTo(.3,.6,.42,.6,.45,.68);
  s.bezierCurveTo(.47,.75,.42,.8,.33,.8);
  s.bezierCurveTo(.27,.82,.22,.86,.17,.92);
  s.lineTo(.15,1.04);s.lineTo(.09,.96);s.lineTo(.05,1.02);s.lineTo(.01,.93);
  s.bezierCurveTo(-.12,.92,-.22,.8,-.26,.62);
  s.bezierCurveTo(-.3,.44,-.33,.2,-.25,0);
  const g=new THREE.ExtrudeGeometry(s,{depth:.2,bevelEnabled:true,bevelThickness:.1,bevelSize:.06,bevelSegments:8,curveSegments:24});
  g.translate(0,0,-.1);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);let z=p.getZ(i);
    const k=1-Math.max(0,y-.45)*.55;            // cabeza más delgada que el cuello
    const h=x>.22&&y>.55?1-(x-.22)*1.1:1;        // hocico afinado
    z*=k*h;p.setZ(i,z)}
  g.computeVertexNormals();return g}
// crin: cresta de plata a lo largo del cuello
function crinGeo(){
  const c=new THREE.CatmullRomCurve3([new THREE.Vector3(-.2,.36,0),new THREE.Vector3(-.25,.55,0),new THREE.Vector3(-.2,.75,0),new THREE.Vector3(-.06,.9,0),new THREE.Vector3(.04,.95,0)]);
  return new THREE.TubeGeometry(c,48,.028,10,false)}

export function geometrias(){
  if(cache.ok)return cache;
  for(const t of Object.keys(PERFILES))cache[t]=torneada(t);
  cache.caballoBase=new THREE.LatheGeometry([...base,V(.23,.17),V(.2,.2),V(0,.2)],64);
  cache.caballo=caballoGeo();cache.crin=crinGeo();
  cache.cruzV=new THREE.BoxGeometry(.05,.2,.05);cache.cruzH=new THREE.BoxGeometry(.15,.05,.05);
  cache.bola=new THREE.SphereGeometry(.045,24,16);
  cache.ojo=new THREE.SphereGeometry(.022,12,8);
  cache.corte=new THREE.BoxGeometry(.012,.12,.3);
  cache.aro={};cache.ok=true;return cache}
function aroGeo(r){const k=r.toFixed(3);return cache.aro[k]||(cache.aro[k]=new THREE.TorusGeometry(r,.018,12,72))}

export function materiales(){
  return {
    negra:new THREE.MeshPhysicalMaterial({color:0x07080b,roughness:.14,metalness:0,clearcoat:1,clearcoatRoughness:.05,specularIntensity:1}),
    blanca:new THREE.MeshPhysicalMaterial({color:0xe6e1d6,roughness:.32,metalness:0,clearcoat:.7,clearcoatRoughness:.12,sheen:.4,sheenColor:new THREE.Color(0xfff4e0)}),
    plata:new THREE.MeshPhysicalMaterial({color:0xd7dde8,roughness:.2,metalness:1,clearcoat:.4}),
    azul:new THREE.MeshPhysicalMaterial({color:0x1d4fe0,roughness:.25,metalness:.4,clearcoat:1,clearcoatRoughness:.1,emissive:0x0a1f66,emissiveIntensity:.35})
  }}

// tipo: peon|torre|caballo|alfil|dama|rey. plata: material de los detalles.
export function pieza(tipo,mat,plata){
  const G=geometrias(),g=new THREE.Group(),acento=plata||mat;
  const add=(geo,m)=>{const me=new THREE.Mesh(geo,m);me.castShadow=true;me.receiveShadow=true;g.add(me);return me};
  if(tipo==='caballo'){add(G.caballoBase,mat);const h=add(G.caballo,mat);h.position.y=.17;h.scale.setScalar(.9);
    const c=add(G.crin,acento);c.position.y=.17;c.scale.setScalar(.9);
    [-1,1].forEach(s=>{const o=add(G.ojo,acento);o.position.set(.2,.17+.71*.9,s*.085)})}
  else add(G[tipo],mat);
  (AROS[tipo]||[]).forEach(([y,r])=>{const a=add(aroGeo(r),acento);a.rotation.x=Math.PI/2;a.position.y=y});
  if(tipo==='rey'){const v=add(G.cruzV,acento);v.position.y=1.16;const h=add(G.cruzH,acento);h.position.y=1.18}
  if(tipo==='dama'){const b=add(G.bola,acento);b.position.y=1.1}
  if(tipo==='alfil'){const b=add(G.bola,acento);b.position.y=1.01;const c=add(G.corte,acento);c.position.set(.03,.83,0);c.rotation.z=-.6}
  g.userData.tipo=tipo;return g}

// Mármol procedural (sin imágenes externas): vetas suaves sobre una base.
export function marmol(fondo,veta,semilla=1){
  const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');
  x.fillStyle=fondo;x.fillRect(0,0,512,512);
  let s=semilla*9301;const r=()=>((s=(s*9301+49297)%233280)/233280);
  for(let i=0;i<26;i++){x.strokeStyle=veta;x.globalAlpha=.05+r()*.18;x.lineWidth=.6+r()*2.4;x.beginPath();
    let px=r()*512,py=r()*512;x.moveTo(px,py);
    for(let k=0;k<6;k++){const nx=px+(r()-.3)*220,ny=py+(r()-.5)*160;x.quadraticCurveTo(px+(r()-.5)*120,py+(r()-.5)*120,nx,ny);px=nx;py=ny}
    x.stroke()}
  x.globalAlpha=1;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=4;return t}

// Entorno de estudio para los reflejos: cajas de luz blancas arriba y azules a los lados.
export function entorno(renderer){
  const sc=new THREE.Scene();sc.background=new THREE.Color(0x020306);
  const panel=(w,h,color,i,pos,rot)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(i),side:THREE.DoubleSide}));m.position.set(...pos);if(rot)m.rotation.set(...rot);sc.add(m)};
  panel(6,2,0xffffff,4,[0,6,0],[Math.PI/2,0,0]);
  panel(3,5,0xffffff,2.2,[-6,2,2],[0,Math.PI/2,0]);
  panel(3,5,0x2f6bff,3.5,[6,2,-2],[0,-Math.PI/2,0]);
  panel(8,1.2,0x4a7dff,1.6,[0,1,-7]);
  const pm=new THREE.PMREMGenerator(renderer);const env=pm.fromScene(sc,.03).texture;pm.dispose();return env}
