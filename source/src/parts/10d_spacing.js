// 空切和擋拆共用同一條禁區通道。持球人已經切進去時，隊友要留在外圍接應。
function canCut(p) {
  const h = ball.holder, t = p.team, sc = S.screen[t], off = S.off && S.off[t];
  if (!h || h.team !== t || !S.fc || distB(h) < 4.6 || sc || off || S.trans || p.action || p.oop || bookOn(t)) return false;
  if(drivePressure(h)>.35)return false;
  if(!leaveOutlet(h,p))return false;
  return !teams[t].some(q => q !== p && q !== h && (q.cutting > 0 || q.oop || distB(q) < 2.6));
}

// When a downhill drive starts, finish an existing cut alongside the
// basket. Preserve the target once the passer commits or the lob starts.
function drivePressure(h) {
  if(!h || h.post || h.passTo || S.trans)return 0;
  const d=distB(h);
  if(d<.3 || d>8.35)return 0;
  const speed=((basketX(h.team)-h.pos.x)*h.vel.x-h.pos.z*h.vel.z)/d;
  return smooth(.7,2.2,speed);
}
function cutTarget(p) {
  const h=ball.holder;
  const release=h && h.team===p.team && !p.oop ? drivePressure(h) : 0;
  if(!release)return toWorld(p.team,1.1,p.cutSide);
  const side=Math.abs(p.pos.z)>.65 ? Math.sign(p.pos.z) :
    Math.sign(p.cutSide) || (p.idx%2?1:-1);
  return toWorld(p.team,1.1,lerp(p.cutSide,side*2.55,release));
}

// Choose the short corner on the runner's side of a diagonal drive.
// A player exiting the paint must not double back to a formation spot
// when the handler is coming straight down the middle.
function driveOutlet(p, h) {
  if (p===h || p.oop || p.screening || S.screen[p.team]?.screener===p ||
      h.passTo || p.action || drivePressure(h)<.32) return null;
  const dx=basketX(h.team)-h.pos.x, dz=-h.pos.z, d=distB(h);
  const x=p.pos.x-h.pos.x, z=p.pos.z-h.pos.z;
  const along=(x*dx+z*dz)/d, across=(z*dx-x*dz)/d;
  if (along<.1 || along>d+.25 || Math.abs(across)>2.15 || Math.abs(dx)<1.25) return null;
  const gap=across*Math.sign(dx);
  const side=Math.abs(gap)>.24 ? Math.sign(gap) :
    Math.sign(p.vel.z) || Math.sign(p.pos.z) || (p.idx%2?1:-1);
  // Keep the outside foot moving out of the key on the three-second count.
  const exit=p.keyT>1.3;
  if (exit && Math.abs(p.pos.z)>1.25 && side*p.pos.z<0) return null;
  return {x:p.pos.x, z:clamp(p.pos.z+side*Math.max(2.8,3.4-Math.abs(gap)), -HZ+.56,HZ-.56), run:true};
}

