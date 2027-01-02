
// ================= 灌籃 =================
// Keep the spoken category separate from the menu order. Numeric key
// "360" comes first in Object.keys even when it was declared fourth.
const dunkVoice=['one','two','windmill','360','reverse'];
const DUNKS = {
  one: ['單手伸展扣籃',7,'reach'], two: ['雙手暴扣',7.4,'power'],
  tom: ['單手戰斧',8,'tom'], sideTom: ['側身戰斧',8.3,'sideTom'],
  twoTom: ['雙手戰斧',8.2,'twoTom'], clutch: ['空中拉桿扣籃',8.5,'clutch'],
  backOne: ['單手反身扣籃',8.4,'backOne'], reverse: ['雙手倒扣',8.3,'backTwo'],
  windmill: ['大風車',8.6,'windmill'], '360': ['360 轉身扣籃',9,'spin']
};
const dunkOrder=['one','two','tom','sideTom','twoTom','clutch','backOne','reverse','windmill','360'];
const TOMA = new Set([7, 42, 114, 125, 206, 421, 525].map(n => 'dD' + n));
const RIMV = s => V3(s * BASKET_X, RIM_H, 0);
import {dunkForm,gatherDunk,loadDunk} from './dunk-motion.js';
const dunkStyle={tom:'one',twoTom:'two',sideTom:'one',reach:'one',clutch:'one',power:'two',windmill:'windmill',spin:'360',backOne:'reverse',backTwo:'reverse'};
function dunkCut(p){
  const dist=distB(p),B=toRim(p);
  return {dist,lane:p.pos.z*S.attack[p.team]/(dist||1),speed:speedOf(p),
    across:isUser(p)?stickSide(p,B):0,hand:p.A.hand,lift:p.reach+p.runLift,
    spin:p.lastMove==='spin' && p.lastMoveT>0};
}
function dunkClip(p,form){
  const own=sig(p,'dD'),air=sig(p,'dE'),close=sig(p,'dP');
  switch(form){
    case 'tom':return TOMA.has(own)?own:'dD7';
    case 'sideTom':return own && db.by[own].j.lb==='one' ? own : 'dD7';
    case 'twoTom':return [own,air].find(n=>n && db.by[n].j.lb==='two') || 'dD34';
    case 'windmill':return [air,own].find(n=>n && db.by[n].j.lb==='windmill') || 'dD224';
    case 'backOne':return 'gd3';
    case 'backTwo':return air && db.by[air].j.lb==='reverse'?air:'dE15';
    case 'spin':return 'dE212';
    case 'reach':return own && db.by[own].j.lb==='one' && !TOMA.has(own)?own:'dD15';
    case 'clutch':return air && db.by[air].j.lb==='one'?air:'dE212';
    case 'power':return [close,own].find(n=>n && glOf(n).two) || 'gd6';
  }
}
function runDunk(p, read=null, cut=null) {
  const s=S.attack[p.team],rim=RIMV(s),lat=p.pos.z*s,requested=p.forceStyle;
  let K=p.appr && !requested && !p.forceDK ? p.dkpick : null;
  p.forceStyle=null;
  if(!K){
    const c=cut || dunkCut(p), [mark,space]=nearestOpp(p), helper=rimGuard(p);
    // A guard on the far block is not necessarily in the take-off lane.
    // Require an actual path toward the ball to rule out a free finish.
    const guard=helper && (rimWall(p)>.11 || space<1.55 || distB(helper,p.team)<1.16) ? helper : null;
    // The contest and test studio choose a named finish. In a game
    // choose from the actual lane, not the difficulty or a random label.
    const form=p.forceDK?null:requested?
      DUNKS[requested]?.[2] ?? 'reach':
      dunkForm(c,space,guard,distB(p),p.sta,p.lastDunk);
    const n=p.forceDK ? sig(p,p.forceDK)||p.forceDK : dunkClip(p,form);
    const U=glParam(n),left=Math.abs(lat)<.68?c.hand===0:lat<0;
    const style=dunkStyle[form] || db.by[n].j?.lb || (U.two?'two':'one');
    const under=guard || (space<1.7 && mark);
    const away=under && (under.pos.z-p.pos.z)*(rim.x-p.pos.x)+(under.pos.x-p.pos.x)*p.pos.z>0;
    const side=under && !U.two ? away : left;
    const mir=form ? side!==!!U.left : db.by[n].j ?
      (!!p.lefty)!==(Math.abs(lat)>2.2 && (lat<0)!==!!p.lefty && !U.two):
      U.two?lat<0:left!==!!U.left;
    K={n,U,mir,form,style};
  }
  const {n,U,mir,form,style}=K;
  const P=dunkPlan(p,n,mir,rim,U,form);
  p.dkpick=K;
  if(approach(p,P,()=>runDunk(p,read,cut)))return;
  p.dkpick=null;
  if(p.drib)pickUp(p);
  if(form)p.lastDunk=form;
  dunkGo(p,n,{mir,from:P.f,tgt:{x:P.T.x,z:P.T.z,yaw:P.yaw},
    tk:P.tk,scale:clamp(P.sc,.72,1.3),rate:U.rate},style,P,form);
}
// 收球時手還彎著的片段，讓手臂伸展補足距離。用站立摸高限制最高點，助跑另加少量高度。
function dunkHs(p, n, rate = 1, max = 2.7) {
  const peak = p.A.an.airPeak(n, rate);
  const cap = Math.min(p.runLift || 1.03, RIM_H + (glOf(n).two ? .21 : .19) - p.reach) / peak;
  return clamp(Math.min(dunkHop(p, n, rate, true), cap), .85, max);
}
const soar = p => smooth(4.0, 5.6, speedOf(p)) * smooth(2.9, 3.7, distB(p)) * clamp((p.jmp - 0.93) / 0.14, 0.3, 1),   // 衝得快、起跳得早：跳更高、飛更遠
  dunkPlan = (p, n, mir, rim, U, form) => { const b = soar(p), hs = Math.min(2.7,p.runLift / p.A.an.airPeak(n,U.rate), dunkHs(p, n, U.rate) + 0.05 * b);
    // Set the shoulder line before takeoff. On a reverse the body
    // turns away but the hips remain clear of the cylinder.
    const target = form==='backOne' ? {...U,along:-.335,right:.16,yaw:-164} :
      form==='backTwo' ? {...U,along:-.33,right:0,yaw:158} :
      form==='sideTom' ? {...U,along:-.625,right:0,yaw:55} :
      form==='twoTom' ? {...U,along:-.46,right:0} :
      form==='power' || n==='gd6' ? {...U,along:-.435,right:0,yaw:0} :
      form ? {...U,along:form==='windmill'?-.648:form==='clutch'?-.58:-.625,right:.015} : U;
    const P = pathPlan(p, n, mir, rim, target, flyPlan(p, n, hs, U.rate, true, b)); P.hs = hs; return P; };
