import * as T from 'three';
import {Net} from '../../src/net.js';
import {BOARD_X, BASKET_X, RIM_H, RIM_R} from '../../src/const.js';
import {ballMaterial} from '../../src/ball-material.js';
import {loadChar, Body, charMaterial} from '../../src/chars.js';
const $=s=>document.querySelector(s),pack=window.PACK;
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let anim=new Float32Array(bytes(pack.motion).buffer),clip=pack.freeze;
const root=$('main'),progress=$('input'),label=$('output'),note=$('#note');
const tabs=[...document.querySelectorAll('nav button')],refs=[...document.querySelectorAll('#refs button')];
let detailRing=false,mode=0,ver=2,at=clip,active=false,close=false,orbit=0,pitch=0,scale=1,dirty=true;
function run(on){active=on;$('#play').textContent=on?'暫停':'播放';}
function show(){
  $('#switch').hidden=!!mode||!pack.first; $('aside').hidden=!!mode; $('#ink').hidden=!mode;$('#refs').hidden=!mode;$('#motion').hidden=!!mode;
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',i===mode));
  refs.forEach((b,i)=>b.setAttribute('aria-pressed',i===ver));
  if(mode){run(false);$('#ink img').src=pack.shots[ver][mode-1];}
  note.textContent=mode?['原遊戲定格','第二版　·　抓框修正前','第三版　·　抓框修正後'][ver]:'拖曳逐格查看　·　兩版按放球與鬆手時間對齊';
  dirty=true;
}
tabs.forEach((b,i)=>b.onclick=()=>{mode=i;show()});
refs.forEach((b,i)=>b.onclick=()=>{ver=i;show()});
const jump=f=>{at=Math.min(pack.count-1,Math.max(f,0));dirty=true;run(false)};
progress.max=pack.count-1;progress.oninput=()=>jump(+progress.value);
$('#play').onclick=()=>{if(!active&&detailRing&&(at<=clip||at>=pack.leave+7))at=clip-4;
  else if(!active&&!detailRing&&(at===clip||at>=pack.count-1))at=0;
  run(!active)};