// 在戰術原位附近挑落點。把隊友正在去的位置也算進來，留出持球人到籃框的路和傳球角度。
// 持球的人多需要有人接應（0～1）：防守貼在身上、收球了不能再運、進攻時間快到
function ballNeed(h) {
  if (!h || h.post || h.action || h.team < 0) return 0; if (h.needG === S.gameT) return h.needV;
  const near = nearestOpp(h)[1], tight = 1 - smooth(1.0, 1.9, near), stuck = h.usedDrib && !h.drib && h.holdT > .15 ? 1 : 0; h.needG = S.gameT;
  return h.needV = clamp(Math.max(tight * .75 * smooth(.3, .9, h.holdT), stuck) + (S.shotClock < 6 ? .2 : 0), 0, 1);
}
function spreadSpot(p, base) {
  const h = ball.holder, t = p.team, sc = S.screen[t], off = S.off && S.off[t];
  if (S.phase !== 'live' || !S.fc || !h || h.team !== t || p === h || p.oop || p.cutting > 0 ||
      p.vcutT > 0 || p.keyT > 1.3 || sc && sc.screener === p || off && (off.big === p || off.run === p)) {
    p.space = null; return base;
  }
  const prev = p.space, now = S.gameT, drive = drivePressure(h);
  if (prev && prev.h === h && prev.driving === (drive>.35) && prev.until > now && prev.until - now < .4 &&
      hyp(prev.x - h.pos.x, prev.z - h.pos.z) > 2) return prev;
  const bx = basketX(t), rx = bx - h.pos.x, rz = -h.pos.z, len2 = rx*rx + rz*rz;
  const outside = isThreeSpot(base.x, base.z, t), mates = teams[t], dx = h.pos.x, dz = h.pos.z;
  const length = Math.max(.1, Math.sqrt(len2));
  const from = ((p.pos.z-dz)*rx - (p.pos.x-dx)*rz)/length;
  const ahead = ((p.pos.x-dx)*rx + (p.pos.z-dz)*rz)/length;
  let best = Infinity, X = base.x, Z = base.z;
  // 持球的人被貼住、或已經收球不能再運：隊友要主動跑到「球傳得到、身邊沒人」的地方接應，不是照隊形站著等。
  // 長人留在籃下搶籃板，除非他已經收球、真的沒有人可以傳
  const need = globalThis.NORELIEF ? 0 : ballNeed(h) * (p.role >= 3 && p.three < .95 && !(h.usedDrib && !h.drib) ? .25 : 1), D5 = opp(p), hr = need ? lerp(3.7, 3.1, need) : 3.7;
  // 玩家拿球時：外圍的人站在他傳得到的地方。防他的人就擋在面前，站在那個人身後等於不存在；往旁邊挪一步，傳球的路就通了
  const valve = valveOf(h) === p, own = guardOf(p);
  const vis = isUser(h) && !h.post ? (globalThis.VIS ?? 1) * (p.role >= 3 && p.three < .95 && !valve ? .35 : 1) * (1 - .5*drive) * (valve ? 1.8 : 1) : 0, hx = dx + clamp(h.vel.x*.35, -1.6, 1.6), hz = dz + clamp(h.vel.z*.35, -1.6, 1.6);
  // 玩家愛自己切：路讓得更寬，他習慣走的那一側不要站人（10h_scout.js 的 userStyle）
  const US = userStyle(h), dr = US.drive, sx = dx + rx*.5 + rz/length*US.side*1.7, sz = dz + rz*.5 - rx/length*US.side*1.7, sw = dr * Math.abs(US.side);
  const trySpot = (x, z) => {
    if (Math.abs(z) > HZ - .42 || Math.abs(x) > HX - .55 || x * S.attack[t] < .8) return;
    let cost = (base.slot ? .8 : .36) * hyp(x-base.x, z-base.z) + .09 * hyp(x-p.pos.x, z-p.pos.z);
    if (outside && !isThreeSpot(x, z, t)) cost += 1.8;
    if (prev && prev.h === h) cost += .18 * Math.min(3, hyp(x-prev.x, z-prev.z));
    const u = clamp(((x-dx)*rx + (z-dz)*rz) / Math.max(.01, len2), 0, 1);
    const lane = hyp(x-dx-u*rx, z-dz-u*rz);
    if (u > .05 && !h.post) cost += 1.7 * (1+.4*dr) * Math.max(0, 2.35+.8*dr-lane);
    if (sw > .1 && !h.post) cost += 1.6 * sw * Math.max(0, 2.3-hyp(x-sx, z-sz));
    // A free corner on the far side can still require crossing in front
    // of the ball. Price the crossing itself, including diagonal drives.
    if (drive && Math.abs(from)>.25) {
      const to = ((z-dz)*rx - (x-dx)*rz)/length;
      if (from*to<0) {
        const at = lerp(ahead, ((x-dx)*rx + (z-dz)*rz)/length, from/(from-to));
        if (at>-.4 && at<length+.8) cost += 5.5*drive;
      }
    }
    for (const q of mates) {
      if (q === p) continue;
      const s = q.space, radius = q === h ? hr : 3.15;
      let d = hyp(x-q.pos.x-q.vel.x*.26, z-q.pos.z-q.vel.z*.26);
      if (q !== h && s && s.h === h && s.until > now) d = Math.min(d, hyp(x-s.x, z-s.z));
      cost += 2.2 * Math.max(0, radius-d) ** 2;
    }
    for (const q of opp(p)) cost += .75 * Math.max(0, 1.55-hyp(x-q.pos.x, z-q.pos.z));
    if (need) {
      const ex = x-dx, ez = z-dz, el = hyp(ex, ez) || 1; let block = 0, room = 4;
      for (const q of D5) { const qx = q.pos.x+q.vel.x*.2-dx, qz = q.pos.z+q.vel.z*.2-dz, k = (qx*ex+qz*ez)/el; room = Math.min(room, hyp(qx-ex, qz-ez)); if (k > .6 && k < el-.4) block = Math.max(block, 1-smooth(.45, 1.0, Math.abs(qx*ez-qz*ex)/el)); }
      cost += need * (1.3 * Math.max(0, 2.3-room) + 1.9 * block + .12 * Math.max(0, el-7.5));
    }
    if (vis && cost < best) cost += vis * (6 * spotOdds(h, x, z, own, p.scale) + .15 * Math.max(0, hyp(x-hx, z-hz)-7.5));
    if (cost < best) { best = cost; X = x; Z = z; }
  };
  trySpot(base.x, base.z);
  for (const [u,v] of SUPPORT) trySpot(bx - S.attack[t]*u, v);
  if (vis > .5) for (const [u,v] of ARC) trySpot(bx - S.attack[t]*u, v);
  if (need > .3 || valve) for (const a of [-2.1, -1.4, -.7, .7, 1.4, 2.1]) trySpot(dx - Math.cos(a)*S.attack[t]*-4.2, dz + Math.sin(a)*4.2);   // 他身邊四公尺的一圈：過來接應
  return p.space = { x: X, z: Z, h, driving: drive>.35, until: now + .28 + .02*p.idx, run: base.run || valve, snug: vis > .3 && !outletOf(h, p) };   // snug：只差半步也要走，不然人站在防守者正後面就不動了
}
const ARC = (() => { const L = []; for (let a = -78; a <= 78; a += 13) { const r = a*Math.PI/180; if (Math.abs(Math.sin(r)*7.75) < 7.1) L.push([Math.cos(r)*7.75, Math.sin(r)*7.75]); } return L; })();   // 三分線外一圈
const SUPPORT = [[8,0],[7.2,3.2],[7.2,-3.2],[5.1,5.9],[5.1,-5.9],[1.2,7.05],[1.2,-7.05],[2.1,3.6],[2.1,-3.6],[4.8,2.9],[4.8,-2.9]];

