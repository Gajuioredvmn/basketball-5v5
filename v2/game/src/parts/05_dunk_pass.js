
// ================= 灌籃 =================
const DUNKS = { one: ['單手灌籃', 7.0], two: ['雙手暴扣', 7.4], windmill: ['風車灌籃', 8.6], '360': ['360 轉身灌籃', 9.0], reverse: ['背扣', 8.3] };
const TOMA = new Set([7, 42, 114, 125, 206, 421, 525].map(n => 'dD' + n));
const RIMV = s => V3(s * BASKET_X, RIM_H, 0);
const DCLIP = { one: ['gd1', 'gd2'], two: ['gd6'], windmill: ['gd3'], '360': ['gd4'], reverse: ['gd5'] };
function runDunk(p, read = null) {
  const requested = p.forceStyle;
  const s = S.attack[p.team], rim = RIMV(s), lat = p.pos.z * s, left = Math.abs(lat) < 0.8 ? p.A.hand === 0 : lat < 0; let style = p.forceStyle, K = p.appr && p.dkpick && (!style || p.dkpick.style === style) ? p.dkpick : null; p.forceStyle = null;
  if (!K) {
    let L; const own = !style && sig(p, 'dD');
    if (own) { // 招牌灌籃；籃下有人就在空中拉桿再灌；沒人追的快攻偶爾秀大風車、背扣、轉身灌
      const rg = rimGuard(p), cd = nearestOpp(p)[1], alone = !rg && cd > 2.6, base = Math.abs(p.pos.x - rim.x) < 1.6 && Math.abs(p.pos.z) > 1.6; L = [[own, rg ? 0.4 : 0], [sig(p, 'dE'), rg ? -0.4 : alone ? 0.1 : 0.55]]; if (sig(p, 'dP')) L.push([sig(p, 'dP'), distB(p) < 2.7 || speedOf(p) < 3 ? -0.8 : 0.7]); if (alone && p.slash) L.push(['gd3', 0.25], ['gd4', 0.45]); if (base || (alone && Math.random() < 0.3)) L.push(['gd5', base ? -0.3 : 0.3]);
    } else L = (DCLIP[style || (style = Math.random() < 0.6 ? 'one' : 'two')]).map(n => [n, 0]);
    // 快攻直線起飛用戰斧，較短的助跑或斜切用雙手護球。保留招牌動作和灌籃大賽指定動作。
    if (!requested && !p.forceDK && !rimGuard(p) && nearestOpp(p)[1] > 1.7) {
      const B = toRim(p), straight = Math.abs(p.vel.x*B.z - p.vel.z*B.x) < 1.5;
      const power = read === 'two' || distB(p) < 2.25 ||
        (read !== 'tom' && (distB(p) < 3.45 || (isUser(p) && Math.abs(stickSide(p, B)) > .5)));
      if (power) {
        const two = [sig(p, 'dP'), own].find(n => n && glOf(n).two);
        L = [[two || 'gd6', 0]];
      } else if (read === 'tom' || straight && speedOf(p) > 4.25 && (isUser(p) || Math.random() < .55)) {
        // TOMA：招牌就是單手戰斧的人。沒有指定戰斧時，招牌是單手灌的人用自己的（搖籃、單手點扣…），不要大家都灌同一種。
        L = [[TOMA.has(own) || own && read !== 'tom' && !glOf(own).two ? own : 'dD7', 0]];
      }
    }
    if (p.forceDK) L = [[sig(p, p.forceDK) || p.forceDK, 0]];
    for (const [n, w] of L) { const U = glParam(n), j = db.by[n].j, mir = j ? (!!p.lefty) !== (Math.abs(lat) > 2.2 && (lat < 0) !== !!p.lefty && !U.two) : U.two ? lat < 0 : left !== !!U.left, P = dunkPlan(p, n, mir, rim, U), c = P.cost + w + rand(0, 0.6) + (distB(p) < 2.6 ? 0 : Math.max(0, clamp(speedOf(p) * 0.4, 0.6, 2.2) - P.F) * 2.2); if (!K || c < K.c) K = { n, U, mir, P, c, style: style || (j ? j.lb : { gd6: 'two', gd3: 'windmill', gd4: '360', gd5: 'reverse' }[n]) || 'one' }; }
  } else K.P = dunkPlan(p, K.n, K.mir, rim, K.U);
  const { n, U, mir, P } = K; p.dkpick = K; if (approach(p, P, () => runDunk(p, read))) return; p.dkpick = null; if (p.drib) pickUp(p); dunkGo(p, n, { mir, from: P.f, tgt: { x: P.T.x, z: P.T.z, yaw: P.yaw }, tk: P.tk, scale: clamp(P.sc, 0.72, 1.3), rate: U.rate }, K.style, P);
}
// 收球時手還彎著的片段，讓手臂伸展補足距離。用站立摸高限制最高點，助跑另加少量高度。
function dunkHs(p, n, rate = 1, max = 2.7) {
  const peak = p.A.an.airPeak(n, rate);
  const cap = Math.min(p.runLift || 1.03, RIM_H + (glOf(n).two ? .21 : .19) - p.reach) / peak;
  return clamp(Math.min(dunkHop(p, n, rate, true), cap), .85, max);
}
const soar = p => smooth(4.0, 5.6, speedOf(p)) * smooth(2.9, 3.7, distB(p)) * clamp((p.jmp - 0.93) / 0.14, 0.3, 1),   // 衝得快、起跳得早：跳更高、飛更遠
  dunkPlan = (p, n, mir, rim, U) => { const b = soar(p), hs = Math.min(2.7,p.runLift / p.A.an.airPeak(n,U.rate), dunkHs(p, n, U.rate) + 0.05 * b);
    // Plan the shoulder line behind the rim. An unresolved long gather
    // otherwise sends short guards past the backboard before takeoff.
    const target = n==='gd6' ? {...U, along:-.435, right:0, yaw:0} : U;
    const P = pathPlan(p, n, mir, rim, target, flyPlan(p, n, hs, U.rate, true, b)); P.hs = hs; return P; };