function standDunk(p) { const own = sig(p, 'dS'), n = own || 'gd7', mir = !!(own && p.lefty), sg = mir ? -1 : 1, s = S.attack[p.team], yaw = dirTo(p, s * BASKET_X, 0), U = glParam(n), ux = Math.sin(yaw), uz = Math.cos(yaw), T = V3(s * BASKET_X + ux * U.along * p.scale - uz * sg * U.right * p.scale, 0, uz * U.along * p.scale + ux * sg * U.right * p.scale); p.forceStyle = null; if (p.drib) pickUp(p); dunkGo(p, n, { mir, from: own ? U.from[0] + 1 : 6, tgt: { x: T.x, z: T.z, yaw: yaw + U.yaw * D2R * sg }, rate: U.rate }, U.two?'two':'one', { T, ux, uz, hs: dunkHs(p, n, U.rate, 5.2) },U.two?'power':'reach'); }   // 原地起跳的片段滯空很短，要跳到手真的搆得到籃框上方（倍率上限放寬；空中的動作會照比例放慢，重力還是真的）——以前封頂在 2.7，只跳 40 公分，球自己飛到籃框上、手在下面追
// 要跳多高：讓扣下去那一格球真的在籃框上方（照這一段動作手的位置算，手往前伸、身體往前折就要跳更高）
function dunkHop(p, name, spd, dunk = false) { const y = RIM_H + 0.18, c = db.by[name], an = p.A.an, o = db.ball(Math.round(c.s + c.i.rel), false, {}); if (!(o.y > 0.5)) return an.hopFor(name, 'rel', y - p.reach, spd, dunk); const a = an.hopLift(name, 'rel', 1, spd, dunk), b = Math.max(0.05, an.hopLift(name, 'rel', 2, spd, dunk) - a); return 1 + (y - o.y * p.A.k - a) / b; }
function dunkGo(p, clip, o, style, P, form) {
  const A0 = p.A.an, s = S.attack[p.team], rim = RIMV(s), hs = P && P.hs || dunkHs(p, clip, o.rate), U = glOf(clip); p.shotKind = 'dunk'; p.released = false; p.sh = null;
  const hand = !!U.left !== !!o.mir ? 0 : 1, two = !!U.two, A = act(p, 'dunk', clip, { ...o, dunk: true, key: 'rel', gain: 1.6, hs, on: k => { if (k === 'land') p.landT = 0.25; }, end: () => { p.dunk = null; p.A.an.pin = null; p.A.fix = null; p.A.rim = null; } }); A.maxWarp = 2.6; A.leap = 1.2; if (P.tk) { A.fast = { to: A.ev.off, r: P.fast }; A.steer = 4; }
  if(form==='spin') A.dunkSpin=o.mir?-1:1;
  p.dunk = { style, form, rev:style==='reverse', hand, two, t: 0, slam: false, dir: V3(-P.ux, 0, -P.uz), rim };
  // 球跟著真人的手，快到籃框時修正到籃框正上方，再往下扣進去
  if(form && p.A.body.c.build?.parts) gatherDunk(p.A,p.dunk);
  dunkFix(p, rim);
  notifyShot(p); cineQueue(p);
}
function dunkFix(p, rim) {
  // 自己收球和接到空接球後，都從同一組手腕、手指和籃框約束開始。
  const { two, hand } = p.dunk;
  p.dunk.grip = !!p.A.body.c.build?.parts;
  p.A.rim = { two, hand, x: rim.x, y: RIM_H, z: 0, R: RIM_MID, w: 1 };
  const e = p.A.an.act.ev;   // 揮臂越來越快，到籃框上方不停留，直接砸進去；往上帶的時候球在籃框外側，不會從網子裡面穿過去
  const W=two?7.1:6.8, release=two?.98:.94;
  if(p.dunk.load)p.A.an.act.strikeFrame=e.rel-W*(1-release);
  p.A.fix = (q, dt) => { if (p.released) return; const f = p.A.an.f, u = p.A.fixU = clamp((f - (e.rel - W)) / W, 0, 1), go = u * u * (1.6 - 0.6 * u), up = smooth(0, 0.62, u), d0 = p.dunk ? p.dunk.dir : V3(), R = p.dunk?.two ? .455 : .405;
    // A standing power finish starts below the net. Bring it to the
    // outside shoulder during the rise, before the hands meet the net.
    const standing=p.dunk?.form==='power',lowCarry=standing ? 1.58 : .72;
    const out = () => { const x = q[0] - rim.x, z = q[2] - rim.z; if ((!standing && q[1] > RIM_H + 0.145) || q[1] < RIM_H - lowCarry || hyp(x, z) >= R) return; const a = x * d0.x + z * d0.z, b = clamp(-x * d0.z + z * d0.x, -R * 0.9, R * 0.9), w = smooth(RIM_H - lowCarry, RIM_H - 0.5, q[1]) * (1 - (standing ? smooth(.365,.64,u) : smooth(RIM_H + 0.10, RIM_H + 0.145, q[1]))), A = lerp(a, Math.max(a, Math.sqrt(R * R - b * b)), w); q[0] = rim.x + d0.x * A - d0.z * b; q[2] = rim.z + d0.z * A + d0.x * b; };
    // 球越過籃圈後，手腕向下壓，球離手繼續向下，手順勢去抓框。
    const uu = (f - (e.rel - W)) / W, dk = p.dunk; if (dk && dt > 0) { const P = p.A.body.P, o = dk.pp; if (o) dk.pv = [(P[0] - o[0]) / dt, (P[1] - o[1]) / dt, (P[2] - o[2]) / dt]; dk.pp = [P[0], P[1], P[2]]; } if (dk && !dk.guiding && uu > 0.5 && dk.mk == null) dk.mk = p.forceMake ?? true;   // 灌得到就進（沒有人的手碰到球就不會彈出來，見 07 的 dunkStop）；指定不進的（灌籃大賽）在往下砸之前就要知道
    const two = dk && dk.two, top = dk?.load ? (two?.21:.233) : two ? .214 : .30;
    const low = dk && dk.mk === false ? .155 : dk?.load ? .105 : two ? .14 : .165;
    const sl = clamp((uu - .5) / (release - .5), 0, 1);
    const h = uu <= .5 ? .17 + (top - .17)*Math.sin(Math.PI*u) : top - (top - low)*Math.pow(sl, 3.2);
    // Carry past the near edge before the wrist rolls over. A forward
    // elbow on the one-handed swing needs space for the forearm here.
    const diagonal=two ? smooth(.28,.65,Math.abs(dk.gripTurn||0)) : 0;
    // Leave a little room outside the tube through the last push
    // with two hands. Otherwise the two possible forearm corrections
    // alternate as the wrist comes directly above the contact normal.
    const clearance=.031*diagonal*smooth(.54,.72,u)*(1-smooth(.85,.98,u))
      + (standing?.062*smooth(.53,.77,u)*(1-smooth(.83,.98,u)):0);
    const centre = clearance + .03 + .035 * smooth(.5, 1.1, uu)
      + (two ? .065*smooth(.35,.61,u)*(1-smooth(.76,.97,u)) : .060*smooth(.54,.74,u)*(1-.36*smooth(.87,.98,u)));
    // A short attempt descends onto the near tube. Let the normal
    // hoop collision generate the carom, instead of flipping the ball
    // upward in midair when the palm opens.
    const off=dk?.load && dk.mk===false ? lerp(centre,RIM_R+.0144,smooth(.5,.92,u)) : centre;
    // Start the gather before the jump apex on clips with a low pocket.
    // Give the elbows room to come forward before extending the wrists.
    if(dk?.load)loadDunk(p.A,dk,q);
    if (!dk?.load && two && uu<.55) {
      const P=p.A.body.P;
      const shoulder=(P[22]+P[34])*.5;
      const lead=smooth(-.80,.12,uu)*(1-smooth(.14,.55,uu));
      q[1]+=lead*Math.max(0,shoulder+.39*p.A.k-q[1]);
    }
    // On a standing gather the ball is already in the net's
    // vertical range when u reaches zero. Apply the radius once.
    // At 240 Hz the old 4.5 cm height window pulled the ball across
    // the ring in three frames. On a standing jump roll both wrists
    // forward over the entire apex, after the ball clears the tube.
    if (u < .64 && !standing) out();
    // An early tomahawk can leave the shoulder a full metre back
    // during extension. Keep circling with the shoulder until the
    // elbow has room to unroll past the leading edge of the ring.
    // On a long take-off the shoulders are still behind the ball
    // as it goes over the lip. The tall wind-up travels further than
    // a direct reach. Two palms roll forward from a shorter arc.
    const carry=dk?.form==='sideTom' || dk?.form==='tom' ? .277 :
      dk?.form==='reach' ? .199 : dk?.form==='twoTom' ? .069 :
      // The outside shoulder is still rounding the turn on a 360.
      // Finish the arc in the hand before driving toward the centre.
      dk?.form==='spin' ? .174 : dk?.form==='windmill' ? .157 : 0;
    const pull = smooth(.41, .89, u), aim = lerp(go, 1, pull)
      - carry*smooth(.39,.65,u)*(1-smooth(.65,.89,u));
    // Keep the centre of the ball and the two grip points on the same
    // approach radius when the shoulders turn across the lane.
    const turn=two ? (dk.gripTurn||0) : 0, co=Math.cos(turn), si=Math.sin(turn);
    const sideX=co*d0.x-si*d0.z,sideZ=si*d0.x+co*d0.z;
    q[0] = lerp(q[0], rim.x + sideX * off, aim); q[2] = lerp(q[2], sideZ * off, aim); q[1] = lerp(q[1], RIM_H + 0.17, up) + h - 0.17;
    // A short wing can reach the apex before the shoulder has travelled
    // over the lip. Keep the carry outside for that part of the swing.
    // Preserve the strike point, elbow reserve and actual bone lengths.
    if(dk?.load && u>.39 && u<.925 &&
       (dk.form==='reach' || dk.form==='power' || dk.form==='windmill' ||
        dk.form==='spin' || dk.form==='clutch' ||
        dk.form==='sideTom' || dk.form==='tom')){
      // Keep a two-hand gather inside the reach of *both* shoulders.
      // The outside elbow of a turning dunk gets there a little later.
      // A tomahawk also turns the shoulder away from the rim. On a
      // long last step the wrist may already be at full extension.
      const a=p.A,P=a.body.P;
      const reach=a.aA+a.aB+(two?.289:dk.form==='clutch'?.284:.304)*a.k;
      let give=0;
      for(let h=0;h<2;h++){
        if(!two && h!==dk.hand)continue;
        const i=h?33:21,x=q[0]-P[i],y=q[1]-P[i+1],z=q[2]-P[i+2];
        const far=x*x+y*y+z*z-reach*reach;
        const along=-(x*sideX+z*sideZ);
        if(far>0 && along>.18)give=Math.max(give,Math.min(dk.form==='clutch'?.126:.078,far/(2*along)));
      }
      give*=smooth(.39,.595,u)*(1-smooth(.77,.925,u));
      q[0]+=give*sideX;q[2]+=give*sideZ;
    }
    if (sl >= 1-1e-7 && ball.holder === p) p.pathRel = true;
    if (u < .64 && (u > 0 || standing)) out();
  };
}
// ================= 傳球 =================
// A runner can still be over the line after a baseline throw-in. The
// lead calculation for the ball is in bounds, but his shoes may not be.
function passOption(q){
  if(!q || !q.onCourt || !q.A || q.hidden || downed(q))return false;
  const x=q.pos.x,z=q.pos.z,mx=HX-Math.abs(x),mz=HZ-Math.abs(z);
  if(mx>3.9 && mz>3.9)return true;
  if(mx<=0 || mz<=0)return false;
  const vx=Math.max(0,Math.sign(x)*q.vel.x),vz=Math.max(0,Math.sign(z)*q.vel.z);
  if(mx<.13+.10*vx+vx*vx/15 || mz<.13+.10*vz+vz*vz/15)return false;
  if(mx>.8 && mz>.8)return true;
  return groundedOutside(q)<0;
}
// A raised shoe can cross the plane of the sideline. A player on the
// floor steps out when a supporting heel or toe actually touches it.
function groundedOutside(q){
  const P=q.A.body.P;
  for(const bone of inboundFeet){
    const j=3*bone,heel=bone===BN.LFoot || bone===BN.RFoot;
    if(P[j+1]<(heel ? .118 : .070)*q.scale && (Math.abs(P[j])>=HX || Math.abs(P[j+2])>=HZ))return j;
  }
  return -1;
}
function passTarget(p,dir){
  let best=null,cost=Infinity;
  const s=S.attack[p.team],front=S.phase==='live' && S.poss===p.team && S.fc;
  for(const t of teams[p.team]){
    if(t===p || !passOption(t))continue;
    // Never redirect a button pass to a backcourt violation just
    // because an intended corner receiver stepped out of bounds.
    if(front && t.pos.x*s+Math.min(0,t.vel.x*s)*.3<=.18)continue;
    const dx=t.pos.x-p.pos.x,dz=t.pos.z-p.pos.z,d=hyp(dx,dz);
    const angle=dir?Math.acos(clamp((dx*dir.x+dz*dir.z)/((d*hyp(dir.x,dir.z))||1),-1,1)):0;
    const score=d*.05+angle*2.2;
    if(score<cost){cost=score;best=t}
  }
  return best;
}
import {PassStroke,passHand,catchPoint,bouncePlant,inboundArc,runPocket,postTarget} from './pass-motion.js';
import {readLane,passStyle,bounceFlight} from './passing.js';