// 同時看切入方向、邊線和下一步的防守位置。橫移過頭就反切，封死兩側時拉開再投。
function driveGap(p, B) {
  let best = -Infinity, dir;
  for (const side of [-1, 1]) {
    const x = B.x*.8 - B.z*.6*side, z = B.z*.8 + B.x*.6*side;
    const X = p.pos.x + x*2, Z = p.pos.z + z*2;
    let gap = Math.min(2.5, HX-Math.abs(X), HZ-Math.abs(Z));
    for (const q of players) {
      if (q === p || !solid(q)) continue;
      const dx = q.pos.x + q.vel.x*.2 - p.pos.x, dz = q.pos.z + q.vel.z*.2 - p.pos.z;
      const u = clamp(dx*x + dz*z, .6, 2.35);
      gap = Math.min(gap, hyp(dx-u*x, dz-u*z));
    }
    if (gap > best) { best = gap; dir = { x, z, gap }; }
  }
  return dir;
}
function dribbleRead(p, nd, cd, d) {
  const B = toRim(p), dir = driveGap(p, B), advance = p.vel.x*B.x + p.vel.z*B.z;
  const closing = -(nd.vel.x*B.x + nd.vel.z*B.z);
  // 先看這個狀況下每一招有多合用（0～1），再乘上這個人多愛用、多會這一招（src/moves-bag.js）
  const bag = p.bag, last = p.lastMove === 'xover' && p.lastMoveT > 0, W = {
    stepback: d > 3.8 && d < 8 ? dir.gap < .55 && d < 7.3 ? 1 : bag.stepback > 1.4 && cd < 1.5 && dir.gap < 1.1 ? .45 : 0 : 0,
    behind: nd.action === 'steal' || cd < 1 && advance > 1.8 ? 1 : cd < 1.35 ? .35 : .1,
    spin: cd < 1.35 && dir.gap > .65 ? d < 5.3 && advance > .7 ? 1 : advance > .3 && d < 7.6 ? .3 : 0 : 0,
    cross: closing > 1.8 ? 1 : .35,
    hesi: cd > 1.42 && advance > 1.5 ? 1 : cd > 1.15 ? .35 : .1,
    dbl: last ? 1 : cd < 1.6 ? .35 : .15,
    xover: last ? .15 : .7,
  };
  // 招牌招式：狀況不算最合適，但做得出來，就比別人更常拿出來用
  const go = bag.go; if (go in W && (go !== 'stepback' || d > 3.8 && d < 8.4) && (go !== 'spin' || cd < 1.7 && dir.gap > .5 && d > 2)) W[go] = Math.max(W[go], .55);
  let kind = 'xover', sum = 0; for (const k in W) sum += W[k] = W[k] ** 1.3 * bag[k] * (p.lastMove === k && k !== 'xover' ? .55 : 1);
  let r = Math.random() * sum; for (const k in W) if ((r -= W[k]) <= 0) { kind = k; break; }
  if (kind === 'xover' && bag.dbl < .3 && (dir.x * Math.cos(p.facing) - dir.z * Math.sin(p.facing)) * (p.A.hand ? 1 : -1) < -.45) kind = 'hesi';   // 要往運球手那一側切時換手會變成連續換手兩次，長人不會那樣玩：頓一下直接壓過去
  doMove(p, kind, null, dir);
  if (kind !== 'stepback') p.plan = { k: 'drive', t: 1.3, sp: true };
}