$('#finish').onclick=()=>jump(clip);
function atHoop(top=false){
  view(false);detailRing=true;orbit=top?.72:-.33; pitch=top?1.39:.30;
  if(at<clip-3||at>pack.leave+3) jump(pack.release+10);
}
$('#side').onclick=()=>{atHoop();jump(pack.release+10)};
$('#above').onclick=()=>atHoop(true);
$('#loose').onclick=()=>{atHoop();jump(pack.leave)};
function view(detail) {
  detailRing=false;close=detail; orbit=close?2.20:.01;pitch=close?-.43:.50;scale=1;
  $('#zoom').textContent=close?'看全身':'看肩頸'; dirty=true;
}
view(false);
$('#reset').onclick=()=>view(false);$('#zoom').onclick=()=>view(!close);
window.onkeydown=e=>{if(mode||e.target.tagName==='INPUT')return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();jump(Math.floor(at)+(e.key==='ArrowRight'?1:-1))}
  if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();$('#play').click()}
};
async function start(){
 const get=async ()=>bytes(pack.mesh).buffer;
 get.bitmap=async b=>createImageBitmap(b);
 const c=await loadChar('','k2',get);
 const tex=await new T.TextureLoader().loadAsync('data:image/png;base64,'+pack.type);
 tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;
 const player=c=>new Body(c,charMaterial(c,{num:tex,pri:0x1d3f91,trim:0xf2c14e}));
 const second=player(c), takes=[pack.first?new Float32Array(bytes(pack.first).buffer):null,anim];
 const body=second;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.04,70);
 const canvas=$('canvas'),renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));scene.add(body.group);
 let mouse;
 canvas.onpointerdown=e=>{mouse=e;canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!mouse)return;orbit-=(e.clientX-mouse.clientX)*.009;pitch=T.MathUtils.clamp(pitch+(e.clientY-mouse.clientY)*.007,-1.2,1.53);mouse=e;dirty=true};
 canvas.onlostpointercapture=()=>mouse=null;
 canvas.onwheel=e=>{e.preventDefault();scale=T.MathUtils.clamp(scale*Math.exp(e.deltaY*.001),.44,1.8);dirty=true};
 const resize=()=>{const w=root.clientWidth,h=root.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true};
 window.addEventListener('resize',resize);resize();
 scene.add(new T.HemisphereLight(0xe5ebff,0xf2bf9a,1.26));
 const light=(x,y,z,col,v)=>{const l=new T.DirectionalLight(col,v);l.position.set(x,y,z);scene.add(l);return l};
 const key=light(4,5,3,0xfff3e8,2.4);
 light(2,1,-4,0xd0e2ff,.97);light(-3,3,-2,0xfff3dd,3.3);
 // Soft contact shadows move with the player rather than the orbit camera.
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 key.castShadow=true;key.shadow.mapSize.set(1024,1024);
 Object.assign(key.shadow.camera,{left:-1.6,right:1.6,bottom:-1.6,top:1.6,near:.1,far:16});
 key.shadow.camera.updateProjectionMatrix();
 key.shadow.bias=-.00024;key.shadow.normalBias=.006;key.shadow.radius=3.2;
 scene.add(key.target);body.m0.castShadow=body.m0.receiveShadow=true;
 const rim=new T.Group(),hinge=BOARD_X-.02;
 scene.add(rim);rim.position.set(hinge,RIM_H,0);
 const orange=new T.MeshStandardMaterial({color:0xe24b22});
 const hoop=new T.Mesh(new T.TorusGeometry(RIM_R+.009,.0095,10,48).rotateX(Math.PI/2),orange);
 hoop.position.x=BASKET_X-hinge;rim.add(hoop);
 // Cache the net simulation for deterministic scrubbing, even when switching takes.
 const net=new Net(1,scene), frameBall={pos:new T.Vector3()};
 const nets=takes.map(data=>{
   if(!data)return null;
   const sim=new Net(1,new T.Group());
   return Array.from({length:pack.count},(_,k)=>{
     const o=k*pack.stride+pack.matrices;
     frameBall.pos.fromArray(data,o);
     sim.step(1/60,frameBall,data[o+32],[]);
     return sim.p.slice();
   });
 });
 const ball=new T.Mesh(new T.SphereGeometry(.12,48,32),ballMaterial());
 scene.add(ball); ball.castShadow=ball.receiveShadow=hoop.castShadow=hoop.receiveShadow=true;
 if(takes[0]){
   const versions=[...document.querySelectorAll('#switch button')];
   versions.forEach((b,i)=>b.onclick=()=>{
     anim=takes[i];ver=i+1;
     versions.forEach((a,j)=>a.setAttribute('aria-pressed',i===j));
     dirty=true;
   });
 }
 const hip=new T.Vector3(),head=new T.Vector3(),M=new T.Matrix4();
 const joint=(i,p)=>p.fromArray(c.jp,3*i).applyMatrix4(M.fromArray(body.sk.data,16*i));
 let prev=0;
 function draw(now){
   requestAnimationFrame(draw);
   const dt=Math.min(.09,(now-prev)/1000);prev=now;
   if(mode || (!active&&!dirty))return;
   if(active){const last=detailRing?Math.min(pack.leave+8,pack.count-1):pack.count-1;at=Math.min(at+dt*(detailRing?18:30),last);if(at===last)run(false)}
   dirty=false;
   const k=Math.floor(at),src=k*pack.stride, end=src+pack.matrices;
   body.sk.data.set(anim.subarray(src,end));body.sk.boneTexture.needsUpdate=true;
   rim.rotation.z=anim[end+32];
   net.p.set(nets[anim===takes[0]?0:1][k]);net.dirty=true;net.draw(.0025);
   ball.position.fromArray(anim,end);ball.rotation.set(0,.48,k*.045);
   const uniforms=body.mat.userData.u;
   uniforms.uBall.value.set(...ball.position.toArray(),.12);
   uniforms.uSway.value.fromArray(anim,end+3);
   uniforms.uHem.value.z=anim[end+6]; uniforms.uHem.value.w=anim[end+7];
   uniforms.uE.value.forEach((v,i)=>v.fromArray(anim,end+8+i*4));
   joint(0,hip);joint(5,head);
   key.target.position.copy(hip);
   key.position.set(4,5,3).add(hip);

   const focus=close?head:hip;
   if(close)focus.y+=.044;else {focus.y+=camera.aspect<.94 ? .092 : .038;focus.lerp(ball.position,.085)}
   if(detailRing)focus.set(BASKET_X-.10,RIM_H-.083,0);
   const d=(detailRing?1.57:close?1.44:5.28)*scale*Math.max(1,(detailRing?.98:close?1.05:.73)/camera.aspect);
   camera.position.set(Math.sin(orbit)*Math.cos(pitch),Math.sin(pitch),Math.cos(orbit)*Math.cos(pitch)).multiplyScalar(d).add(focus);
   camera.lookAt(focus);
   progress.value=k;label.textContent=(k+2)+' / '+(pack.count+1);
   renderer.render(scene,camera);
 }
 show();requestAnimationFrame(draw);
}
start().catch(e=>{note.textContent='無法啟動 3D，仍可切換查看水墨定格。';console.error(e)});
