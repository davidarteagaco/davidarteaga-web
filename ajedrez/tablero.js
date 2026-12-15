// Tablero de ajedrez gigante del sitio.
// · En la primera pantalla es interactivo: el visitante juega con blancas (toca una pieza y luego la casilla)
//   y las negras responden solas.
// · Al bajar, el tablero vuelve a la posición inicial y la «Partida de la Ópera» (Morphy, París, 1858,
//   de dominio público) avanza con el scroll.
import * as THREE from 'three';
import {pieza,materiales,marmol,entorno} from './piezas.js';

const cv=document.getElementById('tablero');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(cv&&!reduce)iniciar();

function iniciar(){
  const movil=matchMedia('(max-width:820px),(pointer:coarse)').matches;
  let renderer;
  try{renderer=new THREE.WebGLRenderer({canvas:cv,antialias:!movil,alpha:false,powerPreference:'high-performance'})}catch(e){cv.remove();return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,movil?1.5:1.75));
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=!movil;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x03050b);scene.fog=new THREE.FogExp2(0x03050b,.045);
  scene.environment=entorno(renderer);
  const cam=new THREE.PerspectiveCamera(38,1,.1,120);

  // Luz: ambiente frío, luz principal cálida y contraluz azul de marca
  scene.add(new THREE.HemisphereLight(0x9db8ff,0x05070d,.4));
  const key=new THREE.DirectionalLight(0xfff3e0,2.1);key.position.set(-6,11,7);key.castShadow=true;
  key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:30});key.shadow.bias=-.0004;scene.add(key);
  const rim=new THREE.DirectionalLight(0x3d6bff,3);rim.position.set(7,5,-8);scene.add(rim);
  const spot=new THREE.PointLight(0x5b8cff,18,14,2);spot.position.set(0,3.2,0);scene.add(spot);

  // Tablero de mármol: casillas negras con vetas grises y casillas de mármol claro
  const tab=new THREE.Group();scene.add(tab);
  const casGeo=new THREE.BoxGeometry(1,.14,1);
  const texO=marmol('#06070b','#7d879c',7),texC=marmol('#d9dbe0','#7a8193',11);
  for(let f=0;f<8;f++)for(let c=0;c<8;c++){const clara=(f+c)%2===1,base=clara?texC:texO,map=base.clone();
    map.repeat.set(.35,.35);map.offset.set(Math.random(),Math.random());map.needsUpdate=true;
    const mat=new THREE.MeshPhysicalMaterial({map,roughness:clara?.2:.12,metalness:0,clearcoat:clara?.9:1,clearcoatRoughness:clara?.08:.05});
    const m=new THREE.Mesh(casGeo,mat);m.position.set(c-3.5,-.07,3.5-f);m.receiveShadow=true;tab.add(m)}
  const M=materiales();
  const marco=new THREE.Mesh(new THREE.BoxGeometry(9,.3,9),new THREE.MeshPhysicalMaterial({color:0x05070f,roughness:.25,metalness:.2,clearcoat:1}));
  marco.position.y=-.2;marco.receiveShadow=true;tab.add(marco);
  const filoPlata=new THREE.Mesh(new THREE.BoxGeometry(8.3,.04,8.3),M.plata);filoPlata.position.y=-.06;tab.add(filoPlata);
  const filo=new THREE.Mesh(new THREE.BoxGeometry(9.06,.02,9.06),new THREE.MeshBasicMaterial({color:0x2f6bff}));filo.position.y=-.36;tab.add(filo);
  const piso=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x04060d,roughness:.9}));piso.rotation.x=-Math.PI/2;piso.position.y=-.36;piso.receiveShadow=true;scene.add(piso);
  const grid=new THREE.GridHelper(200,200,0x1b2b55,0x0c1430);grid.position.y=-.35;grid.material.transparent=true;grid.material.opacity=.3;scene.add(grid);

  // Piezas
  const col=s=>s.charCodeAt(0)-97, fil=s=>+s[1]-1, nom=(c,f)=>'abcdefgh'[c]+(f+1);
  const pos=s=>new THREE.Vector3(col(s)-3.5,0,3.5-fil(s));
  const ORDEN=['torre','caballo','alfil','dama','rey','alfil','caballo','torre'];
  let casillas={};const todas=[];
  function poner(tipo,color,sq){const p=pieza(tipo,color==='b'?M.blanca:M.negra,M.plata);p.position.copy(pos(sq));
    p.userData.rotIni=tipo==='caballo'?(color==='b'?Math.PI/2:-Math.PI/2):0;p.rotation.y=p.userData.rotIni;
    Object.assign(p.userData,{sq,ini:sq,color});p.traverse(o=>{if(o!==p)o.userData.pieza=p});scene.add(p);casillas[sq]=p;todas.push(p)}
  'abcdefgh'.split('').forEach((c,i)=>{poner(ORDEN[i],'b',c+'1');poner('peon','b',c+'2');poner('peon','n',c+'7');poner(ORDEN[i],'n',c+'8')});

  const anim=[];let DUR=.55;
  function mover(p,de,a,salto,dur){anim.push({p,de:pos(de),a:pos(a),t:0,salto,dur});p.userData.sq=a}
  function capturar(p,haciaAtras){anim.push({p,cap:true,t:0,atras:haciaAtras})}
  let reyCaido=null;

  /* ---------- Modo partida: la Ópera avanza con el scroll ---------- */
  const J=[['e2','e4'],['e7','e5'],['g1','f3'],['d7','d6'],['d2','d4'],['c8','g4'],['d4','e5'],['g4','f3'],['d1','f3'],['d6','e5'],
    ['f1','c4'],['g8','f6'],['f3','b3'],['d8','e7'],['b1','c3'],['c7','c6'],['c1','g5'],['b7','b5'],['c3','b5'],['c6','b5'],
    ['c4','b5'],['b8','d7'],['e1','c1','a1','d1'],['a8','d8'],['d1','d7'],['d8','d7'],['h1','d1'],['e7','e6'],['b5','d7'],['f6','d7'],
    ['b3','b8'],['d7','b8'],['d1','d8']];
  const hist=[];let hecho=0;
  function adelante(){const j=J[hecho];const p=casillas[j[0]],cap=casillas[j[1]]||null;
    const rec={j,cap};if(cap){capturar(cap,false)}
    delete casillas[j[0]];casillas[j[1]]=p;mover(p,j[0],j[1],p.userData.tipo==='caballo');
    if(j[2]){const t=casillas[j[2]];delete casillas[j[2]];casillas[j[3]]=t;mover(t,j[2],j[3],false)}
    hist.push(rec);hecho++;if(hecho===J.length)jaqueMate(true)}
  function atras(){const rec=hist.pop();const j=rec.j;hecho--;if(hecho===J.length-1)jaqueMate(false);
    if(j[2]){const t=casillas[j[3]];delete casillas[j[3]];casillas[j[2]]=t;mover(t,j[3],j[2],false)}
    const p=casillas[j[1]];delete casillas[j[1]];casillas[j[0]]=p;mover(p,j[1],j[0],p.userData.tipo==='caballo');
    if(rec.cap){casillas[j[1]]=rec.cap;capturar(rec.cap,true)}}
  function jaqueMate(si){const rey=casillas['e8'];if(!rey)return;reyCaido={p:rey,t:0,si}}

  /* ---------- Modo juego: el visitante mueve las blancas ---------- */
  let turno='b',jugado=false,fin=false,sel=null;const marcas=[];
  const anillo=new THREE.Mesh(new THREE.TorusGeometry(.42,.03,12,64),new THREE.MeshBasicMaterial({color:0x4d82ff}));anillo.rotation.x=Math.PI/2;anillo.visible=false;scene.add(anillo);
  const marcaGeo=new THREE.CircleGeometry(.16,32),marcaMat=new THREE.MeshBasicMaterial({color:0x4d82ff,transparent:true,opacity:.85});
  const capMat=new THREE.MeshBasicMaterial({color:0x4d82ff,transparent:true,opacity:.6,side:THREE.DoubleSide});const capGeo=new THREE.RingGeometry(.36,.46,40);
  function limpiarSeleccion(){sel=null;anillo.visible=false;marcas.forEach(m=>scene.remove(m));marcas.length=0}
  function reiniciar(){
    anim.length=0;reyCaido=null;casillas={};
    todas.forEach(p=>{p.visible=true;p.scale.setScalar(1);p.position.copy(pos(p.userData.ini));p.rotation.set(0,p.userData.rotIni,0);p.userData.sq=p.userData.ini;casillas[p.userData.ini]=p});
    hist.length=0;hecho=0;turno='b';jugado=false;fin=false;limpiarSeleccion()}
  const dentro=(c,f)=>c>=0&&c<8&&f>=0&&f<8;
  function movimientos(p){const out=[],c0=col(p.userData.sq),f0=fil(p.userData.sq),yo=p.userData.color,t=p.userData.tipo;
    const en=(c,f)=>casillas[nom(c,f)];
    const prueba=(c,f)=>{if(!dentro(c,f))return false;const o=en(c,f);if(!o){out.push(nom(c,f));return true}if(o.userData.color!==yo)out.push(nom(c,f));return false};
    const rayos=d=>d.forEach(([dc,df])=>{let c=c0+dc,f=f0+df;while(prueba(c,f)){c+=dc;f+=df}});
    if(t==='peon'){const d=yo==='b'?1:-1,ini=yo==='b'?1:6;
      if(dentro(c0,f0+d)&&!en(c0,f0+d)){out.push(nom(c0,f0+d));if(f0===ini&&!en(c0,f0+2*d))out.push(nom(c0,f0+2*d))}
      [-1,1].forEach(dc=>{const o=dentro(c0+dc,f0+d)&&en(c0+dc,f0+d);if(o&&o.userData.color!==yo)out.push(nom(c0+dc,f0+d))})}
    if(t==='caballo')[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]].forEach(([a,b])=>prueba(c0+a,f0+b));
    if(t==='rey')[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>prueba(c0+a,f0+b));
    if(t==='torre'||t==='dama')rayos([[1,0],[-1,0],[0,1],[0,-1]]);
    if(t==='alfil'||t==='dama')rayos([[1,1],[1,-1],[-1,1],[-1,-1]]);
    return out}
  function seleccionar(p){limpiarSeleccion();sel=p;anillo.visible=true;
    movimientos(p).forEach(sq=>{const ocup=casillas[sq];const m=new THREE.Mesh(ocup?capGeo:marcaGeo,ocup?capMat:marcaMat);m.rotation.x=-Math.PI/2;const v=pos(sq);m.position.set(v.x,.012,v.z);m.userData.sq=sq;scene.add(m);marcas.push(m)})}
  const VALOR={peon:1,caballo:3,alfil:3,torre:5,dama:9,rey:100};
  function jugar(p,a){const de=p.userData.sq,cap=casillas[a];
    if(cap){capturar(cap,false)}
    delete casillas[de];casillas[a]=p;mover(p,de,a,p.userData.tipo==='caballo',.45);jugado=true;
    if(cap&&cap.userData.tipo==='rey'){fin=true;aviso(p.userData.color==='b'?'Jaque mate. Así se gana: con estrategia.':'Ganaron las negras. Revisemos la estrategia.');setTimeout(()=>{if(modo==='juego')reiniciar()},3200);return}
    turno=turno==='b'?'n':'b';
    if(turno==='n')setTimeout(responder,700)}
  function responder(){if(modo!=='juego'||fin)return;
    const opciones=[];todas.forEach(p=>{if(p.visible&&p.userData.color==='n'&&casillas[p.userData.sq]===p)movimientos(p).forEach(a=>{const c=casillas[a];opciones.push({p,a,v:(c?VALOR[c.userData.tipo]*10:0)+Math.random()*3-(p.userData.tipo==='rey'?2:0)})})});
    if(!opciones.length){turno='b';return}
    opciones.sort((x,y)=>y.v-x.v);const o=opciones[0];jugar(o.p,o.a)}
  const avisoEl=document.getElementById('tablero-aviso');
  function aviso(t){if(!avisoEl)return;avisoEl.textContent=t;avisoEl.classList.add('ver');clearTimeout(aviso.t);aviso.t=setTimeout(()=>avisoEl.classList.remove('ver'),3200)}

  // Toques sobre el tablero: el contenido está encima del lienzo, así que escuchamos en el documento
  // y solo actuamos si el toque cae en una zona libre de la primera pantalla.
  const ray=new THREE.Raycaster(),ptr=new THREE.Vector2(),plano=new THREE.Plane(new THREE.Vector3(0,1,0),0),punto=new THREE.Vector3();
  function casillaEn(e){ptr.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);ray.setFromCamera(ptr,cam);
    const hits=ray.intersectObjects(todas.filter(p=>p.visible),true);if(hits.length){const p=hits[0].object.userData.pieza;if(p)return p.userData.sq}
    if(ray.ray.intersectPlane(plano,punto)){const c=Math.round(punto.x+3.5),f=Math.round(3.5-punto.z);if(dentro(c,f))return nom(c,f)}return null}
  function tocar(e){if(modo!=='juego'||fin||turno!=='b'||anim.some(a=>!a.cap))return;
    const sq=casillaEn(e);if(!sq){limpiarSeleccion();return}const p=casillas[sq];
    if(sel&&marcas.some(m=>m.userData.sq===sq)){const s=sel;limpiarSeleccion();jugar(s,sq);return}
    if(p&&p.userData.color==='b'){seleccionar(p);return}
    if(p&&p.userData.color==='n'){aviso('Juegas con las blancas. Toca una pieza blanca.');return}
    limpiarSeleccion()}
  const libre=e=>{const t=e.target;return t instanceof Element&&!t.closest('a,button,input,select,textarea,label,.hero-copy,.bar,.dock,.bot-fab,[data-solido]')&&e.clientY>64};
  let abajo=null;
  document.addEventListener('pointerdown',e=>{abajo=(modo==='juego'&&libre(e))?{x:e.clientX,y:e.clientY}:null},{passive:true});
  document.addEventListener('pointerup',e=>{if(!abajo)return;const d=Math.hypot(e.clientX-abajo.x,e.clientY-abajo.y);abajo=null;if(d<10)tocar(e)},{passive:true});
  let ultMov=0;
  document.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const ahora=performance.now();if(ahora-ultMov<60)return;ultMov=ahora;
    if(modo!=='juego'||!libre(e)){document.body.classList.remove('sobre-pieza');return}
    const sq=casillaEn(e);const p=sq&&casillas[sq];
    document.body.classList.toggle('sobre-pieza',!!(p&&p.userData.color==='b')||!!(sel&&marcas.some(m=>m.userData.sq===sq)))},{passive:true});
  window.DA=window.DA||{};window.DA.tablero={reiniciar,estado:()=>({modo,turno,jugado,sel:sel&&sel.userData.sq}),
    pantalla:sq=>{const v=pos(sq);v.y=.3;v.project(cam);return {x:(v.x+1)/2*innerWidth,y:(1-v.y)/2*innerHeight}}};

  /* ---------- Cámara ---------- */
  let mx=0,my=0;addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5},{passive:true});
  const prog=()=>{const max=document.documentElement.scrollHeight-innerHeight;return max>0?Math.min(1,Math.max(0,scrollY/max)):0};
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),mA=new THREE.Vector3(),mB=new THREE.Vector3(),mira=new THREE.Vector3();
  function camPartida(p,t){
    const ang=-.55+p*Math.PI*1.35+Math.sin(t*.07)*.05;
    const rad=(movil?13.5:11.2)-Math.sin(p*Math.PI)*3.2;
    const alto=7.2-Math.sin(p*Math.PI)*2.6+my*.6;
    vB.set(Math.sin(ang)*rad+mx*.8,alto,Math.cos(ang)*rad);mB.set(Math.sin(p*6)*.6,0,Math.cos(p*4)*.4)}
  function camJuego(t){ // vista desde las blancas, cercana y en tres cuartos; se mueve apenas con el mouse
    const a=Math.sin(t*.12)*.04+mx*.1;
    if(movil)vA.set(Math.sin(a)*7.2,13.2,Math.cos(a)*7.2+1);else vA.set(Math.sin(a)*11.6+1,9.4-my*.4,Math.cos(a)*11.6);
    mA.set(0,0,movil?1.3:.2)}
  const ease=x=>x<.5?2*x*x:1-Math.pow(-2*x+2,2)/2;
  function tam(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()}
  tam();addEventListener('resize',tam);

  let modo='juego';document.body.classList.add('tablero-juego');
  let ultimo=performance.now(),objetivo=0,espera=0;
  function cuadro(now){
    const dt=Math.min(.05,(now-ultimo)/1000);ultimo=now;const t=now/1000;const p=prog();
    const k=Math.min(1,Math.max(0,scrollY/(innerHeight*.85)));   // 0 = primera pantalla, 1 = recorrido
    const nuevo=k<.5?'juego':'partida';
    if(nuevo!==modo){modo=nuevo;document.body.classList.toggle('tablero-juego',modo==='juego');
      if(jugado||hecho>0||fin)reiniciar()}
    if(modo==='partida'){
      objetivo=Math.round(Math.min(1,Math.max(0,(p-.06)/.88))*J.length);espera-=dt;
      const atraso=Math.abs(objetivo-hecho);DUR=atraso>4?.22:atraso>1?.38:.55;
      if(!anim.some(a=>!a.cap)&&espera<=0){if(hecho<objetivo){adelante();espera=atraso>4?.03:.18}else if(hecho>objetivo){atras();espera=.03}}}
    for(let i=anim.length-1;i>=0;i--){const a=anim[i];a.t=Math.min(1,a.t+dt/(a.dur||DUR));const e=ease(a.t);
      if(a.cap){const s=a.atras?e:1-e;a.p.scale.setScalar(Math.max(.001,s));a.p.position.y=a.atras?(1-e)*-.6:-.6*e;a.p.visible=s>.01}
      else{a.p.position.lerpVectors(a.de,a.a,e);a.p.position.y=Math.sin(e*Math.PI)*(a.salto?.9:.35)}
      if(a.t>=1)anim.splice(i,1)}
    if(reyCaido){reyCaido.t=Math.min(1,reyCaido.t+dt*1.2);const e=ease(reyCaido.t);reyCaido.p.rotation.z=(reyCaido.si?e:1-e)*1.2;reyCaido.p.position.y=(reyCaido.si?e:1-e)*.15}
    if(sel){anillo.position.set(sel.position.x,.02,sel.position.z);anillo.scale.setScalar(1+Math.sin(t*4)*.04)}
    spot.intensity=14+Math.sin(t*1.3)*3;
    // mezcla suave entre la cámara del juego y la del recorrido
    camJuego(t);camPartida(p,t);const b=ease(k);
    cam.position.lerpVectors(vA,vB,b);mira.lerpVectors(mA,mB,b);cam.lookAt(mira);
    // en escritorio el tablero se corre a la derecha para dejar el texto a la izquierda; en celular, hacia abajo
    const w=innerWidth,h=innerHeight,off=1-b;
    if(off>.001)cam.setViewOffset(w,h,movil?0:-w*.24*off,movil?-h*.18*off:0,w,h);else cam.clearViewOffset();
    renderer.render(scene,cam);raf=requestAnimationFrame(cuadro)}
  let raf=requestAnimationFrame(cuadro);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAnimationFrame(raf);else{ultimo=performance.now();raf=requestAnimationFrame(cuadro)}});
}