// 過半場時原本退到最後的防守者若立刻折返追拖後的對位，會迎面
// 撞進持球人和主防者。先守罰球線內側，等隊友退回或對位跟上。
function transitionSafety(p,h) {
  const t=p.team;
  if(!h || h.team===t || !S.fc || S.trans?.team!==h.team || S.poss!==h.team ||
     S.defense[t]!=='man' || guardOf(h)===p || p.closeT>0 || p.rimT>0 ||
     p.dkeyT>1.4 || S.helpRot?.[t] || S.lowMan?.p===p || h.passTo)return null;
  const man=manOf(p), d=distB(h), depth=distB(p,h.team);
  if(!man || d<7 || depth>d-1.8 || distB(man)<d+2 ||
     S.screen[h.team]?.screener===man)return null;
  for(const q of teams[t]){
    if(q===p || !solid(q) || downed(q))continue;
    const r=distB(q,h.team);
    if(r<depth || (r===depth && q.idx<p.idx))return null;
  }
  const w=toWorld(h.team,3.4,clamp(.38*h.pos.z+.18*man.pos.z,-2,2));
  return {x:w.x,z:w.z,spd:1,sprint:depth>5,face:h};
}

// 回防時持球人和側翼會一起跑過中線。即使落點分開，沿直線追人也會
// 暫時擠在一起。先往自己負責的側翼斜跑，再轉回原路線，不改變跑速。
function wingRecovery(p,h,g) {
  const t=p.team;
  if(S.defense[t]!=='man' || S.poss!==h.team || guardOf(h)===p || p.closeT>0 ||
     (!S.fc && S.trans?.team!==h.team))return;
  const help=S.helpRot?.[t];
  if(help?.helper===p || help?.rot===p)return;
  const x=p.pos.x-h.pos.x,z=p.pos.z-h.pos.z;
  const depth=distB(h);
  if(x*x+z*z>20 || depth<5)return;
  const man=manOf(p);
  if(!man || man===S.screen[h.team]?.screener)return;
  const side=Math.sign(man.pos.z-h.pos.z);
  const retreat=S.trans?.team===h.team;

  // On the sideline the ball can run into a stationary off-ball defender.
  // The formation target is already clear, but braking for that target
  // leaves him beside the primary. Follow his assignment out of the lane.
  if(S.fc && !retreat && !h.passTo && !p.rimT && S.lowMan?.p!==p &&
     Math.abs(h.pos.z)>3.25 && x*x+z*z<14){
    const mx=man.pos.x-h.pos.x,mz=man.pos.z-h.pos.z,d=hyp(mx,mz);
    const nx=mx/(d||1),nz=mz/(d||1),along=x*nx+z*nz;
    const ahead=along+.29*((p.vel.x-h.vel.x)*nx+(p.vel.z-h.vel.z)*nz);
    const room=Math.min(3.24,d-.80);
    const weight=smooth(3.25,4.8,Math.abs(h.pos.z))*smooth(5,5.9,depth)*
      smooth(3,4.2,d)*smooth(.2,1.2,along)*smooth(3.7,2.8,hyp(x,z))*
      smooth(room+.15,room-.58,Math.min(along,ahead));
    const gap=hyp(mx-x,mz-z);
    if(weight>.01 && gap>.78){
      const speed=hyp(g.vx,g.vz);
      const stride=Math.max(speed,Math.min(4.4,(gap-.52)*3.9));
      const a=weight*smooth(.78,1.24,gap);
      g.vx=lerp(g.vx,(mx-x)*stride/gap,a);
      g.vz=lerp(g.vz,(mz-z)*stride/gap,a);
      g.hl=lerp(g.hl||.24,.14,a);
      g.tx=g.tz=null;
      return;
    }
  }
  if(depth<6)return;
  // 用半步後的跑位判斷對手是否正往底角拉開。
  const width=side*(man.pos.z-h.pos.z)+(retreat ? clamp((man.vel.z-h.vel.z)*side*.28,0,1.2) : 0),offset=side*z;
  if(width<3 || offset<-.7 || offset>3.2)return;
  // 保留退守籃下的最後一人，及正在繞開碰撞的急煞。
  const speed=hyp(g.vx,g.vz);
  if(speed<2.6 || g.vz*side<=0 || (g.tz!=null && side*(g.tz-h.pos.z)<2))return;
  const lead=offset+.28*(p.vel.z-h.vel.z)*side;
  const need=smooth(3,4.6,width)*smooth(-.7,.1,offset)*smooth(3.15,.55,lead)*
    smooth(4.45,2.7,hyp(x,z))*smooth(6,8.5,distB(h));
  const extra=(speed*.86-g.vz*side)*need;
  if(extra<.04)return;
  const vz=g.vz+side*extra;
  if(retreat){
    // 分配既有跑速給側向，避免再正規化把要跨出去的半步吃掉。
    g.vx=Math.sign(g.vx)*Math.sqrt(Math.max(0,speed*speed-vz*vz));
    g.vz=vz;g.tx=g.tz=null;
    return;
  }
  const scale=speed/hyp(g.vx,vz);
  g.vx*=scale;g.vz=vz*scale;g.tx=g.tz=null;
}