function standDunk(p) { const own = sig(p, 'dS'), n = own || 'gd7', mir = !!(own && p.lefty), sg = mir ? -1 : 1, s = S.attack[p.team], yaw = dirTo(p, s * BASKET_X, 0), U = glParam(n), ux = Math.sin(yaw), uz = Math.cos(yaw), T = V3(s * BASKET_X + ux * U.along * p.scale - uz * sg * U.right * p.scale, 0, uz * U.along * p.scale + ux * sg * U.right * p.scale); p.forceStyle = null; if (p.drib) pickUp(p); dunkGo(p, n, { mir, from: own ? U.from[0] + 1 : 6, tgt: { x: T.x, z: T.z, yaw: yaw + U.yaw * D2R * sg }, rate: U.rate }, own ? db.by[n].j.lb : 'two', { T, ux, uz, hs: dunkHs(p, n, U.rate, 5.2) }); }   // 原地起跳的片段滯空很短，要跳到手真的搆得到籃框上方（倍率上限放寬；空中的動作會照比例放慢，重力還是真的）——以前封頂在 2.7，只跳 40 公分，球自己飛到籃框上、手在下面追
// 要跳多高：讓扣下去那一格球真的在籃框上方（照這一段動作手的位置算，手往前伸、身體往前折就要跳更高）
function dunkHop(p, name, spd, dunk = false) { const y = RIM_H + 0.18, c = db.by[name], an = p.A.an, o = db.ball(Math.round(c.s + c.i.rel), false, {}); if (!(o.y > 0.5)) return an.hopFor(name, 'rel', y - p.reach, spd, dunk); const a = an.hopLift(name, 'rel', 1, spd, dunk), b = Math.max(0.05, an.hopLift(name, 'rel', 2, spd, dunk) - a); return 1 + (y - o.y * p.A.k - a) / b; }
function dunkGo(p, clip, o, style, P) {
  const A0 = p.A.an, s = S.attack[p.team], rim = RIMV(s), hs = P && P.hs || dunkHs(p, clip, o.rate), U = glOf(clip); p.shotKind = 'dunk'; p.released = false; p.sh = null;
  const hand = !!U.left !== !!o.mir ? 0 : 1, two = !!U.two, A = act(p, 'dunk', clip, { ...o, dunk: true, key: 'rel', gain: 1.6, hs, on: k => { if (k === 'land') p.landT = 0.25; }, end: () => { p.dunk = null; p.A.an.pin = null; p.A.fix = null; p.A.rim = null; } }); A.maxWarp = 2.6; A.leap = 1.2; if (P.tk) { A.fast = { to: A.ev.off, r: P.fast }; A.steer = 4; }
  p.dunk = { style, hand, two, t: 0, slam: false, dir: V3(-P.ux, 0, -P.uz), rim };
  // 球跟著真人的手，快到籃框時修正到籃框正上方，再往下扣進去
  dunkFix(p, rim);
  notifyShot(p); cineQueue(p);
}
function dunkFix(p, rim) {
  // 自己收球和接到空接球後，都從同一組手腕、手指和籃框約束開始。
  const { two, hand } = p.dunk;
  p.dunk.grip = !!p.A.body.c.build?.parts;
  p.A.rim = { two, hand, x: rim.x, y: RIM_H, z: 0, R: RIM_R + 0.009, w: 1 };
  const e = p.A.an.act.ev;   // 揮臂越來越快，到籃框上方不停留，直接砸進去；往上帶的時候球在籃框外側，不會從網子裡面穿過去
  const W = p.dunk && p.dunk.two ? 7.1 : 6.8; p.A.fix = (q, dt) => { if (p.released) return; const f = p.A.an.f, u = p.A.fixU = clamp((f - (e.rel - W)) / W, 0, 1), go = u * u * (1.6 - 0.6 * u), up = smooth(0, 0.62, u), d0 = p.dunk ? p.dunk.dir : V3(), R = p.dunk?.two ? .455 : .405;
    const out = () => { const x = q[0] - rim.x, z = q[2] - rim.z; if (q[1] > RIM_H + 0.145 || q[1] < RIM_H - 0.72 || hyp(x, z) >= R) return; const a = x * d0.x + z * d0.z, b = clamp(-x * d0.z + z * d0.x, -R * 0.9, R * 0.9), w = smooth(RIM_H - 0.72, RIM_H - 0.5, q[1]) * (1 - smooth(RIM_H + 0.10, RIM_H + 0.145, q[1])), A = lerp(a, Math.max(a, Math.sqrt(R * R - b * b)), w); q[0] = rim.x + d0.x * A - d0.z * b; q[2] = rim.z + d0.z * A + d0.x * b; };
    // 球越過籃圈後，手腕向下壓，球離手繼續向下，手順勢去抓框。
    const uu = (f - (e.rel - W)) / W, dk = p.dunk; if (dk && dt > 0) { const P = p.A.body.P, o = dk.pp; if (o) dk.pv = [(P[0] - o[0]) / dt, (P[1] - o[1]) / dt, (P[2] - o[2]) / dt]; dk.pp = [P[0], P[1], P[2]]; } if (dk && !dk.guiding && uu > 0.5 && dk.mk == null) { if (p.forceMake != null) dk.mk = p.forceMake; else { const cd = contest(p)[1]; let pr = shotProb(p, hyp(p.pos.x - rim.x, p.pos.z), cd, false, 'dunk'); if (p.team === 1) pr += (D().ai - 1) * 0.4 * (1 - openness(cd)); dk.mk = Math.random() < clamp(pr, 0.02, 0.99); } }   // 進不進在往下砸之前就決定（只記在這一次灌籃上，動作被打斷也不會留到下一次出手）
    const two = dk && dk.two, top = two ? .214 : .30;
    const release = two ? .98 : .94, low = dk && dk.mk === false ? .155 : two ? .14 : .165;
    const sl = clamp((uu - .5) / (release - .5), 0, 1);
    const h = uu <= .5 ? .17 + (top - .17)*Math.sin(Math.PI*u) : top - (top - low)*Math.pow(sl, 3.2);
    // Carry past the near edge before the wrist rolls over. A forward
    // elbow on the one-handed swing needs space for the forearm here.
    const diagonal=two ? smooth(.28,.65,Math.abs(dk.gripTurn||0)) : 0;
    const clearance=.031*diagonal*smooth(.54,.72,u)*(1-smooth(.85,.98,u));
    const off = clearance + .03 + .035 * smooth(.5, 1.1, uu)
      + (two ? .065*smooth(.35,.61,u)*(1-smooth(.76,.97,u)) : .060*smooth(.54,.74,u)*(1-.36*smooth(.87,.98,u)));
    // Start the gather before the jump apex on clips with a low pocket.
    // Give the elbows room to come forward before extending the wrists.
    if (two && uu<.55) {
      const P=p.A.body.P;
      const shoulder=(P[22]+P[34])*.5;
      const lead=smooth(-.80,.12,uu)*(1-smooth(.14,.55,uu));
      q[1]+=lead*Math.max(0,shoulder+.39*p.A.k-q[1]);
    }
    if (u < .64) out();
    const pull = smooth(.41, .89, u), aim = lerp(go, 1, pull);
    // Keep the centre of the ball and the two grip points on the same
    // approach radius when the shoulders turn across the lane.
    const turn=two ? (dk.gripTurn||0) : 0, co=Math.cos(turn), si=Math.sin(turn);
    const sideX=co*d0.x-si*d0.z,sideZ=si*d0.x+co*d0.z;
    q[0] = lerp(q[0], rim.x + sideX * off, aim); q[2] = lerp(q[2], sideZ * off, aim); q[1] = lerp(q[1], RIM_H + 0.17, up) + h - 0.17; if (sl >= 1 && ball.holder === p) p.pathRel = true; if (u < .64 && u > 0) out(); }; }
