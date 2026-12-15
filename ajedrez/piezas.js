// Piezas de ajedrez en 3D (torneada + caballo extruido). Unidades: una casilla = 1.
import * as THREE from 'three';

const V=(x,y)=>new THREE.Vector2(x,y);
const base=[V(0,0),V(.36,0),V(.37,.04),V(.33,.07),V(.33,.1),V(.28,.13)];
const PERFILES={
  peon:[...base,V(.2,.16),V(.14,.22),V(.11,.38),V(.17,.42),V(.17,.45),V(.1,.48),V(.13,.53),V(.15,.6),V(.13,.67),V(.08,.71),V(0,.72)],
  torre:[...base,V(.24,.17),V(.21,.24),V(.19,.6),V(.24,.64),V(.25,.68),V(.27,.7),V(.27,.84),V(.21,.84),V(.21,.79),V(0,.79)],
  alfil:[...base,V(.21,.17),V(.15,.24),V(.12,.52),V(.19,.56),V(.19,.6),V(.11,.63),V(.16,.72),V(.17,.8),V(.13,.9),V(.07,.96),V(.05,.99),V(.06,1.02),V(.04,1.05),V(0,1.06)],
  dama:[...base,V(.23,.17),V(.16,.25),V(.12,.62),V(.21,.67),V(.21,.71),V(.13,.74),V(.17,.86),V(.23,.98),V(.2,1),V(.12,1.02),V(.07,1.08),V(.06,1.12),V(0,1.13)],
  rey:[...base,V(.24,.17),V(.17,.25),V(.13,.66),V(.22,.71),V(.22,.75),V(.14,.78),V(.18,.92),V(.21,1.02),V(.16,1.05),V(.08,1.07),V(0,1.07)]
};
const geoCache={};
function torneada(tipo){const g=new THREE.LatheGeometry(PERFILES[tipo],40);g.computeVertexNormals();return g}
function caballoGeo(){
  // silueta de caballo mirando al frente (+x), con curvas suaves
  const s=new THREE.Shape();
  s.moveTo(-.24,0);s.lineTo(.24,0);
  s.quadraticCurveTo(.31,.16,.2,.3);s.lineTo(.15,.47);
  s.quadraticCurveTo(.19,.57,.33,.6);s.quadraticCurveTo(.43,.62,.41,.71);
  s.quadraticCurveTo(.4,.79,.29,.81);s.quadraticCurveTo(.2,.9,.12,.95);
  s.lineTo(.11,1.06);s.lineTo(.03,.97);
  s.quadraticCurveTo(-.09,.95,-.17,.8);s.quadraticCurveTo(-.29,.64,-.26,.44);
  s.quadraticCurveTo(-.31,.2,-.24,0);
  const g=new THREE.ExtrudeGeometry(s,{depth:.22,bevelEnabled:true,bevelThickness:.06,bevelSize:.045,bevelSegments:5,curveSegments:14});
  g.translate(0,0,-.11);g.computeVertexNormals();return g}
export function geometrias(){
  if(geoCache.ok)return geoCache;
  for(const t of Object.keys(PERFILES))geoCache[t]=torneada(t);
  geoCache.caballoBase=new THREE.LatheGeometry([...base,V(.22,.17),V(0,.17)],40);
  geoCache.caballo=caballoGeo();
  geoCache.cruzV=new THREE.BoxGeometry(.045,.16,.045);geoCache.cruzH=new THREE.BoxGeometry(.12,.045,.045);
  geoCache.ok=true;return geoCache}

export function materiales(){
  return {
    blanca:new THREE.MeshPhysicalMaterial({color:0xe9eef8,roughness:.28,metalness:.05,clearcoat:.8,clearcoatRoughness:.2,sheen:.3,sheenColor:new THREE.Color(0xbfd2ff)}),
    negra:new THREE.MeshPhysicalMaterial({color:0x0d1222,roughness:.22,metalness:.35,clearcoat:1,clearcoatRoughness:.12}),
    azul:new THREE.MeshPhysicalMaterial({color:0x1d4fe0,roughness:.25,metalness:.4,clearcoat:1,clearcoatRoughness:.1,emissive:0x0a1f66,emissiveIntensity:.35})
  }}

// tipo: peon|torre|caballo|alfil|dama|rey
export function pieza(tipo,mat,matAcento){
  const G=geometrias(),g=new THREE.Group();
  const add=(geo,m)=>{const me=new THREE.Mesh(geo,m);me.castShadow=true;me.receiveShadow=true;g.add(me);return me};
  if(tipo==='caballo'){add(G.caballoBase,mat);const h=add(G.caballo,mat);h.position.y=.15;h.scale.setScalar(.92)}
  else add(G[tipo],mat);
  if(tipo==='rey'){const v=add(G.cruzV,matAcento||mat);v.position.y=1.14;const h=add(G.cruzH,matAcento||mat);h.position.y=1.15}
  if(tipo==='dama'){const c=add(new THREE.SphereGeometry(.05,16,12),matAcento||mat);c.position.y=1.15}
  g.userData.tipo=tipo;return g}