// Predict where two teammates will meet before the overlap happens.
// The caller supplies desired velocity. Movement still goes through the
// normal acceleration, braking and foot-placement system.
function yieldLane(p,g) {
  const h=ball.holder;
  if(S.phase!=='live' || !h || isUser(p) || p===h || p.action ||
     p.oop || p.screening || p.scripted || downed(p) || p.keyT>1.3 || p.dkeyT>1.65)return;
  const t=p.team, attack=t===h.team, sc=S.screen[t], off=S.off?.[t];
  if(!attack)wingRecovery(p,h,g);
  if(!S.fc)return;
  // A scripted cutter needs the same shoulder clearance as a free
  // down screen. The general two-metre spacing rule otherwise steers
  // him away from both planted bigs in a stagger.
  const pattern=attack && S.book?.[t];
  const curl=pattern && pattern.pk?.pad?.handler===p && pattern.pk.stage==='run';
  const priority=attack ? p.cutting>0 || sc?.screener===p || off?.run===p : guardOf(h)===p || S.helpRot?.[t]?.helper===p;
  let dx=0,dz=0;
  for(const q of teams[t]){
    if(q===p || !solid(q) || downed(q) || q.boxing===p || p.boxing===q)continue;
    // Partners in a screen, curl or handoff need to get shoulder to shoulder.
    if(attack && ((sc?.screener===p && sc.handler===q) ||
       (off && ((p===off.run && q===off.big) || (p===off.big && q===off.run))) ||
       (curl && (pattern.pk.pad.screener===q || pattern.stack?.pad?.screener===q)) ||
       (q===h && h.passTo===p)))continue;
    if(priority && (attack || guardOf(h)!==q))continue;
    const x=p.pos.x-q.pos.x,z=p.pos.z-q.pos.z,r2=x*x+z*z;
    if(r2>14)continue;
    const vx=g.vx-q.vel.x,vz=g.vz-q.vel.z;
    const eta=clamp(-(x*vx+z*vz)/(vx*vx+vz*vz+.01),0,.47);
    let nx=x+eta*vx,nz=z+eta*vz;
    const dist=hyp(nx,nz),min=attack?(q===h?2.45:2.18):1.5;
    if(dist>=min)continue;
    // For a head-on crossing choose opposite shoulders, with a stable tie.
    if(dist<.52 && eta>0){
      const sign=nx*vz-nz*vx<-.05?-1:1;
      nx+=vz*sign*.16;nz-=vx*sign*.16;
    }
    const w=(min-dist)*(1-eta*.85)*(attack?2.7:2.05)/(hyp(nx,nz)||1);
    dx+=nx*w;dz+=nz*w;
  }
  const m=hyp(dx,dz),limit=attack?3.5:2.4;
  const gain=m>.045?Math.min(1,limit/m):0;
  let x=g.vx+gain*dx,z=g.vz+gain*dz;

  // Brake a teammate's lateral step before he enters the lane. Preserve
  // his longitudinal run and leave screens, cuts and lob routes alone.
  const drive=attack && !priority && off?.big!==p ? drivePressure(h) : 0;
  if(drive){
    const rx=basketX(t)-h.pos.x,rz=-h.pos.z,d=hyp(rx,rz);
    const ux=rx/d,uz=rz/d;
    const px=p.pos.x-h.pos.x,pz=p.pos.z-h.pos.z;
    const along=px*ux+pz*uz;
    if(d>2 && along>0 && along<d+.4){
      const cross=pz*ux-px*uz;
      const side=Math.abs(cross)>.12?Math.sign(cross):Math.sign(z*ux-x*uz) || (p.idx%2?1:-1);
      const nx=-uz*side,nz=ux*side;
      const out=x*nx+z*nz;
      const width=Math.min(2.1,1.45+.36*along);
      const room=cross*side + Math.min(0,p.vel.x*nx+p.vel.z*nz)*.18;
      const minimum=clamp((width-room)*2.8,-6.2,3.35);
      const brake=drive*smooth(0,.7,along)*Math.max(0,minimum-out);
      x+=nx*brake;z+=nz*brake;
    }
  }
  if(hyp(x-g.vx,z-g.vz)<.045)return;
  const scale=Math.min(1,Math.max(hyp(g.vx,g.vz),limit)/(hyp(x,z)||1));
  g.vx=x*scale;g.vz=z*scale;g.tx=g.tz=null;
}