// A deliberate lob call can start a cut. The AI still evaluates screens,
// defender proximity and its willingness to take the risk in lobOK().
function lobTarget(p,dir){
  if(!p || !p.A || p.action || S.phase!=='live' || ball.holder!==p)return null;
  const dist=distB(p);
  if(dist<2.4 || dist>12.6)return null;
  let best=null,score=-Infinity;
  for(const q of teams[p.team]){
    if(q===p || !q.canDunk || q.sta<.22 || !canAct(q) || !passOption(q))continue;
    const d=distB(q),dx=q.pos.x-p.pos.x,dz=q.pos.z-p.pos.z,gap=hyp(dx,dz);
    if(d<.65 || d>5.5 || gap<1.65 || gap>12.6 || d>dist+1.1)continue;
    const approach=((basketX(q.team)-q.pos.x)*q.vel.x-q.pos.z*q.vel.z)/d;
    if(approach< -1.65 || d>4.6 && approach<.35)continue;
    const aim=dir?(dx*dir.x+dz*dir.z)/gap:0;
    const value=1.25*aim+.26*approach+.38*Math.min(2,nearestOpp(q)[1])
      -Math.abs(d-2.6)*.32+(q.cutting>0?.4:0);
    if(value>score && lobCan(q)){best=q;score=value}
  }
  return best;
}
function requestPass(p,dir,onlyLob=false,buffered=false){
  const target=(onlyLob || buffered || inp.sprintHeld || inp.b3) && lobTarget(p,dir);
  if(target)return doPass(p,target,12.5,true);
  if(!onlyLob)doPass(p,passTarget(p,dir));
}
function behindDelivery(p,side,release,backCut){
  // Local +X points to the left. Send left with the right hand and
  // right with the left, irrespective of team, camera, or handedness.
  const a=p.A,mirror=side<0,hand=mirror?0:1;
  const motion=act(p,'pass','pick2back_7',{from:52,mir:mirror,rate:1.08,keepBall:true,
    on:key=>{if(key==='deliver')motion.deliver=release}});
  motion.rearHand=hand;
  motion.ev.deliver=motion.c.s+64;
  motion.to=motion.c.s+72;
  if(backCut){
    // A trailer can cut forward during the gather. Pivot over the
    // loading hip to leave a clear lane behind the pelvis on release.
    const start=p.facing,to=p.passTo;
    motion.key=motion.ev.deliver;
    motion.az=()=>{
      const lead=.33+Math.max(0,(motion.key-a.an.f)/32.4);
      const aim=dirTo(p,to.pos.x+lead*to.vel.x,to.pos.z+lead*to.vel.z);
      return start+side*clamp(side*wrap(aim-start)-2.10,-1.12,-.08);
    };
    motion.tgt={yaw:motion.az()};
  }
  const from=[a.bl.x,a.bl.y,a.bl.z],hip=a.body.P.slice(0,3);
  const support={l:hand?0:1,r:hand?1:0,up:0,dir:[0,.34,0]};
  a.bl.m='path';a.bl.src='p';a.bl.ox=a.bl.oy=a.bl.oz=0;
  a.path=(dt,out)=>{
    const u=clamp((a.an.f-motion.c.s-52)/12,0,1),y=a.an.root.yaw;
    const P=a.body.P,k=a.body.c.H/1.9,cs=Math.cos(y),sn=Math.sin(y);
    const th=u*Math.PI*.98;
    const x=-side*(.31+.20*Math.sin(th))*(1-.72*smooth(.6,1,u))*k;
    const z=(.34*Math.cos(th)-.02)*k;
    const blend=smooth(0,.46,u);
    // Carry the starting pocket along with the pelvis in stride. A
    // world-fixed gather leaves the ball behind a running ballhandler.
    out[0]=lerp(from[0]+P[0]-hip[0],P[0]+cs*x+sn*z,blend);
    out[1]=lerp(from[1],P[1]+(.13-.18*Math.sin(th))*k,blend);
    out[2]=lerp(from[2]+P[2]-hip[2],P[2]-sn*x+cs*z,blend);
    const dir=support.dir;
    // Roll onto the trailing pads before the ball leaves the hip.
    // Otherwise an extending fingertip can block its own pass.
    const turn=smooth(.42,.89,u),to=p.passTo;
    if(turn>0 && to){
      const x=to.pos.x+.26*to.vel.x-out[0],z=to.pos.z+.26*to.vel.z-out[2];
      const scale=.13/(hyp(x,z)||1);
      const palm=motion.trail??=[0,0,0];
      palm[0]=-x*scale;palm[1]=.012;palm[2]=-z*scale;
      motion.cup=turn;
    }
    dir[0]=-side*cs;dir[2]=side*sn;
    // The palm trails the ball around the hip. Keep its arc within
    // the current shoulder's reach while the upper body recoils.
    const w=smooth(.28,.68,u),s=hand?33:21;
    dir[1]=.34-.20*w;
    dir[0]+=sn*.35*w;dir[2]+=cs*.35*w;
    const dx=out[0]+dir[0]*BALL_R-P[s],dz=out[2]+dir[2]*BALL_R-P[s+2];
    const reach=a.aA+a.aB+.046*k;
    const floor=P[s+1]-dir[1]*BALL_R-Math.sqrt(Math.max(.045,reach*reach-dx*dx-dz*dz));
    out[1]+=w*Math.max(0,floor-out[1]);
    return support;
  };
}
// Clip, entry frame, release offset in degrees, playback rate.
// The three fake and dead-ball clips have their own original release timings.
const shortDeliveries=[['ps1',.5,-4,.95],['ps2',7.5,10,1.05],['ps3',7.5,-13,1.05]];
const delivery={
  passC:shortDeliveries[1],passB:['ps3',6,-13,1.04],passH:shortDeliveries[0],
  passO:['gps1',14,18,1.38],high:['gps1',11,18,1.35],outlet:['gps3',13,22,1.25],
  lobGather:['gps1',15,18,1.35],
  hook:['gps3',10,24,1.14],shovel:['gps3',16,17,1.25],pocket:['gps3',15,19,1.34],
  skip:['gps1',12,18,1.35],touch:['ps2',10,10,1.24],
  wrap:['gps3',14,22,1.32],lead:['gps3',15,22,1.42],lookaway:['gps3',14,22,1.36],oop:['ps1',.5,-4,1.04]
};
function doPass(p,to,speed=12.5,called=false){
  if(!to || to===p || to.team!==p.team || ball.holder!==p || p.action || !p.A)return;
  if((S.phase==='live' || S.phase==='inbound') && !passOption(to))return;
  // 已經過半場：電腦不把球傳給還在後場、或正往後場退的隊友（回場違例）。搶到進攻籃板就往後長傳時最常發生
  // 自己快跨過中線時也一樣：起手到放手之間人已經過線，球就變成往後場傳
  if(S.phase==='live' && !called && !isUser(p) && (to.pos.x+to.vel.x*.45)*S.attack[p.team]<.5 &&
     (S.fc || (p.pos.x+p.vel.x*.55)*S.attack[p.team]>-.4))return;
  if(p.A.bl.fly){const q=isUser(p)&&!globalThis.OLDKEYS;if(q)p.A.bl.rush=2.1;p.queue={fn:()=>doPass(p,to,speed,called),t:q?.14:.4};return}   // 玩家按了傳球：球加快彈回來，不空等
  if(isUser(p) && S.phase==='live'){scNote(p,'act','p',.95);scNote(p,'to',to.num,.94)}
  to.gotFrom=p;
  to.runSide=0;
  if(S.phase==='live')S.passN=(S.passN||0)+1;
  const lane=readLane(p,to,opp(p)),side=Math.sign(lane.turn)||1;
  const live=S.phase==='live',inbound=S.phase==='inbound';
  const want=live && (called && lobCan(to) || p.wantLob && lobOK(p,to));
  const recentBehind=S.gameT<S.behindUntil[p.team];
  let kind=want?'oop':passStyle(lane,p.post,handOff(p,to),live?p:null,recentBehind);
  if(live && !want && !p.post && !globalThis.OLDCUT)kind=saferPass(p,to,kind,lane);
  // 要傳之前最後看一眼：從起手到球離手要 0.4 秒左右，照那時候守的人會站的位置再算一次。會被抄走就不傳，先把球拿穩、下一眼再找人
  if(live && !want && !called && !isUser(p) && !globalThis.NVETO && !['passH','behind'].includes(kind) &&
     p.action!=='dive' && S.shotClock>3.2 && S.clock>3 && (S.fc || S.bcT<5.5) && !(p.keyT>2) && (S.gameT-(p.vetoT||-9)>2.6 || S.gameT-(p.vetoT||-9)<.02 || (p.vetoN||0)<3)){
    const o=[.28,.44].map(l=>passOdds(p,to,kind,l)?.p||0),risk=Math.max(o[0],.85*o[1]);
    if(risk>.17 && Math.random()<.93*Math.min(1.05,p.pass)){
      p.vetoN=S.gameT-(p.vetoT||-9)>2.6?1:(p.vetoN||0)+1;p.vetoT=S.gameT;p.decT=Math.max(p.decT||0,.14);
      if(S.passN)S.passN--;
      return;
    }
  }
  if(globalThis.CAL && live)calPass(p,to);
  const PLOG=globalThis.PLOG;if(PLOG && live && !want){const o=passOdds(p,to,kind);PLOG.push({t:S.gameT,p:+(o?.p||0).toFixed(2),b:+!!o?.body,kind,d:+lane.d.toFixed(1),u:+isUser(p),team:p.team,hold:+p.holdT.toFixed(1),role:p.role,sc:S.shotClock|0,sp:+speedOf(p).toFixed(1),cd:+nearestOpp(p)[1].toFixed(1)})}
  p.preShot=null;
  p.passTo=to;p.passSpd=speed;p.passKind=kind;p.wantLob=false;
  // Don't turn the receiver back into a short feed as the passer
  // draws level. Keep the next stride through the gather.
  p.runThrough=live && (S.trans?.team===p.team || !S.fc) &&
    lane.d<2.06 && kind!=='oop' && kind!=='passH' && breakLane(to,p,true);
  p.laneCut=live && !want && !globalThis.OLDCUT ? spotPass(p,to,kind) : null;   // 傳球的起手動作：站在路線旁的人看得出來，先往球路移
  // Once the passer commits, ease out of the call for the ball. A
  // cutter signalling for a lob must still receive a chest pass low.
  const call=to.A?.an?.ov;
  if(call && (call.c.n===SIGNAL.lob || call.c.n===SIGNAL.want ||
              call.c.n===SIGNAL.call))call.out=true;
  if(want && live)p.lobPl=lobPlan(to);
  p.lobCv=want && live ? lobPick(to,p.lobPl.o.T,Math.max(.82,Math.min(LOBMAX,p.lobPl.need))+.25) : null;   // 傳高球的起手動作看得出來：守方在球離手之前就開始往接球點跑
  p.bounceLane=live && kind==='passB' ? lane.bounceLane : null;
  const a=p.A;
  let pickup=p.drib ? a.bl.h : -1;
  if(live && kind!=='passH' && kind!=='behind' && !p.drib && a.heldCatch){
    // On a catch and swing start from the hand still supporting the
    // ball. Do not skip across the chest to the outside throwing hand.
    const v=a._cp||=[];
    pickup=+(a.handContact(1,v)<a.handContact(0,v));
  }
  if(kind!=='passH' && (live || inbound)){
    // The displayed start already contains the previous torso offset.
    a.bo.fill(0);
    a.bsh?.fill(0);
  }
  if(p.drib)pickUp(p);
  p.post=null;
  const deliver=()=>{
    if(ball.holder!==p || p.passTo!==to)return;
    throwPass(p);
    if(live && (kind==='behind' || kind==='passH')){
      const a=p.A;
      a.passFinish={kind,hand:kind==='behind'?a.an.act?.rearHand:-1,age:0,clip:a.an.ov||a.an.act};
    }
  };
  if(kind==='behind')return behindDelivery(p,side,deliver,lane.backCut);
  const directed=inbound || live && kind!=='passH';
  const hand=live && directed ? passHand(lane,p,kind) : -1;
  // Start a wing push with the one-arm delivery, otherwise the original
  // two-hand clip continues pushing the guide hand after it lets go.
  const singlePush=hand>=0 && (kind==='passC' || kind==='passB');
  // A lob after a bounce starts down at the hip. Use the high
  // gather so the guide hand can join before the release overhead.
  const lob=kind==='oop' && canTakeLob(to) ? lobPlan(to).o.at : null;
  const style=singlePush ? (kind==='passB'?'pocket':'lead') :
    kind==='oop' && pickup>=0 ? (lob?'lobGather':'high') : kind;
  const [clip,entry,az,prt]=delivery[style];
  // When the user taps early, the inbounder may still be facing the
  // stands. Use the preparation step and turn before raising the ball.
  const wheel=Math.abs(lane.turn)>1.12 && (inbound || directed && hand<0);
  const windup=wheel ? Math.ceil((Math.abs(lane.turn)-1.12)*5) : 0;
  const gather=pickup>=0 && directed && !a.heldCatch;
  const extra=gather ? (hand!==pickup?5:3) : 0;
  const from=Math.max(0,entry-Math.max(windup,extra));
  const mir=hand>=0 ? hand===0 : wheel ? az*lane.turn<0 : clip==='gps3' ? side>0 : !!p.lefty;
  const trim=az*D2R*(mir?-1:1);
  let stroke;
  // Lead the lob to the airborne catch. Steering the shoulders towards
  // a cutter's feet could send the pass out sideways on a baseline cut.
  const yaw=()=>stroke ? stroke.aim() : lob ? dirTo(p,lob.x,lob.z)-trim :
    dirTo(p,to.pos.x+to.vel.x*.3,to.pos.z+to.vel.z*.3)-trim;
  if(kind==='lookaway'){
    const fake=p.facing-side*.38;
    p.passDecoy=V3(p.pos.x+Math.sin(fake)*5,1.55,p.pos.z+Math.cos(fake)*5);
  }
  const turn=Math.abs(wrap(yaw()-p.facing));
  // The animation event is evaluated before the skeleton. Let the release
  // frame finish its hand solve before sampling the ball for flight.
  const on=key=>{
    if(key!=='rel')return;
    if(stroke)stroke.pending=true;
    else deliver();
  };
  let motion;
  // The planted gps3 clip steps through a quarter turn. Mirroring
  // its feet from the throwing hand would turn away from the wing
  // and can send the root around the long side of the angle seam.
  const plant=directed && clip==='gps3' && Math.abs(lane.turn)>.55;
  const plantSide=plant ? lane.turn<0 : mir;
  // A jog leaves time to plant and open the hips to a wide pass.
  // Keep the running stride for a sprint or a short forward push.
  const stepToWing=plant && Math.abs(lane.turn)>1.10 && speedOf(p)<2.75;
  if(inbound || stepToWing || speedOf(p)<1.5 && (turn<2 || plant) || directed && Math.abs(lane.turn)>1.76){
    const tgt={yaw:yaw()};
    if(inbound && S.ib){
      const {stance,inward}=S.ib;
      // Stay over the planted feet, without drifting toward the cutter.
      const step=Math.min(0,(stance.x-p.pos.x)*inward.x+(stance.z-p.pos.z)*inward.z);
      tgt.x=p.pos.x+step*inward.x;
      tgt.z=p.pos.z+step*inward.z;
    }
    // Keep a planted lob in the same gather window as the moving
    // delivery. The dribbler still has to load the second hand.
    const rate=style==='lobGather' ? prt : Math.min(1.15,prt);
    motion=act(p,'pass',clip,{from,mir:plantSide,swapArms:plantSide!==mir,key:'rel',tgt,gain:2.2,rate,on});
    motion.az=plant ? ()=>{stroke.aim();return stroke.hips()} : yaw;
    if(plant){motion.wingStep=true;motion.turn=lane.turn}
    if(inbound){
      motion.inboundGrip=new Float32Array(6);
      for(let h=0;h<2;h++)p.A.palm(h,motion.inboundGrip,3*h);
    }
    if(wheel)motion.wheel=true;
    motion.to=motion.ev.rel+9;
  }else{
    p.action='pass';p.actT=0;p.passYaw=yaw;
    motion=p.A.an.overlay(clip,{from,mir,rate:prt,inT:.17,outT:.24,to:evFrame(clip,'rel')+8,on,
      end:()=>{if(p.action==='pass')p.action=null;if(p.passYaw===yaw)p.passYaw=null}});
    motion.yaw=yaw();p.A.bl.m='ov';
  }
  if(directed){
    motion.pickup=pickup;
    if(lob)motion.lobPoint=lob;
    stroke=motion.stroke=new PassStroke(p,to,kind,hand,motion,from,trim);
    const a=p.A,b=a.bl;
    if(live && kind==='passB' && !stroke.one && !stroke.pads){
      // Six palm coordinates followed by both upper-arm and
      // forearm rotations. A dribble pickup has its own palm trace.
      stroke.pushGrip=new Float32Array(22);
      for(let h=0;h<2;h++)a.palm(h,stroke.pushGrip,h*3);
    }
    b.m='path';b.src='p';b.ox=b.oy=b.oz=0;
    a.path=(dt,q)=>stroke.carry(dt,q);
  }
}
function sendStroke(p,stroke){
  stroke.pending=false;
  if(ball.holder!==p || p.action!=='pass' || p.passTo!==stroke.to)return;
  stroke.sent=true;stroke.age=0;
  throwPass(p);
  const v=ball.vel;
  stroke.angle=Math.atan2(v.x,v.z);
  stroke.release(p.A,v);
  p.A.path=null;
}
function canTakeLob(to){
  return S.phase==='live' && to.canDunk && canAct(to) && distB(to)<6.4;
}
// 射手站在線內一步：球傳到他外側半步，接球時順勢退到三分線外，不會踩在線內一步接了就投長兩分
function leadOut(tgt,to,kind,T){
  if(globalThis.NOLO || S.phase!=='live' || !S.fc || to.three<.85 || to.role>3 || to.cutting>0 || to.action ||
     kind==='oop' || kind==='outlet' || kind==='pocket')return;
  const t=to.team,g=lineGap(to.pos.x,to.pos.z,t),bx=basketX(t),d=hyp(to.pos.x-bx,to.pos.z)||1;
  const into=((bx-to.pos.x)*to.vel.x-to.pos.z*to.vel.z)/d;
  if(g>.3 || g<-1.2 || into>1.6)return;
  const k=Math.min(.42-g,.25+2.3*T-.3*Math.max(0,into));if(k<=0)return;
  const c=BASKET_X-Math.sqrt(THREE_R**2-THREE_SIDE**2),side=to.pos.x*S.attack[t]>c;
  const ux=side?0:(to.pos.x-bx)/d,uz=side?Math.sign(to.pos.z):to.pos.z/d;
  tgt.x=clamp(tgt.x+ux*k,-HX+.6,HX-.6);tgt.z=clamp(tgt.z+uz*k,-HZ+.36,HZ-.36);
}
function throwPass(p) {
  const to = p.passTo, speed = p.passSpd, kind = p.passKind; p.passTo = null; p.wantLob = false;
  const quickShot=p.preShot;
  p.preShot=null;
  if(kind==='behind')S.behindUntil[p.team]=S.gameT+12;
  if(kind==='oop' && canTakeLob(to))
    return lobPass(p,to);
  if(kind==='passH'){
    const b=p.A.bl,from=V3(b.x,b.y,b.z),c=chest(to);
    // Give the ball on the inside hip as the cutter plants near a
    // boundary, rather than leading them over the baseline.
    const tgt=V3(clamp(c.x+to.vel.x*.16,-HX+.54,HX-.54),1.08*to.scale,
                 clamp(c.z+to.vel.z*.16,-HZ+.54,HZ-.54));
    const T=clamp(from.distanceTo(tgt)/4.2,.12,.3),v=tgt.clone().sub(from).divideScalar(T);
    v.y+=.5*G*T;
    releaseBall(p,'pass');ball.pos.copy(from);ball.vel.copy(v);
    ball.pass={from:p,to,t:0,T,tried:new Set(),kind,tgt,quickShot,hand:true,prep:p.actT};
    sfx.pass(from,v,camera);
    p.noGrabT=.35;return;
  }
  // 趴在地上傳：球從手上（地板高度）出去，不會突然跳到胸口的高度
  const b=p.A.bl,from=V3(b.x,b.y,b.z);
  const bounce=kind==='passB'||kind==='pocket',tgt=V3();
  to.runSide=0;
  let T=catchPoint(tgt,p,to,kind,from);
  leadOut(tgt,to,kind,T);
  const catchY=tgt.y;
  if(S.phase==='inbound' && kind==='passO')T=inboundArc(from,tgt,T,opp(p));
  const lane=p.bounceLane;
  p.bounceLane=null;
  const v=tgt.clone().sub(from).divideScalar(T);v.y+=.5*G*T;
  if(bounce){
    const flight=bounceFlight(from.y,catchY,BALL_R,G,T);
    v.set((tgt.x-from.x)*flight.horizontal,flight.vy,(tgt.z-from.z)*flight.horizontal);
  }
  releaseBall(p,'pass');ball.pos.copy(from);ball.vel.copy(v);
  ball.pass={from:p,to,t:0,T,tried:new Set(),kind,bounce,quickShot,tgt:tgt.clone(),prep:p.actT};
  // Lock the near shoulder once, at release. The passer may have
  // gathered on the other side, or the cutter just rounded a screen.
  if((kind==='passO' || kind==='passC') && postTarget(to,from,kind==='passC'))ball.pass.openPost=true;
  if(to.runSide && !bounce && kind!=='outlet' && kind!=='high'){
    ball.pass.o={x:from.x,z:from.z};
    ball.pass.stride=to.runSide;
  }
  if(!globalThis.OLDCUT)planCut(ball.pass);
  if(globalThis.PLOG?.length){const L=globalThis.PLOG,e=L[L.length-1],c=ball.pass.cut;e.rel=+(S.gameT-e.t).toFixed(2);e.cp=c?+c.p.toFixed(2):0;e.ok=c?.ok?1:0;e.ps=ball.pass}
  // Plant behind the pocket. Chasing the ball's endpoint with the feet
  // puts the receiver's chest between the hands and the incoming ball.
  const groundSpeed=hyp(v.x,v.z)||1;
  const closing=-(to.vel.x*v.x+to.vel.z*v.z)/groundSpeed;
  const facing=-(Math.sin(to.facing)*v.x+Math.cos(to.facing)*v.z)/groundSpeed;
  if(S.phase==='inbound' || kind==='outlet' || T<.36 && (kind==='passC'||kind==='lookaway') &&
     (closing>.65 || closing>-.5 && facing>.62)){
    // A cutter coming back towards a short pass will keep closing
    // even while braking. Give the hands room before reaching the
    // ball. A corner player still has to plant inside both lines.
    const step=(kind==='outlet'?.41:.36)/groundSpeed;
    ball.pass.feet={x:clamp(tgt.x+v.x*step,.61-HX,HX-.61),
                    z:clamp(tgt.z+v.z*step,.61-HZ,HZ-.61)};
  }else if(lane && kind==='passB'){
    ball.pass.outside=true;
    ball.pass.feet=bouncePlant(lane,to,tgt,v,T);
  }
  sfx.pass(from,v,camera);
  if (S.phase === 'live' && S.fc && isUser(p)) p.gg = S.gameT;   // 玩家傳完球，操作權會跳到接球的人身上；留下來的這個人接著要做什麼，看 10i_mates.js
  if (S.phase === 'live' && S.fc && !isUser(p)) { if (p.role <= 2 && distB(p) > 5 && Math.random() < 0.3 &&
      !S.screen[p.team] && !S.off?.[p.team] && !teams[p.team].some(q=>q!==p && (q.cutting>0 || q.oop))) { p.cutting = 1.5; p.cutSide = clamp(-p.pos.z * 0.2, -1, 1); } else { p.relocT = 3; p.reloc = [rand(-1.5, 1.0), (to.pos.z > p.pos.z ? -1 : 1) * rand(1.0, 2.2)]; } } p.noGrabT = 0.35;
}
const oopHs = (p, n, rt) => clamp(Math.max(p.A.an.hopFor(n, 'top', RIM_H + 0.18 - p.reach, rt), dunkHop(p, n, rt)), 0.85, 2.3);
// 高球要傳到哪：依接球人自己的空中接力動作，算出「接到球那一格」手在哪裡
function oopPlan(to, running=false) {
  const s = S.attack[to.team], rim = RIMV(s), dir = V3(to.pos.x + to.vel.x * 0.35 - rim.x, 0, to.pos.z + to.vel.z * 0.35); if (dir.x * s > -0.25) dir.x = -s * 0.25; dir.normalize();
  // Twelve players have a dedicated catch. Retarget the same two-phase
  // takeoff and catch for the others, retaining their reach, lift and stride.
  // The generic rebound clip has no ball curves to synchronize against.
  const n = (!running && sig(to, 'dO')) || (db.by.dO7 ? 'dO7' : null), ux = -dir.x, uz = -dir.z, k = to.scale;
  if (!n) return { dir, T: V3(rim.x + dir.x * 0.62, 0, dir.z * 0.62), at: V3(rim.x + dir.x * 0.5, RIM_H + 0.32, dir.z * 0.5) };
  const c = db.by[n], U = glParam(n), mir = !!to.lefty && !U.two, sg = mir ? -1 : 1, t0 = Math.round(c.s + c.i.top), t1 = Math.round(c.s + c.i.rel), D = db.rootDelta(t0, t1, false, {}), a = db.palmAt(t0, false, 0, new Float32Array(3)), b = db.palmAt(t0, false, 1, new Float32Array(3)), al = (a[2] + b[2]) / 2 * k, hs = oopHs(to, n, c.j.rt), an = to.A.an, tr = clamp((an.airSec(c.i, c.i.rel, hs, c.j.rt) - an.airSec(c.i, c.i.top, hs, c.j.rt)) * 2.3, hyp(D.x, D.z) * k, 0.8);   // 接到球之後還會往籃框飄多遠：接球點往外移，扣的那一刻人剛好在籃框前面
  const T = V3(rim.x + ux * U.along * k - uz * sg * U.right * k, 0, uz * U.along * k + ux * sg * U.right * k), R = T.clone(); T.x -= ux * tr; T.z -= uz * tr; return { dir, n, U, mir, two: !!U.two, hand: !!U.left !== mir ? 0 : 1, T, R, yaw: Math.atan2(ux, uz) + U.yaw * D2R * sg, at: V3(T.x + ux * al, RIM_H + 0.09, T.z + uz * al) };
}
// 接高球的人要先用跑的到起跳點，再照動作本身的步伐起跳：算出起跳點在哪、從動作的第幾格開始、總共要多久。
// 不能靠把人硬拉過去（以前站在四公尺外也會滑到籃下、在空中飛五公尺）。來不及的就不能傳高球（LOBMAX）
const LOBMAX = 1.46;
function lobPlan(to) {
  // A practice reset and a new possession can have the same clock
  // value. A takeoff mark on the old end is not a reachable lob.
  const s=S.attack[to.team];
  if(to.lpT===S.gameT && to.lpP && to.lpSide===s &&
     to.lpX===to.pos.x && to.lpZ===to.pos.z)return to.lpP;
  to.lpSide=s;to.lpX=to.pos.x;to.lpZ=to.pos.z;
  to.lpT=S.gameT;
  const o=oopPlan(to);
  if(!o.n)return to.lpP={o,x:o.T.x,z:o.T.z,f:0,need:eta(to,o.T.x,o.T.z,.5)+.5};
  let best=lobEntry(to,o);
  // A big already on the block can jump off a standstill. On a cut
  // from the wing allow the running plant if it actually saves time.
  if(o.n!=='dO7' && db.by.dO7 && hyp(to.pos.x-o.T.x,to.pos.z-o.T.z)>1.15 &&
     hyp(best.x-o.T.x,best.z-o.T.z)<1.12){
    const stride=lobEntry(to,oopPlan(to,true));
    if(stride.need+.05<best.need)best=stride;
  }
  return to.lpP=best;
}
function lobEntry(to,o){
  const c = db.by[o.n], j = c.j, k = to.A.k, air = to.A.an.airSec(c.i, c.i.top, oopHs(to, o.n, j.rt), j.rt); let best = null;
  for (let u = 0; u <= 2; u++) {
    const f = Math.round(lerp(j.fr[0], j.fr[1], u / 2)), D = db.rootDelta(Math.round(c.s + f), Math.round(c.s + c.i.top), o.mir, {}), y = o.yaw - (D.yaw || 0), cs = Math.cos(y), sn = Math.sin(y), x = o.T.x - (cs * D.x + sn * D.z) * k, z = o.T.z - (-sn * D.x + cs * D.z) * k, need = eta(to, x, z, 0.4) + (c.i.off - f) / 30 / j.rt + air + 0.03;
    if (!best || need < best.need) best = { o, x, z, f, need };
  }
  return best;
}
const lobCan = to => lobPlan(to).need < LOBMAX + 0.25;   // 起手到放手大約還有四分之一秒可以先跑
function lobPass(p, to) {
  const P = lobPlan(to), o = P.o, b = p.A.bl, from = V3(b.x, b.y, b.z), tgt = o.at, T = clamp(Math.max(from.distanceTo(tgt) / 9, P.need), 0.82, LOBMAX), v = tgt.clone().sub(from).divideScalar(T); v.y += 0.5 * G * T;
  releaseBall(p, 'pass'); ball.pos.copy(from); ball.vel.copy(v); ball.pass = { from: p, to, t: 0, T, tried: new Set(), kind:'oop', lob: true, tgt: tgt.clone() }; to.oop = { t: 0, T, spot: V3(P.x, 0, P.z), f0: P.f, dir: o.dir, o }; p.noGrabT = 0.4;
  lobGuard(ball.pass, o.T); { const dx = basketX(to.team) - to.pos.x, dz = -to.pos.z, l = hyp(dx, dz) || 1; ball.pass.slow = (to.vel.x * dx + to.vel.z * dz) / l < 1.5 && l > 1.4; }
  if (isUser(p) && S.phase === 'live') scNote(p, 'act', 'l', 0.95);
  sfx.pass(from,v,camera);
}
// 高球要飛 0.8 秒以上，守方看得到：最來得及的那個人衝到接球點旁邊（自己來的那一側，不跟接球的人搶同一格），跳起來把球撥掉。
// 手真的碰到球才算；來不及、或被甩在後面太遠就沒有人去
const lobGuard = (ps, at) => { ps.cov = lobPick(ps.to, at, ps.T); };
function lobPick(to, at, T) {
  let best = null, bm = -0.4;
  for (const q of opp(to)) {
    if (isUser(q) || !canAct(q) || downed(q) || airborne(q)) continue; const dx = q.pos.x - at.x, dz = q.pos.z - at.z, l = hyp(dx, dz) || 1, r = Math.min(l, 0.62), x = at.x + dx / l * r, z = at.z + dz / l * r;
    const m = T - 0.36 - eta(q, x, z, 0.25) + (guardOf(to) === q ? 0.08 : 0) + (q.role >= 3 ? 0.08 : 0) - (q.team === 1 ? (D().react - 1) * 0.3 : 0); if (m > bm) { bm = m; best = { q, x, z, m }; }
  }
  return best;
}
import {tipLob} from './receive.js';
function lobDefend(ps, left) {
  const C = ps.cov; if (!C) return false; const q = C.q, dx = ps.tgt.x - q.pos.x, dz = ps.tgt.z - q.pos.z, d = hyp(dx, dz);
  if (!C.j) {
    const v = q.num % 3, clip = ['gb4', 'gb5', 'gb3'][v], from = [6, 4, 5][v], lead = (db.by[clip].i.apex - from) / 30 / 1.14; if (left > lead + 0.02) return false; C.j = 1;
    if (d > 1.15 || !canAct(q) || airborne(q)) { ps.cov = null; return false; } const yaw = Math.atan2(dx, dz), go = clamp(d - 0.42, 0, 0.35), side = (ball.pos.x - q.pos.x) * Math.cos(yaw) - (ball.pos.z - q.pos.z) * Math.sin(yaw), left_ = side > 0;
    act(q, 'block', clip, { from, mir: left_, key: 'apex', gain: 1.5, hs: q.A.an.hopFor(clip, 'apex', clamp(ps.tgt.y - q.reach + 0.03, 0.3, (0.56 + 0.12 * q.blk) * q.jmp), 1.14), rate: 1.14, tgt: { x: q.pos.x + dx / (d || 1) * go, z: q.pos.z + dz / (d || 1) * go, yaw }, on: k => { if (k === 'land') { q.landT = 0.2; q.lobTip = false; } }, end: () => { q.lobTip = false; } });
    q.act.maxWarp = 1.3; q.act.leap = 0.35; q.act.to = Math.min(q.act.to, q.act.ev.land + 9); q.reachBall = left_ ? 0 : 1; q.lobTip = true; return false;
  }
  if (q.action !== 'block' || !airborne(q)) return false;
  if (palmGap(q) > .38) { C.track = false; return false; }
  if (!tipLob(C, q.A, ball.pos)) return false;
  // A tip changes last touch. Credit a steal and announce it only
  // when this team controls the loose ball, including a teammate's save.
  ball.poke={handler:ps.from,defender:q,pass:true};
  ps.deflected=true;
  sfx.oh(); sfx.poke(ball.pos, camera);
  cancelLobGrip(ps.to);
  ps.to.oop=null;
  ball.state='loose'; ball.lastTeam=q.team;
  const l=hyp(ball.vel.x,ball.vel.z)||1;
  ball.vel.set(dx/(d||1)*1.2+ball.vel.x/l*.8+rand(-1.2,1.2),.6,
    dz/(d||1)*1.2+ball.vel.z/l*.8+rand(-1.2,1.2));
  ps.to.noGrabT=.35; q.noGrabT=.25;
  return true;
}
// 助跑起跳：算好時間，讓「接到球那一格」剛好是球飛到的時候
function oopJump(p) {
  const q = p.oop, o = q.o, left = q.T - q.t; if (!o || !o.n) { if (left > 0.46) return; const an = p.A.an; act(p, 'dunkcatch', 'jp4', { from: 5, key: 'apex', tgt: { x: q.spot.x, z: q.spot.z, yaw: Math.atan2(-q.dir.x, -q.dir.z) }, gain: 1.8, rate: 1.05, hs: clamp(an.hopFor('jp4', 'apex', RIM_H + 0.3 - p.reach, 1.05), 0.9, 2.6), on: k => { if (k === 'land') p.landT = 0.25; } }); p.act.maxWarp = 1.8; p.act.leap = 0.6; p.reachBall = 2; return; }
  const c = db.by[o.n], j = c.j, hs = oopHs(p, o.n, j.rt), f = c.i.off - (left - p.A.an.airSec(c.i, c.i.top, hs, j.rt)) * 30 * j.rt; const f0 = q.f0 ?? j.fr[0]; if (f < f0) return; const from = Math.min(f, j.fr[1]);
  { const D = db.rootDelta(Math.round(c.s + from), Math.round(c.s + c.i.top), o.mir, {}), y = o.yaw - (D.yaw || 0), cs = Math.cos(y), sn = Math.sin(y), k = p.A.k; if (hyp(o.T.x - p.pos.x - (cs * D.x + sn * D.z) * k, o.T.z - p.pos.z - (-sn * D.x + cs * D.z) * k) > 0.95) { q.late = true; return; } }   // 沒趕到起跳點：跳了也接不到，就不跳
  act(p, 'dunkcatch', o.n, { mir: o.mir, from, rate: j.rt, key: 'top', gain: 1.6, tgt: { x: o.T.x, z: o.T.z, yaw: o.yaw }, hs, on: (k, a) => { if (k === 'top') { a.key = a.ev.rel; a.tgt = { x: o.R.x, z: o.R.z, yaw: o.yaw }; a.steer = 12; } if (k === 'land') p.landT = 0.25; }, end: () => { p.dunk = null; p.A.an.pin = null; p.A.fix = null; p.A.rim = null; } }); p.act.maxWarp = 1.8; p.act.leap = 0.35; p.A.snapT = Math.max(p.A.snapT || 0, left + 0.2);
}
// 助跑中對時：球還要多久到、照現在的動作還要多久到「接球那一格」，差太多就把助跑加快或放慢一點（騰空之後照原本的節奏，高度才對）
function oopSync(p) { const q = p.oop, a = p.act, an = p.A.an; if (!q || !a || !q.o || !q.o.n || a.ev.top == null || a.ev.off == null) return; const f = an.f, base = a.spd0 || (a.spd0 = a.spd); if (f >= a.ev.off) { a.spd = base; return; }
  const need = (a.ev.off - f) / 30 / base + an.airSec(a.c.i, a.c.i.top, a.hs, base), left = q.T - q.t - an.airSec(a.c.i, a.c.i.top, a.hs, base); a.spd = base * clamp((need - an.airSec(a.c.i, a.c.i.top, a.hs, base)) / Math.max(0.03, left), 0.85, 1.4); }
