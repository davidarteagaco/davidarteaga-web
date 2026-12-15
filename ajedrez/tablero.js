// Tablero de ajedrez gigante al fondo del sitio. La partida avanza con el scroll:
// la «Partida de la Ópera» (Morphy, París, 1858), jugada de dominio público.
import * as THREE from 'three';
import {pieza,materiales} from './piezas.js';

const cv=document.getElementById('tablero');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(cv&&!reduce)iniciar();

function iniciar(){
  const movil=matchMedia('(max-width:820px),(pointer:coarse)').matches;
  let renderer;
  try{renderer=new THREE.WebGLRenderer({canvas:cv,antialias:!movil,alpha:false,powerPreference:'high-performance'})}catch(e){cv.remove();return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,movil?1.25:1.6));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=!movil;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x03050b);scene.fog=new THREE.FogExp2(0x03050b,.055);
  const cam=new THREE.PerspectiveCamera(38,1,.1,120);

  // Luz: ambiente frío, luz principal cálida y contraluz azul de marca
  scene.add(new THREE.HemisphereLight(0x9db8ff,0x05070d,.55));
  const key=new THREE.DirectionalLight(0xfff3e0,2.2);key.position.set(-6,11,7);key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:30});key.shadow.bias=-.0004;scene.add(key);
  const rim=new THREE.DirectionalLight(0x3d6bff,2.4);rim.position.set(7,5,-8);scene.add(rim);
  const spot=new THREE.PointLight(0x5b8cff,18,14,2);spot.position.set(0,3.2,0);scene.add(spot);

  // Tablero: casillas de ébano azul y mármol claro, con marco
  const tab=new THREE.Group();scene.add(tab);
  const casGeo=new THREE.BoxGeometry(1,.14,1);
  const mOsc=new THREE.MeshPhysicalMaterial({color:0x0a1124,roughness:.18,metalness:.3,clearcoat:1,clearcoatRoughness:.08});
  const mCla=new THREE.MeshPhysicalMaterial({color:0xcfd8ea,roughness:.25,metalness:.05,clearcoat:.9,clearcoatRoughness:.1});
  for(let f=0;f<8;f++)for(let c=0;c<8;c++){const m=new THREE.Mesh(casGeo,(f+c)%2?mCla:mOsc);m.position.set(c-3.5,-.07,3.5-f);m.receiveShadow=true;tab.add(m)}
  const marco=new THREE.Mesh(new THREE.BoxGeometry(9,.3,9),new THREE.MeshPhysicalMaterial({color:0x05070f,roughness:.3,metalness:.6,clearcoat:1}));
  marco.position.y=-.2;marco.receiveShadow=true;tab.add(marco);
  const filo=new THREE.Mesh(new THREE.BoxGeometry(8.24,.02,8.24),new THREE.MeshBasicMaterial({color:0x2f6bff}));filo.position.y=-.045;tab.add(filo);
  // piso infinito con rejilla tenue
  const piso=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x04060d,roughness:.9}));piso.rotation.x=-Math.PI/2;piso.position.y=-.36;piso.receiveShadow=true;scene.add(piso);
  const grid=new THREE.GridHelper(200,200,0x1b2b55,0x0c1430);grid.position.y=-.35;grid.material.transparent=true;grid.material.opacity=.35;scene.add(grid);

  // Piezas
  const M=materiales();
  const col=s=>s.charCodeAt(0)-97, fil=s=>+s[1]-1;
  const pos=s=>new THREE.Vector3(col(s)-3.5,0,3.5-fil(s));
  const ORDEN=['torre','caballo','alfil','dama','rey','alfil','caballo','torre'];
  const casillas={};
  function poner(tipo,color,sq){const p=pieza(tipo,color==='b'?M.blanca:M.negra,M.azul);p.position.copy(pos(sq));if(tipo==='caballo')p.rotation.y=color==='b'?Math.PI/2:-Math.PI/2;
    p.userData.sq=sq;scene.add(p);casillas[sq]=p}
  'abcdefgh'.split('').forEach((c,i)=>{poner(ORDEN[i],'b',c+'1');poner('peon','b',c+'2');poner('peon','n',c+'7');poner(ORDEN[i],'n',c+'8')});

  // La partida de la Ópera. Cada jugada: [desde,hasta] y, si es enroque, la torre.
  const J=[['e2','e4'],['e7','e5'],['g1','f3'],['d7','d6'],['d2','d4'],['c8','g4'],['d4','e5'],['g4','f3'],['d1','f3'],['d6','e5'],
    ['f1','c4'],['g8','f6'],['f3','b3'],['d8','e7'],['b1','c3'],['c7','c6'],['c1','g5'],['b7','b5'],['c3','b5'],['c6','b5'],
    ['c4','b5'],['b8','d7'],['e1','c1','a1','d1'],['a8','d8'],['d1','d7'],['d8','d7'],['h1','d1'],['e7','e6'],['b5','d7'],['f6','d7'],
    ['b3','b8'],['d7','b8'],['d1','d8']];
  const hist=[];let hecho=0;const anim=[];let DUR=.55;
  function mover(p,de,a,salto){anim.push({p,de:pos(de),a:pos(a),t:0,salto});p.userData.sq=a}
  function capturar(p,haciaAtras){anim.push({p,cap:true,t:0,atras:haciaAtras})}
  function adelante(){const j=J[hecho];const p=casillas[j[0]],cap=casillas[j[1]]||null;
    const rec={j,cap};if(cap){capturar(cap,false)}
    delete casillas[j[0]];casillas[j[1]]=p;mover(p,j[0],j[1],p.userData.tipo==='caballo');
    if(j[2]){const t=casillas[j[2]];delete casillas[j[2]];casillas[j[3]]=t;mover(t,j[2],j[3],false)}
    hist.push(rec);hecho++;if(hecho===J.length)jaqueMate(true)}
  function atras(){const rec=hist.pop();const j=rec.j;hecho--;if(hecho===J.length-1)jaqueMate(false);
    if(j[2]){const t=casillas[j[3]];delete casillas[j[3]];casillas[j[2]]=t;mover(t,j[3],j[2],false)}
    const p=casillas[j[1]];delete casillas[j[1]];casillas[j[0]]=p;mover(p,j[1],j[0],p.userData.tipo==='caballo');
    if(rec.cap){casillas[j[1]]=rec.cap;capturar(rec.cap,true)}}
  let reyCaido=null;
  function jaqueMate(si){const rey=casillas['e8'];if(!rey)return;reyCaido={p:rey,t:0,si}}

  // Cámara: recorrido según el scroll, con leve movimiento del mouse
  let mx=0,my=0;addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5},{passive:true});
  const prog=()=>{const max=document.documentElement.scrollHeight-innerHeight;return max>0?Math.min(1,Math.max(0,scrollY/max)):0};
  function camara(p,t){
    const ang=-.55+p*Math.PI*1.35+Math.sin(t*.07)*.05;
    const rad=(movil?13.5:11.2)-Math.sin(p*Math.PI)*3.2;
    const alto=7.2-Math.sin(p*Math.PI)*2.6+my*.6;
    cam.position.set(Math.sin(ang)*rad+mx*.8,alto,Math.cos(ang)*rad);
    cam.lookAt(Math.sin(p*6)*.6,0,Math.cos(p*4)*.4);
  }
  function tam(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
  tam();addEventListener('resize',tam);

  let ultimo=performance.now(),objetivo=0,espera=0;const ease=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2;
  function cuadro(now){
    const dt=Math.min(.05,(now-ultimo)/1000);ultimo=now;const t=now/1000;const p=prog();
    // la partida avanza con el recorrido: arranca al dejar la bienvenida y termina al llegar a «Conversemos»
    objetivo=Math.round(Math.min(1,Math.max(0,(p-.04)/.9))*J.length);
    espera-=dt;
    const atraso=Math.abs(objetivo-hecho);DUR=atraso>4?.22:atraso>1?.38:.55;
    if(!anim.some(a=>!a.cap)&&espera<=0){if(hecho<objetivo){adelante();espera=atraso>4?.03:.18}else if(hecho>objetivo){atras();espera=.03}}
    for(let i=anim.length-1;i>=0;i--){const a=anim[i];a.t=Math.min(1,a.t+dt/DUR);const k=ease(a.t);
      if(a.cap){const s=a.atras?k:1-k;a.p.scale.setScalar(Math.max(.001,s));a.p.position.y=a.atras?(1-k)*-.6:-.6*k;a.p.visible=s>.01}
      else{a.p.position.lerpVectors(a.de,a.a,k);a.p.position.y=Math.sin(k*Math.PI)*(a.salto?.9:.35)}
      if(a.t>=1)anim.splice(i,1)}
    if(reyCaido){reyCaido.t=Math.min(1,reyCaido.t+dt*1.2);const k=ease(reyCaido.t);reyCaido.p.rotation.z=(reyCaido.si?k:1-k)*1.2;reyCaido.p.position.y=(reyCaido.si?k:1-k)*.15}
    spot.intensity=14+Math.sin(t*1.3)*3;
    camara(p,t);renderer.render(scene,cam);raf=requestAnimationFrame(cuadro)}
  let raf=requestAnimationFrame(cuadro);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAnimationFrame(raf);else{ultimo=performance.now();raf=requestAnimationFrame(cuadro)}});
}