// ================= 傳球 =================
function passTarget(p, dir) { let best = null, bs = 1e9; for (const t of teams[p.team]) { if (t === p) continue; const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = hyp(dx, dz); let s = d * 0.05; if (dir) { const a = Math.acos(clamp((dx * dir.x + dz * dir.z) / (d || 1), -1, 1)); s += a * 2.2; } if (s < bs) { bs = s; best = t; } } return best; }
import {PassStroke,passHand,catchPoint} from './pass-motion.js';
import {readLane,passStyle,bounceFlight} from './passing.js';

// A deliberate lob call can start a cut. The AI still evaluates screens,
// defender proximity and its willingness to take the risk in lobOK().
function lobTarget(p,dir){
  if(!p || !p.A || p.action || S.phase!=='live' || ball.holder!==p)return null;
  const dist=distB(p);
  if(dist<2.4 || dist>12.6)return null;
  let best=null,score=-Infinity;
  for(const q of teams[p.team]){
    if(q===p || !q.canDunk || q.sta<.22 || !canAct(q) || downed(q))continue;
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
function behindDelivery(p,side,release){
  const a=p.A,mirror=side<0,hand=mirror?0:1,live=S.phase==='live';
  const motion=act(p,'pass','pick2back_7',{from:52,mir:mirror,rate:1.08,keepBall:true,
    on:key=>{if(key==='deliver')release()}});
  if(live)motion.rearHand=hand;
  motion.ev.deliver=motion.c.s+64;
  motion.to=motion.c.s+72;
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
    out[0]=lerp(from[0]+(live?P[0]-hip[0]:0),P[0]+cs*x+sn*z,blend);
    out[1]=lerp(from[1],P[1]+(.13-.18*Math.sin(th))*k,blend);
    out[2]=lerp(from[2]+(live?P[2]-hip[2]:0),P[2]-sn*x+cs*z,blend);
    const dir=support.dir;
    dir[0]=-side*cs;dir[2]=side*sn;
    if(live){
      // The palm trails the ball around the hip. Keep its arc within
      // the current shoulder's reach while the upper body recoils.
      const w=smooth(.28,.68,u),s=hand?33:21;
      dir[1]=.34-.20*w;
      dir[0]+=sn*.35*w;dir[2]+=cs*.35*w;
      const dx=out[0]+dir[0]*BALL_R-P[s],dz=out[2]+dir[2]*BALL_R-P[s+2];
      const reach=a.aA+a.aB+.046*k;
      const floor=P[s+1]-dir[1]*BALL_R-Math.sqrt(Math.max(.045,reach*reach-dx*dx-dz*dz));
      out[1]+=w*Math.max(0,floor-out[1]);
    }
    return support;
  };
}
// Clip, entry frame, release offset in degrees, playback rate.
// The three fake and dead-ball clips have their own original release timings.
const shortDeliveries=[['ps1',.5,-4,.95],['ps2',7.5,10,1.05],['ps3',7.5,-13,1.05]];
const delivery={
  passC:shortDeliveries[1],passB:['ps3',6,-13,1.04],passH:shortDeliveries[0],
  passO:['gps1',14,18,1.38],high:['gps1',11,18,1.35],outlet:['gps3',13,22,1.25],
  hook:['gps3',10,24,1.14],shovel:['gps3',16,17,1.25],pocket:['gps3',15,19,1.34],
  skip:['gps1',12,18,1.35],touch:['ps2',10,10,1.24],
  wrap:['gps3',14,22,1.32],lead:['gps3',15,22,1.42],lookaway:['gps3',14,22,1.36],oop:['ps1',.5,-4,1.04]
};
function doPass(p,to,speed=12.5,called=false){
  if(isUser(p) && to && S.phase==='live'){scNote(p,'act','p',.95);scNote(p,'to',to.num,.94)}
  if(!to || ball.holder!==p || p.action || !p.A)return;
  to.gotFrom=p;
  S.passN=(S.passN||0)+1;
  // 已經過半場：電腦不把球傳給還在後場、或正往後場退的隊友（回場違例）。搶到進攻籃板就往後長傳時最常發生
  // 自己快跨過中線時也一樣：起手到放手之間人已經過線，球就變成往後場傳
  if(S.phase==='live' && !called && !isUser(p) && (to.pos.x+to.vel.x*.45)*S.attack[p.team]<.5 &&
     (S.fc || (p.pos.x+p.vel.x*.55)*S.attack[p.team]>-.4))return;
  if(p.A.bl.fly){const q=isUser(p)&&!globalThis.OLDKEYS;if(q)p.A.bl.rush=2.1;p.queue={fn:()=>doPass(p,to,speed,called),t:q?.14:.4};return}   // 玩家按了傳球：球加快彈回來，不空等
  const lane=readLane(p,to,opp(p)),side=Math.sign(lane.turn)||1;
  const want=called || p.wantLob && lobOK(p,to);
  const live=S.phase==='live';
  let kind=want?'oop':passStyle(lane,p.post,handOff(p,to),live?p:null);if(live && !want && !p.post && !globalThis.OLDCUT)kind=saferPass(p,to,kind);
  if(globalThis.CAL && live)calPass(p,to);
  p.passTo=to;p.passSpd=speed;p.passKind=kind;p.wantLob=false;
  p.laneCut=live && !want && !globalThis.OLDCUT ? spotPass(p,to,kind) : null;   // 傳球的起手動作：站在路線旁的人看得出來，先往球路移
  if(want && live)p.lobPl=lobPlan(to);
  p.lobCv=want && live ? lobPick(to,p.lobPl.o.T,Math.max(.82,Math.min(LOBMAX,p.lobPl.need))+.25) : null;   // 傳高球的起手動作看得出來：守方在球離手之前就開始往接球點跑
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
  if(kind==='behind')return behindDelivery(p,side,deliver);
  const directed=live && kind!=='passH';
  const hand=directed ? passHand(lane,p,kind) : -1;
  // Start a wing push with the one-arm delivery, otherwise the original
  // two-hand clip continues pushing the guide hand after it lets go.
  const singlePush=hand>=0 && (kind==='passC' || kind==='passB');
  const [clip,from,az,prt]=delivery[singlePush ? (kind==='passB'?'pocket':'lead') : kind];
  const mir=hand>=0 ? hand===0 : clip==='gps3' ? side>0 : !!p.lefty;
  const trim=az*D2R*(mir?-1:1);
  let stroke;
  const yaw=()=>stroke ? stroke.aim() : dirTo(p,to.pos.x+to.vel.x*.3,to.pos.z+to.vel.z*.3)-trim;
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
  if(speedOf(p)<1.5 && turn<2){
    motion=act(p,'pass',clip,{from,mir,key:'rel',tgt:{yaw:yaw()},gain:2.2,rate:Math.min(1.15,prt),on});
    motion.az=yaw;motion.to=motion.ev.rel+9;
  }else{
    p.action='pass';p.actT=0;p.passYaw=yaw;
    motion=p.A.an.overlay(clip,{from,mir,rate:prt,inT:.17,outT:.24,to:evFrame(clip,'rel')+8,on,
      end:()=>{if(p.action==='pass')p.action=null;if(p.passYaw===yaw)p.passYaw=null}});
    motion.yaw=yaw();p.A.bl.m='ov';
  }
  if(directed){
    stroke=motion.stroke=new PassStroke(p,to,kind,hand,motion,from,trim);
    const a=p.A,b=a.bl;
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
function throwPass(p) {
  const to = p.passTo, speed = p.passSpd, kind = p.passKind; p.passTo = null; p.wantLob = false;
  if(kind==='oop' && S.phase==='live' && to.canDunk && canAct(to) && distB(to)<6.4)
    return lobPass(p,to);
  if(kind==='passH'){
    const b=p.A.bl,from=V3(b.x,b.y,b.z),c=chest(to);
    const tgt=V3(c.x+to.vel.x*.16,1.08*to.scale,c.z+to.vel.z*.16);
    const T=clamp(from.distanceTo(tgt)/4.2,.12,.3),v=tgt.clone().sub(from).divideScalar(T);
    v.y+=.5*G*T;
    releaseBall(p,'pass');ball.pos.copy(from);ball.vel.copy(v);
    ball.pass={from:p,to,t:0,T,tried:new Set(),kind,tgt,hand:true,prep:p.actT};
    sfx.pass(from,v,camera);
    p.noGrabT=.35;return;
  }
  // 趴在地上傳：球從手上（地板高度）出去，不會突然跳到胸口的高度
  const b=p.A.bl,from=V3(b.x,b.y,b.z);
  const bounce=kind==='passB'||kind==='pocket',tgt=V3();
  const T=catchPoint(tgt,p,to,kind,from),catchY=tgt.y;
  const v=tgt.clone().sub(from).divideScalar(T);v.y+=.5*G*T;
  if(bounce){
    const flight=bounceFlight(from.y,catchY,BALL_R,G,T);
    v.set((tgt.x-from.x)*flight.horizontal,flight.vy,(tgt.z-from.z)*flight.horizontal);
  }
  releaseBall(p,'pass');ball.pos.copy(from);ball.vel.copy(v);
  ball.pass={from:p,to,t:0,T,tried:new Set(),kind,bounce,tgt:tgt.clone(),prep:p.actT};if(!globalThis.OLDCUT)planCut(ball.pass);
  sfx.pass(from,v,camera);
  if (S.phase === 'live' && S.fc && isUser(p)) p.gg = S.gameT;   // 玩家傳完球，操作權會跳到接球的人身上；留下來的這個人接著要做什麼，看 10i_mates.js
  if (S.phase === 'live' && S.fc && !isUser(p)) { if (p.role <= 2 && distB(p) > 5 && Math.random() < 0.3 &&
      !S.screen[p.team] && !S.off?.[p.team] && !teams[p.team].some(q=>q!==p && (q.cutting>0 || q.oop))) { p.cutting = 1.5; p.cutSide = clamp(-p.pos.z * 0.2, -1, 1); } else { p.relocT = 3; p.reloc = [rand(-1.5, 1.0), (to.pos.z > p.pos.z ? -1 : 1) * rand(1.0, 2.2)]; } } p.noGrabT = 0.35;
}
const oopHs = (p, n, rt) => clamp(Math.max(p.A.an.hopFor(n, 'top', RIM_H + 0.18 - p.reach, rt), dunkHop(p, n, rt)), 0.85, 2.3);
// 高球要傳到哪：依接球人自己的空中接力動作，算出「接到球那一格」手在哪裡
function oopPlan(to) {
  const s = S.attack[to.team], rim = RIMV(s), dir = V3(to.pos.x + to.vel.x * 0.35 - rim.x, 0, to.pos.z + to.vel.z * 0.35); if (dir.x * s > -0.25) dir.x = -s * 0.25; dir.normalize();
  // Twelve players have a dedicated catch. Retarget the same two-phase
  // takeoff and catch for the others, retaining their reach, lift and stride.
  // The generic rebound clip has no ball curves to synchronize against.
  const n = sig(to, 'dO') || (db.by.dO7 ? 'dO7' : null), ux = -dir.x, uz = -dir.z, k = to.scale;
  if (!n) return { dir, T: V3(rim.x + dir.x * 0.62, 0, dir.z * 0.62), at: V3(rim.x + dir.x * 0.5, RIM_H + 0.32, dir.z * 0.5) };
  const c = db.by[n], U = glParam(n), mir = !!to.lefty && !U.two, sg = mir ? -1 : 1, t0 = Math.round(c.s + c.i.top), t1 = Math.round(c.s + c.i.rel), D = db.rootDelta(t0, t1, false, {}), a = db.palmAt(t0, false, 0, new Float32Array(3)), b = db.palmAt(t0, false, 1, new Float32Array(3)), al = (a[2] + b[2]) / 2 * k, hs = oopHs(to, n, c.j.rt), an = to.A.an, tr = clamp((an.airSec(c.i, c.i.rel, hs, c.j.rt) - an.airSec(c.i, c.i.top, hs, c.j.rt)) * 2.3, hyp(D.x, D.z) * k, 0.8);   // 接到球之後還會往籃框飄多遠：接球點往外移，扣的那一刻人剛好在籃框前面
  const T = V3(rim.x + ux * U.along * k - uz * sg * U.right * k, 0, uz * U.along * k + ux * sg * U.right * k), R = T.clone(); T.x -= ux * tr; T.z -= uz * tr; return { dir, n, U, mir, two: !!U.two, hand: !!U.left !== mir ? 0 : 1, T, R, yaw: Math.atan2(ux, uz) + U.yaw * D2R * sg, at: V3(T.x + ux * al, RIM_H + 0.09, T.z + uz * al) };
}
// 接高球的人要先用跑的到起跳點，再照動作本身的步伐起跳：算出起跳點在哪、從動作的第幾格開始、總共要多久。
// 不能靠把人硬拉過去（以前站在四公尺外也會滑到籃下、在空中飛五公尺）。來不及的就不能傳高球（LOBMAX）
const LOBMAX = 1.46;
function lobPlan(to) {
  if (to.lpT === S.gameT && to.lpP) return to.lpP; const o = oopPlan(to), T0 = { o, x: o.T.x, z: o.T.z, f: 0, need: eta(to, o.T.x, o.T.z, 0.5) + 0.5 }; to.lpT = S.gameT; if (!o.n) return to.lpP = T0;
  const c = db.by[o.n], j = c.j, k = to.A.k, air = to.A.an.airSec(c.i, c.i.top, oopHs(to, o.n, j.rt), j.rt); let best = null;
  for (let u = 0; u <= 2; u++) {
    const f = Math.round(lerp(j.fr[0], j.fr[1], u / 2)), D = db.rootDelta(Math.round(c.s + f), Math.round(c.s + c.i.top), o.mir, {}), y = o.yaw - (D.yaw || 0), cs = Math.cos(y), sn = Math.sin(y), x = o.T.x - (cs * D.x + sn * D.z) * k, z = o.T.z - (-sn * D.x + cs * D.z) * k, need = eta(to, x, z, 0.4) + (c.i.off - f) / 30 / j.rt + air + 0.03;
    if (!best || need < best.need) best = { o, x, z, f, need };
  }
  return to.lpP = best;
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
function lobDefend(ps, left) {
  const C = ps.cov; if (!C) return false; const q = C.q, dx = ps.tgt.x - q.pos.x, dz = ps.tgt.z - q.pos.z, d = hyp(dx, dz);
  if (!C.j) {
    const v = q.num % 3, clip = ['gb4', 'gb5', 'gb3'][v], from = [6, 4, 5][v], lead = (db.by[clip].i.apex - from) / 30 / 1.14; if (left > lead + 0.02) return false; C.j = 1;
    if (d > 1.15 || !canAct(q) || airborne(q)) { ps.cov = null; return false; } const yaw = Math.atan2(dx, dz), go = clamp(d - 0.42, 0, 0.35), side = (ball.pos.x - q.pos.x) * Math.cos(yaw) - (ball.pos.z - q.pos.z) * Math.sin(yaw), left_ = side > 0;
    act(q, 'block', clip, { from, mir: left_, key: 'apex', gain: 1.5, hs: q.A.an.hopFor(clip, 'apex', clamp(ps.tgt.y - q.reach + 0.03, 0.3, (0.56 + 0.12 * q.blk) * q.jmp), 1.14), rate: 1.14, tgt: { x: q.pos.x + dx / (d || 1) * go, z: q.pos.z + dz / (d || 1) * go, yaw }, on: k => { if (k === 'land') { q.landT = 0.2; q.lobTip = false; } }, end: () => { q.lobTip = false; } });
    q.act.maxWarp = 1.3; q.act.leap = 0.35; q.act.to = Math.min(q.act.to, q.act.ev.land + 9); q.reachBall = left_ ? 0 : 1; q.lobTip = true; return false;
  }
  if (q.action !== 'block' || !airborne(q) || palmGap(q) > 0.05) return false;
  const st = S.stats, h = ps.from; st[q.team].stl++; q.st.stl++; st[h.team].tov++; h.st.tov++; pbpSteal(q, true); sfx.oh(); sfx.poke(ball.pos, camera);
  cancelLobGrip(ps.to); ball.state = 'loose'; ball.lastTeam = q.team; const l = hyp(ball.vel.x, ball.vel.z) || 1; ball.vel.set(-dx / (d || 1) * -1.2 + ball.vel.x / l * 0.8 + rand(-1.2, 1.2), 0.6, -dz / (d || 1) * -1.2 + ball.vel.z / l * 0.8 + rand(-1.2, 1.2)); ps.to.noGrabT = 0.35; q.noGrabT = 0.25; return true;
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
  t.dunk = { guiding: true, padContact: true, lobAge: 0, spread: t.oop.spread, style: two ? 'two' : 'one',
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