// Select help and the next rotation together. The primary defender owns
// the ball. A weak-side big can step in without leaving a corner shooter
// if the next closest defender can still split the two passing lanes.
function helpAssignment(h){
  const team=1-h.team,primary=guardOf(h);
  if(!primary || S.defense[team]==='zone' || !S.fc)return null;
  const d=distB(h),bx=basketX(h.team);
  const attack=((bx-h.pos.x)*h.vel.x-h.pos.z*h.vel.z)/Math.max(.2,d);
  const beaten=downed(primary) || distB(primary,h.team)>d+.6;
  const old=S.helpRot?.[team];
  if(d>4.2 && !(d<5 && (attack>1.65 || h.holdT>1.2)) && !(beaten && d<7.5) &&
      !(old?.handler===h && d<4.75))return null;
  let choice=null,best=Infinity;
  // 協防的人要去的那一點（籃框前 0.9～1.7 公尺、在持球人和籃框的連線上，跟 10c_plays.js 的 helpSpot 同一個算法）：誰離那裡近就誰去。
  // 原本量的是「持球人到籃框三分之一處」，他還在外線時會挑到側翼的人
  const reach=clamp(d-1.9,.9,1.7),spot={x:bx-(bx-h.pos.x)/(d||1)*reach,z:h.pos.z/(d||1)*reach};
  // 持球人幾秒會到那一點：趕不到的人派了也沒用，讓來得及的那個去（強側底角的人平常不離開射手，可是籃下沒有別人的時候該他站出來）
  const due=Math.max(.15,d-reach-.35)/Math.max(3.4,attack);
  for(const q of teams[team]){
    if(q===primary || !solid(q) || downed(q) || isUser(q))continue;
    const man=manOf(q);
    const travel=hyp(q.pos.x+.19*q.vel.x-spot.x,q.pos.z+.19*q.vel.z-spot.z);
    const shooter=isThreeSpot(man.pos.x,man.pos.z,h.team) && man.three>.95;
    const guardRim=distB(man)<2.5 && man.canDunk;
    const stay=old?.handler===h && old.helper===q ? .9 : 0;
    const value=travel+(shooter?1.55:0)+(guardRim ? .82 : 0)-(q.role>=3 ? .45 : 0)-stay
      +(globalThis.NORACE || d>7 ? 0 : 2.6*smooth(.05,.45,eta(q,spot.x,spot.z,.35)-due));
    if(value<best){choice=q;best=value}
  }
  if(!choice)return null;
  // After a user switch the helper may have inherited a different shooter.
  const man=manOf(choice);
  let rot=null,dist=Infinity;
  for(const q of teams[team]){
    if(q===primary || q===choice || !solid(q) || downed(q) || isUser(q))continue;
    const own=manOf(q);
    const cost=hyp(q.pos.x-man.pos.x,q.pos.z-man.pos.z)+.48*hyp(own.pos.x-man.pos.x,own.pos.z-man.pos.z)
      -(old?.rot===q ? .75 : 0);
    if(cost<dist){dist=cost;rot=q}
  }
  return {helper:choice,man,rot,handler:h};
}