// 空中接力：如果現在接到，球會在哪裡（片段裡球相對手掌的位置，套到現在真正的手掌上）。球飛到最後 0.3 秒往這裡微調，接到那一刻球就在手上，不是隔空吸過去
const _os = [new Float32Array(3), new Float32Array(3)];
function oopSpot(t, out) { const A = t.A, an = A.an, a = an.act; if (!a || a.ev.top == null || a.c.b == null) return null; let o = null, fr = 0; for (let f = Math.max(an.f, a.ev.top); f <= a.ev.top + 4 && !o; f++) { const q = db.ball(f, a.mir, {}); if (q.wl + q.wr > 0.3) { o = q; fr = f; } } if (!o) return null;
  const y = an.root.yaw, cs = Math.cos(y), sn = Math.sin(y), k = A.k; let X = 0, Y = 0, Z = 0, W = 0; for (let h = 0; h < 2; h++) { const w = h ? o.wr : o.wl; if (w < 0.02) continue; db.palmLerp(fr, a.mir, h, _os[0]); A.palm(h, _os[1]); const dx = (o.x - _os[0][0]) * k, dy = (o.y - _os[0][1]) * k, dz = (o.z - _os[0][2]) * k; X += w * (_os[1][0] + cs * dx + sn * dz); Y += w * (_os[1][1] + dy); Z += w * (_os[1][2] - sn * dx + cs * dz); W += w; } out.set(X / W, Y / W, Z / W); return out; }
