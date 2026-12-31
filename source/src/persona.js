// 每個人的動作個性：站姿、跑姿、運球的高低和重心、手臂怎麼擺、常用哪一種步伐，六十個人都不一樣。
// 三層：(1) 挑動作片段時的偏好（bias）(2) 姿勢（上身前傾、重心高低、肩膀、手臂）(3) 跟著腳步的擺動。
// 投籃、傳球、上籃、封蓋這些有自己動作的時候全部淡出，不干擾出手和抓球。
import {B,smooth,qexp,qmul} from './skel.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
// lean 前傾（弧度，正＝往前）　crouch 壓低（公尺）　sway 運球時左右晃　twist 跑步時肩膀轉動　arm 手臂離身體多開
// swing 手臂前後擺的幅度（倍）　head 頭（正＝低頭看地板、負＝下巴抬高）　back 站著的時候挺胸（負）或駝背（正）
const ARCH={
  handle: {lean:.055,crouch:.036,sway:.050,twist:.020,arm:.00,swing:1.00,head:-.02,back:.02},
  shooter:{lean:-.01,crouch:.008,sway:.020,twist:.000,arm:-.03,swing:.82,head:-.04,back:-.03},
  speed:  {lean:.120,crouch:.046,sway:.030,twist:.050,arm:-.02,swing:1.32,head:.02,back:.05},
  stopper:{lean:.080,crouch:.050,sway:.015,twist:.010,arm:.09,swing:1.05,head:.00,back:.06},
  all:    {lean:.030,crouch:.022,sway:.030,twist:.015,arm:.02,swing:1.00,head:-.01,back:.00},
  slasher:{lean:.095,crouch:.024,sway:.040,twist:.055,arm:.05,swing:1.38,head:-.03,back:-.01},
  star:   {lean:.020,crouch:.030,sway:.085,twist:.030,arm:.04,swing:.92,head:-.07,back:-.06},
  board:  {lean:.070,crouch:.018,sway:.022,twist:.025,arm:.13,swing:1.12,head:.02,back:.05},
  rim:    {lean:-.005,crouch:.004,sway:.018,twist:-.01,arm:.16,swing:.84,head:-.02,back:-.02},
  post:   {lean:.050,crouch:.032,sway:.045,twist:-.01,arm:.15,swing:.90,head:.00,back:.04},
  stretch:{lean:-.03,crouch:.006,sway:.025,twist:.005,arm:.01,swing:.76,head:-.05,back:-.04},
};
const hash=(u,i)=>{let x=Math.imul(u*7919+i*104729+13,0x9E3779B1);x^=x>>>15;x=Math.imul(x,0x85EBCA6B);x^=x>>>13;return (x>>>0)/4294967296};
const swingOf=(u,i)=>hash(u,i)*2-1;
// 動作片段照「是誰錄的、哪一種步伐」分家族。每個人各有自己偏愛的幾家，其他的要明顯更合適才會用到
const family=n=>{const m=/^(\d+)_(\d+)/.exec(n);if(!m)return n.replace(/[~\d]+.*$/,'')||n;return m[1]==='16'||m[1]==='127'||m[1]==='143'||m[1]==='104'||m[1]==='128'?m[1]+'_'+(m[2]/6|0):m[1]};
const cache=new WeakMap();
export function personaOf(db,uid,arch,H){
  const a=ARCH[arch]||ARCH.all,p={uid,arch,H};
  const amp={lean:.05,crouch:.016,sway:.03,twist:.024,arm:.065,swing:.24,head:.05,back:.075};
  let i=1;for(const k in a)p[k]=a[k]+amp[k]*swingOf(uid,i++);
  p.crouch=clamp(p.crouch,0,.068);p.swing=clamp(p.swing,.6,1.65);p.beat=.85+.3*hash(uid,20);p.tilt=.024*swingOf(uid,21);
  let fam=cache.get(db);if(!fam){fam=db.clips.map(c=>family(c.n));cache.set(db,fam)}
  const like=new Map();p.bias=new Float32Array(fam.length);
  for(let c=0;c<fam.length;c++){const f=fam[c];if(!like.has(f)){let h=0;for(const ch of f)h=Math.imul(h,31)+ch.charCodeAt(0)|0;like.set(f,hash(uid,(h>>>0)%9973+50))}
    // 四成的家族是他的，其餘由近到遠；同一家族裡每一段也有一點偏好
    const u=like.get(f),v=hash(uid,c+3000);p.bias[c]=(u<.4?0:3.2+4.2*(u-.4)/.6)+1.7*v}
  return p;
}
const t=new Float64Array(8);
// 在算骨架位置之前加上去：重心壓低之後，腳還是由原本的踩地修正釘在地上，膝蓋自己會多彎一點
export function wearPersona(anim,dt){
  const p=anim.persona;if(!p)return;
  const {b,root,sim}=anim,L=b.L,sets=anim.sets;
  const busy=anim.act || anim.recv || anim.over || anim.air || anim.airH>.001 || anim.pin || anim.fall || anim.screenLoad || anim.goal.brace;
  const e=busy?1-Math.exp(-dt*(anim.act?.chase?48:20)):1-Math.exp(-dt*4.2);
  anim.wear=anim.fresh?(busy?0:1):(anim.wear||0)+((busy?0:1)-(anim.wear||0))*e;
  const w=anim.wear;if(w<.004)return;
  const speed=Math.hypot(sim.vx,sim.vz),run=smooth(1.2,4.6,speed),walk=smooth(.35,1.3,speed);
  const drib=anim.set===sets.dribL||anim.set===sets.dribR,low=anim.set===sets.def||anim.set===sets.low;
  const hold=anim.set===sets.hold||anim.set===sets.tri;
  const c=anim.wearC??={drib:0,low:0};const kk=1-Math.exp(-dt*5);
  c.drib+=((drib?1:0)-c.drib)*kk;c.low+=((low?1:0)-c.low)*kk;
  // 壓低：運球和防守最明顯，跑起來少一半，站著等球只有一點
  const down=p.crouch*(.22*(1-run)+.95*c.drib*(1-.45*run)+.62*c.low+(hold?.35:0))*w;
  b.root[1]-=Math.min(.066,down)*anim.k;
  // 上身：前傾跟速度走；站著的時候是他平常的體態
  const lean=(p.lean*(.35+.65*Math.max(run,.55*c.drib))*(walk+.55*c.drib*(1-walk)+.35*c.low)+p.back*(1-walk)*(1-c.drib)*(1-c.low))*w;
  // 擺動：照支撐腳的節奏。用兩腳離骨盆的前後差當相位，不會跟腳步脫拍
  const F=anim.feet,sy=Math.sin(root.yaw),cy=Math.cos(root.yaw);
  let ph=0;if(F[0].px!=null&&F[1].px!=null)ph=clamp(((F[0].px-F[1].px)*sy+(F[0].pz-F[1].pz)*cy)/(.62*anim.k),-1,1);
  anim.wearP=anim.fresh?ph:(anim.wearP||0)+(ph-(anim.wearP||0))*(1-Math.exp(-dt*16));ph=anim.wearP;
  const roll=(p.sway*ph*(.45*walk+.55*c.drib)+p.tilt*(1-walk)*(1-c.drib))*w,turn=-p.twist*ph*walk*(1-.5*c.drib)*w*1.6;
  if(Math.abs(lean)+Math.abs(roll)+Math.abs(turn)>.0006)for(let j=1;j<=3;j++){
    const s=j===1?.42:j===2?.34:.24;
    qexp(t,0,lean*s,turn*(j===1?.15:.42),roll*s);qmul(L,4*j,t,0,L,4*j);
  }
  // 頭：前傾的時候眼睛還是看著場上，再加上他自己習慣抬下巴或低頭
  const nod=(-.62*lean+p.head*(1-.4*c.low))*w;
  // 轉在頭的關節上。轉脖子的話，領口那一圈皮膚會從球衣裡頂出來
  qexp(t,0,nod,-.35*turn,-.5*roll);qmul(L,4*B.Head,t,0,L,4*B.Head);
}