// ================= 半場站位：把場地拉開 =================
// 固定的五個位置只有一個底角有人，也不管球在哪一邊；持球人換邊、有人切過去之後就擠成一團（五個人圍起來只有 30 平方公尺，NBA 大約 80）。
// 真的球隊是跟著球補位：兩個底角先站滿，其餘的人補離球最遠的側翼或弧頂，中鋒在弱側籃下外側，球過來就讓到另一邊。
const SLOTS = [[1.0, 7.05], [1.0, -7.05], [6.0, 5.3], [6.0, -5.3], [8.1, 0]];
function floorSlot(p, h) {
  if (globalThis.NOSLOT || !h || h.team !== p.team || p === h || !S.fc || S.trans) return null;
  const t = p.team, F = (S.floor ||= [null, null]); let K = F[t];
  if (!K || K.h !== h || S.gameT - K.at > .5 || S.gameT < K.at) {
    const s = S.attack[t], loc = q => [basketX(t) * s - q.pos.x * s, q.pos.z], H = loc(h), old = K && S.gameT - K.at < 3 ? K.m : null, m = new Map();
    const big = h.role === 4 ? teams[t].filter(q => q !== h).sort((a, b) => a.three - b.three)[0] : teams[t].find(q => q.role === 4) || null;
    if (big && big !== h) { const was = old && old.get(big), sd = Math.abs(H[1]) > 1.4 ? -Math.sign(H[1]) : was && was[2] ? Math.sign(was[1]) : Math.sign(big.pos.z) || -1; m.set(big, [1.5, sd * 3.05, 1]); }
    const rest = teams[t].filter(q => q !== h && q !== big);
    // 每個空位離球多遠：太靠近持球人的那一格就是他自己的位置，不用再站人
    const open = SLOTS.map((w, k) => [k, hyp(w[0] - H[0], w[1] - H[1])]).filter(x => x[1] > 3.6);
    let best = Infinity, pick = null;
    const go = (i, used, cost, L) => {
      if (cost >= best) return;
      if (i === rest.length) { let c = cost; if (!used.has(0) && open.some(x => x[0] === 0)) c += 7; if (!used.has(1) && open.some(x => x[0] === 1)) c += 7; if (c < best) { best = c; pick = L; } return; }
      const q = rest[i], P = loc(q), was = old && old.get(q);
      for (const [k, d] of open) if (!used.has(k)) { const w = SLOTS[k]; used.add(k); go(i + 1, used, cost + hyp(P[0] - w[0], P[1] - w[1]) + .9 * Math.max(0, 5 - d) - (was === w ? 1.6 : 0) + (k === 4 && q.role === 3 ? 1.5 : 0), [...L, [q, w]]); used.delete(k); }
    };
    go(0, new Set(), 0, []); if (pick) for (const [q, w] of pick) m.set(q, w);
    K = F[t] = { h, at: S.gameT, m };
  }
  return K.m.get(p) || null;
}
