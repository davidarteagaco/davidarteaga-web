// Credenciales como piezas de ajedrez en 3D, en ébano y plata sobre mármol negro (estética del arte de marca):
// rey (extensionista de Fábricas), alfil (banca) y caballo (docencia). Giran en horizontal para mostrar su volumen.
import * as THREE from 'three';
import {pieza,materiales,marmol,entorno} from './piezas.js';

const orbs=document.getElementById('orbs');
if(orbs){try{iniciar()}catch(e){console.warn(e)}}

function iniciar(){
  const W=300,H=360;
  const gl=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  gl.setPixelRatio(Math.min(devicePixelRatio,2));gl.setSize(W,H,false);
  gl.outputColorSpace=THREE.SRGBColorSpace;gl.toneMapping=THREE.ACESFilmicToneMapping;gl.toneMappingExposure=1.1;gl.shadowMap.enabled=true;gl.shadowMap.type=THREE.PCFSoftShadowMap;
  const M=materiales(),env=entorno(gl);
  const pedestal=new THREE.MeshPhysicalMaterial({map:marmol('#07080c','#8a93a8',3),roughness:.18,metalness:0,clearcoat:1,clearcoatRoughness:.06});
  const TIPOS=['rey','alfil','caballo'];
  const escenas=TIPOS.map((tipo,i)=>{
    const sc=new THREE.Scene();sc.environment=env;
    sc.add(new THREE.HemisphereLight(0xb8ccff,0x05070d,.35));
    const k=new THREE.DirectionalLight(0xfff6ea,2.4);k.position.set(-2.5,4.5,3);k.castShadow=true;k.shadow.mapSize.set(1024,1024);k.shadow.bias=-.0005;sc.add(k);
    const r=new THREE.DirectionalLight(0x3d6bff,4.2);r.position.set(2.6,2.2,-3);sc.add(r);
    const r2=new THREE.PointLight(0x5b8cff,6,6,2);r2.position.set(-1.6,1.4,-1.8);sc.add(r2);
    const base=new THREE.Mesh(new THREE.CylinderGeometry(.66,.7,.12,96),pedestal);base.position.y=-.06;base.receiveShadow=true;base.castShadow=true;sc.add(base);
    const filo=new THREE.Mesh(new THREE.TorusGeometry(.68,.012,10,128),M.plata);filo.rotation.x=Math.PI/2;filo.position.y=.0;sc.add(filo);
    const luz=new THREE.Mesh(new THREE.TorusGeometry(.72,.006,8,128),new THREE.MeshBasicMaterial({color:0x2f6bff}));luz.rotation.x=Math.PI/2;luz.position.y=-.1;sc.add(luz);
    const p=pieza(tipo,M.negra,M.plata);p.scale.setScalar(tipo==='rey'?1.2:1.32);sc.add(p);
    const cam=new THREE.PerspectiveCamera(30,W/H,.1,50);cam.position.set(0,1.5,4.5);cam.lookAt(0,.74,0);
    return {sc,cam,p,vel:.45,ang:i*2.1}});

  const btns=[...orbs.querySelectorAll('.orb-btn')];
  const lienzos=btns.map((b,i)=>{const orb=b.querySelector('.orb');orb.classList.add('orb-pieza');
    const c=document.createElement('canvas');c.width=W*2;c.height=H*2;c.className='pieza-3d';c.setAttribute('aria-hidden','true');orb.prepend(c);
    b.addEventListener('pointerenter',()=>escenas[i].vel=1.6);b.addEventListener('pointerleave',()=>escenas[i].vel=.45);
    b.addEventListener('focus',()=>escenas[i].vel=1.6);b.addEventListener('blur',()=>escenas[i].vel=.45);
    return c.getContext('2d')});

  let visible=false,raf=0,ultimo=performance.now();
  new IntersectionObserver(es=>{visible=es.some(e=>e.isIntersecting);if(visible){ultimo=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(cuadro)}},{rootMargin:'100px'}).observe(orbs);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function cuadro(now){const dt=Math.min(.05,(now-ultimo)/1000);ultimo=now;
    escenas.forEach((e,i)=>{if(!reduce)e.ang+=dt*e.vel;e.p.rotation.y=e.ang;e.p.position.y=reduce?0:Math.sin(now/900+i)*.03;
      gl.render(e.sc,e.cam);const ctx=lienzos[i];ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.drawImage(gl.domElement,0,0,ctx.canvas.width,ctx.canvas.height)});
    if(visible&&!reduce)raf=requestAnimationFrame(cuadro)}
  raf=requestAnimationFrame(cuadro);
}