// 指尖先接觸，手臂帶球減速。球還沒進到掌心，防守者仍能碰掉這次空拋。
function startLobGrip(t) {
  const { two, hand, dir } = t.oop.o, rim = RIMV(S.attack[t.team]);
  const { x, y, z } = ball.pos;
  t.released = false;
  t.A.take(x, y, z, 'act');
  t.A.reach[0] = t.A.reach[1] = null;
  // 不沿用上一球的避身位移或抓框進度。
  t.A.fixU = 0;
  t.A.bo.fill(0);
  // Keep the displayed reach. The authored catch pose at the jump
  // apex can already be on the other side of the oncoming ball.
  const palms=new Float32Array(6);
  t.A.palm(0,palms);t.A.palm(1,palms,3);
  t.dunk = { guiding: true, padContact: true, lobAge: 0, palms, spread: t.oop.spread, style: two ? 'two' : 'one',
    hand, two, t: 0, slam: false, dir: dir.clone(), rim };
  dunkFix(t, rim);
}
function cancelLobGrip(t) {
  if (!t.dunk?.guiding) return;
  t.A.drop();
  t.A.fix = t.A.rim = t.dunk = null;
}
// 有人貼著搶的高球不一定接得牢：看接到那一刻身邊的人有多近、有沒有跳起來，還有接的人是不是站在原地才起跳
function lobMiss(t) {
  const ps = ball.pass; if (!ps || !ps.lob || ps.rolled || S.phase !== 'live' || document.body.classList.contains('lobPractice')) return false; ps.rolled = true; let c = 0;
  for (const q of opp(t)) { if (downed(q) || !q.onCourt) continue; const d = hyp(q.pos.x - t.pos.x, q.pos.z - t.pos.z); c = Math.max(c, smooth(1.3, 0.6, d) * (airborne(q) ? 1 : 0.4)); }
  ps.con = c; if (Math.random() >= clamp(0.04 + 0.5 * c + (ps.slow ? 0.1 : 0) - ((ps.from.pass || 1) - 1) * 0.2, 0.02, 0.74)) return false;
  cancelLobGrip(t); t.oop = null; ball.state = 'loose'; ball.vel.set(ball.vel.x * 0.25 + rand(-1.3, 1.3), rand(0.4, 1.4), ball.vel.z * 0.25 + rand(-1.3, 1.3)); t.noGrabT = 0.5; sfx.poke(ball.pos, camera); sfx.oh(); pbpLobMiss(t, c > 0.45); return true;
}
function oopCatch(t) {
  if (lobMiss(t)) return;
  const o = t.oop;
  t.oop = null;
  const guiding = t.dunk?.guiding;
  giveBall(t, 'pass');
  t.oopGo = true;
  if (!t.act) return;
  if (!o.o?.n) { dunkFromAir(t, o); return; }
  t.action = 'dunk'; t.actT = 0; t.shotKind = 'dunk'; t.released = false; t.sh = null; t.reachBall = null;
  if (guiding) t.dunk.guiding = false;
  else {
    const { two, hand, dir } = o.o, rim = RIMV(S.attack[t.team]);
    t.dunk = { style: two ? 'two' : 'one', hand, two, t: 0, slam: false, dir: dir.clone(), rim };
    dunkFix(t, rim);
  }
  notifyShot(t); cineQueue(t);
}

function dunkFromAir(p, o) {
  const A = p.A, an = A.an, rim = RIMV(S.attack[p.team]), e = an.act.ev, P0 = [ball.pos.x, ball.pos.y, ball.pos.z], d0 = o.dir.clone(); let t = 0; p.action = 'dunk'; p.actT = 0; p.shotKind = 'dunk'; p.released = false; p.sh = null; p.reachBall = null; p.dunk = { style: 'two', hand: 1, two: true, t: 0, dir: d0, rim }; A.bl.m = 'path'; A.bl.src = '';
  A.path = (dt, q) => { t += dt; const u = smooth(0, 0.15, t), dn = smooth(0.15, 0.25, t); q[0] = lerp(P0[0], rim.x + d0.x * 0.05, u); q[1] = lerp(P0[1], RIM_H + 0.27, u) - dn * 0.42; q[2] = lerp(P0[2], d0.z * 0.05, u); if (t > 0.21 && !p.released && ball.holder === p) p.pathRel = true; return { l: 1, r: 1, up: 1, dir: [d0.x * 0.75, 0.62, d0.z * 0.75] }; };
}
