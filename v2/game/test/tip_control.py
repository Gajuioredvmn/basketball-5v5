"""Play the opening jump, then follow the *loose* ball to first possession.

TIP_ROSTER=1 cycles every player through the home jump circle.
TIP_AWAY=1 cycles the opposing jumper instead. The ordinary
lineup also covers an early/late button, a missed toss and an interception.
TIP_VIEW sets the viewport. The throw is framed against the real scoreboard.
"""
import asyncio
from itertools import product
import json
import os
from receive_low import G, SEED, START, SWAP

DRILL = r"""([seed,hz,play,side=0])=>{
  const g=__g,S=g.S,b=g.ball,I=g.inp,dt=1/hz;
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
  resetRandom(seed);g.newGame();S.introT=99;
  Object.assign(I,{b1:false,b1Down:false,b1Up:false,x:0,z:0,mag:0,sprintHeld:false});
  const press={early:0,jump:.34,returnPass:.34,contest:.45,late:.67}[play];
  const mm=x=>Math.round(x*1000),gap=(p,h)=>mm(p.A.handContact(h,[],null,b.pos)-.12);
  const pad=p=>Math.min(gap(p,0),gap(p,1));
  const radius=p=>mm(Math.min(...[0,1].map(h=>{
    const q=p.A.palm(h,[]);
    return Math.hypot(q[0]-b.pos.x,q[1]-b.pos.y,q[2]-b.pos.z);
  })));
  let before=1000;
  let start=-1,button=-1,retry=0,hit,owner,min=1e4,max=-1e4,speed=0,last;
  // Listen for the tap and the catch separately. Their positions and
  // clocks may differ, especially on a clean interception.
  const events=[],fx=g.sfx,poke=fx.poke,receive=fx.receive;
  let step=0,skin=Infinity,swing=0,margin=innerHeight,feet=innerHeight;
  const edge=b.pos.clone(),clock=document.getElementById('board');
  const hud=Math.max(47,clock.getBoundingClientRect().bottom);
  const palms=[null,null];
  fx.poke=(...args)=>{events.push(['tap',step]);return poke(...args)};
  fx.receive=(...args)=>{events.push(['catch',step]);return receive(...args)};
  try{
    for(let i=0;i<hz*10;i++){
      step=i;
      if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
      const waiting=S.phase==='tipoff';
      if(waiting){
        if(S.tip.retry){
          if(b.holder || S.tip.res)throw Error('untouched toss awarded');
          retry++;start=-1;
        }
        if(play==='retoss' && !retry)S.tip.aiJump[1]=90;
        if(start<0 && S.tip.tossed)start=i;
        if(start>=0 && button<0 && (i-start)*dt>=press-.00001){
          button=i;I.b1=I.b1Down=true;
        }else{I.b1=I.b1Down=false;I.b1Up=i===button+1}
      }
      g.tick(1,dt);
      if(S.phase==='tipoff' && !S.tip.tossed){
        const q=[];
        g.refs[0].A.inHand(1,q);
        if(!(edge.set(...q).distanceTo(b.pos)<.001))throw Error('ball trails official at '+i);
      }
      if(waiting){
        g.camStep(dt);
        if(start>=0 && S.phase==='tipoff'){
          edge.copy(b.pos);edge.y+=.127;edge.project(g.camera);
          margin=Math.min(margin,(1-edge.y)*.5*innerHeight-hud);
          for(const side of g.teams){
            edge.copy(side[4].pos).project(g.camera);
            feet=Math.min(feet,(1+edge.y)*.5*innerHeight);
          }
        }
      }
      if(waiting && S.phase==='live'){
        const t=S.tip,w=b.lastTeam,c=g.teams[w][4],m=g.teams[w][t.to];
        if(!c.tipped || !t.res || t.win!==w || !m || !t.tossed ||
           b.state!=='loose' || b.holder || S.poss!==-1)throw Error('unearned tip');
        const x=m.pos.x-b.pos.x,z=m.pos.z-b.pos.z;
        hit={i,win:w,model:g.teams[side][4].model,air:mm(c.jy),gap:gap(c,1),
          aim:(x*b.vel.x+z*b.vel.z)/(Math.hypot(x,z)*Math.hypot(b.vel.x,b.vel.z))};
        if(play==='intercept'){
          // Move a defender into the receiving lane after the tip, with the teammate further back.
          // No changes to the ball, the chasers, or the possession flags.
          const rival=g.teams[1-w][2],yaw=Math.atan2(-x,-z);
          const place=(p,k)=>{
            g.setPos(p,b.pos.x+k*x,b.pos.z+k*z,yaw);
            p.A.an.place(p.pos.x,p.pos.z,yaw);
          };
          place(m,1.82);place(rival,1);
        }
      }
      // Keep checking both jumpers through the first sweep. The ball
      // can be clear on the touch frame but cross a palm a tick later.
      if(hit && i-hit.i<=.22*hz){
        for(let t=0;t<2;t++){
          const c=g.teams[t][4],q=c.A.palm(1,[]),r=palms[t];
          skin=Math.min(skin,pad(c));
          if(r && c.tipped)swing=Math.max(swing,hz*Math.hypot(q[0]-r[0],q[1]-r[1],q[2]-r[2]));
          palms[t]=q;
        }
      }
      if(hit && !owner && !b.holder && b.freeT>.22){
        // A closing hand can brush a loose tip before the palm
        // secures it. Include the actual chaser on a contested tap.
        const target=play==='intercept'?g.teams[1-hit.win][2]:g.teams[hit.win][S.tip.to];
        before=Math.min(before,pad(target));
      }
      if(hit && b.holder && !owner){
        const p=b.holder;
        owner={i,team:p.team,idx:p.idx,poss:S.poss,arrow:S.arrow,pad:pad(p),palm:radius(p),before,model:p.model};
        last=b.pos.clone();
      }
      if(owner){
        const p=b.holder;
        if(!p || p.team!==owner.team)throw Error('uncontrolled catch');
        if(p.A.bl.m!=='hold' || p.A.bl.fly)break;
        const d=pad(p);
        min=Math.min(min,d);max=Math.max(max,d);
        speed=Math.max(speed,b.pos.distanceTo(last)*hz);last.copy(b.pos);
        if(i-owner.i>=.1*hz)break;
      }
    }
  }finally{fx.poke=poke;fx.receive=receive}
  if(!owner)throw Error('unfinished jump '+[seed,hz,play,S.phase,b.state]);
  if(events.length!==2 || events[0][0]!=='tap' || events[0][1]!==hit.i ||
     events[1][0]!=='catch' || events[1][1]!==owner.i)
    throw Error('tap/possession audio '+JSON.stringify(events));
  let relay=null,opening=null;
  if(play==='returnPass' && owner.team===0){
    // First play after the jump. A stale tap follow-through used to
    // zero the right-hand target as soon as the pass had flown 115 ms.
    const passer=b.holder,c=g.teams[0][4];
    let gap=1e3,asked=false,both=0;
    for(let i=0;i<2*hz;i++){
      if(!asked && passer===b.holder && !c.action && !passer.action && !passer.A.bl.fly){
        asked=true;
        g.doPass(passer,c);
      }
      g.tick(1,dt);
      if(b.state==='pass' && b.pass?.to===c){
        // Check the launch even when a later interception is legal.
        // A short return used to hit a jumper still facing upcourt.
        if(!opening){
          const dx=b.pos.x-c.pos.x,dz=b.pos.z-c.pos.z,d=Math.hypot(dx,dz);
          const front=(dx*Math.sin(c.facing)+dz*Math.cos(c.facing))/(d||1);
          opening={kind:b.pass.kind,degrees:Math.round(180/Math.PI*Math.acos(Math.min(1,Math.max(-1,front)))),
                   flight:mm(b.pass.T),speed:mm(c.vel.length())};
        }
        const [l,r]=c.A.reach;
        if(l?.w>.6 && r?.w>.6)both++;
        gap=Math.min(gap,pad(c));
      }
      if(asked && b.state==='loose')gap=Math.min(gap,pad(c));
      if(b.holder===c){
        const palm=radius(c);
        relay={both,gap,palm,pad:pad(c)};
        break;
      }
      if(b.holder && b.holder!==passer)break;
    }
  }
  return {seed,hz,play,retry,...hit,aim:+hit.aim.toFixed(4),owner,relay,opening,
    margin:Math.floor(margin),feet:Math.floor(feet),
    time:mm((owner.i-hit.i)*dt),skin,swing:+swing.toFixed(2),min,max,speed:+speed.toFixed(2)};
}"""


