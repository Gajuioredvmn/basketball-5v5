// Upper-body calls only. Reuse the current play and matchup, never request a
// switch or a cut from the animation layer. Each pool has one meaning.
const wing=['kOpen','gAsk','dSignal','dHail'];
const far=['dHail','dWaveL','kOpen','dSignal'];
const lob=['kRim','dSignal','kOpen'];
const retreat=['gBack','dThere','gTellD'];
const rotate=['gRotate','dThere','gTellD'];
const cover=['kHelp','gTellD','dSignal'];
const warn=['gTellD','dThere','dSignal'];

export function signalOptions(p,b,S,mark,gap,rim,team){
  const h=b.holder;
  if(S.phase!=='live'||b.state!=='held'||!h||h===p||h.action||h.passTo||S.poss!==h.team||
     p.action||p.fallen||p.pairing||p.oop||p.screening||p.boxing||p.post||p.closeT>0||
     p.cutting>0||p.mv||p.follow||p.A?.bl?.on||p.A?.reach?.[0]||p.A?.reach?.[1])return;
  const d=Math.hypot(b.pos.x-p.pos.x,b.pos.z-p.pos.z);
  if(d<4.5||gap<1.35)return;
  // Do not ask a whole line of teammates to point at the same play.
  for(const mate of team){
    if(mate.blOn?.signal && mate.blOn.O===mate.A.an.ov)return;
  }
  const speed=Math.hypot(p.vel.x,p.vel.z);
  const screen=S.screen?.[h.team];
  if(h.team===p.team){
    if(!S.fc||speed>=2||gap<=1.7||screen?.screener===p||d>12.5)return;
    if(p.canDunk && rim<3.2 && p.sta>.3)return lob;
    return d>8?far:wing;
  }
  if(speed>3.4||!mark||mark===h||mark.fallen||mark.hidden)return;
  if(S.trans?.team===h.team && mark.vel.x*S.attack[h.team]>.9)return retreat;
  if(!S.fc||S.defense[p.team]!=='man')return;
  const help=S.helpRot?.[p.team];
  if(help?.handler===h){
    if(help.helper===p)return cover;
    if(help.rot===p)return rotate;
  }
  if((screen?.handler===h&&screen.screener===mark)||(p.swAt!=null&&S.gameT-p.swAt<1.3))return rotate;
  // No generic wave just for standing far from the ball. Warn about a
  // separated cutter or a dangerous open shooter facing a live handler.
  if(Math.hypot(mark.pos.x-p.pos.x,mark.pos.z-p.pos.z)>2.25 &&
     (mark.cutting>0 || mark.three>1.05 && rim<8.8))return warn;
}

// Prefer a fresh gesture. The global seven-item exclusion used at dead
// balls would exhaust a small context; allow its oldest take to return.
export function chooseSignal(options,p,history,clips){
  const own=p.blh,offset=(p.num+3*p.team)%options.length;
  let best=null,score=Infinity;
  for(let i=0;i<options.length;i++){
    const n=options[(offset+i)%options.length];
    if(!clips[n])continue;
    const j=own?.lastIndexOf(n)??-1;
    if(j>=0&&j===own.length-1)continue;
    const cost=(j+1)*24+history.lastIndexOf(n)+1;
    if(cost<score){best=n;score=cost}
  }
  return best;
}

export function mirrorSignal(n,p,target){
  // Player-local +x is the left hand. Mirror unilateral calls toward the
  // recipient, leaving symmetric claps and switches in their natural stance.
  if(n==='gRotate'||n==='gAsk')return !!p.lefty;
  const side=(target.pos.x-p.pos.x)*Math.cos(p.facing)-(target.pos.z-p.pos.z)*Math.sin(p.facing);
  if(Math.abs(side)<.45)return !!p.lefty;
  return (side>0)!==(n==='gTellD'||n==='kHelp'||n==='dWaveL');
}