async def main():
    os.environ['INIT'] = SEED
    size = tuple(map(int, os.getenv('TIP_VIEW', '844,390').split(',')))
    rates = tuple(map(int, os.getenv('TIP_HZ', '30,60,120').split(',')))
    plays = os.getenv('TIP_PLAYS', 'idle,early,jump,contest,late,intercept,retoss').split(',')
    side = int(os.getenv('TIP_AWAY') == '1')
    full = side or os.getenv('TIP_ROSTER') == '1'
    swap = SWAP.replace('a=g.roster[0]', f'a=g.roster[{side}]')
    bad = []
    async with G(port=int(os.getenv('PORT', 8868)), size=size,
                 q='manual&fast&pr=.55&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0] == 'live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)', timeout=110000)
        for slot in (range(20) if full else [4]):
            model = (await game.ev(swap, slot))[0]
            try:
                for hz, play in product(rates, plays):
                    r = await game.ev(DRILL, [7+slot if full else 7, hz, play, side])
                    print(json.dumps(r), flush=True)
                    o, w = r['owner'], r['win']
                    assert r['model'] == model
                    if (abs(r['gap']) > 1 or r['skin'] < -6 or r['swing'] > 16 or
                            r['air'] <= 0 or r['aim'] < .98 or r['margin']<4 or r['feet']<6 or
                            r['retry'] != int(play == 'retoss') or
                            play in ('idle', 'early', 'late', 'intercept', 'retoss') and w != 1 or
                            not full and play == 'jump' and w != 0 or
                            o['team'] != (1-w if play == 'intercept' else w) or
                            o['idx'] == 4 or o['team'] != o['poss'] or o['arrow'] != 1-o['team'] or
                            o['before'] < -20 or o['palm'] > 170 or not -20 <= o['pad'] <= 12 or
                            not 200 <= r['time'] <= 750 or
                            r['min'] < -20 or r['max'] > 12 or r['speed'] > 14):
                        bad.append(r)
            finally:
                await game.ev(swap, slot)
        if not full and 'jump' in plays:
            for hz in rates:
                # An opponent can win the toss or intercept the return.
                # Exercise several lanes and check every completed pass.
                checked = 0
                for seed in (7, 11, 9, 27):
                    row = await game.ev(DRILL, [seed, hz, 'returnPass'])
                    print(json.dumps(row), flush=True)
                    relay, opening = row['relay'], row['opening']
                    if (opening and opening['flight']<=250 and opening['speed']<2600 and
                            opening['kind'] in ('passC','shovel','passB') and opening['degrees']>90):
                        bad.append(row)
                    if relay is None:
                        continue
                    checked += 1
                    if not (relay['both'] and relay['palm'] <= 170 and
                            relay['gap'] >= -20 and -20 <= relay['pad'] <= 12):
                        bad.append(row)
                assert checked, ('no uncontested return to the jumper', hz)
        assert not game.err, game.err
        assert not bad, (len(bad), bad[:3])


if __name__ == '__main__':
    asyncio.run(main())
