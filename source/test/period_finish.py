"""Run actual jump shots across 0.0, both directions, no early calls or repeat horn."""
import asyncio
from aishot import RESET
from shot_camera import INIT
from play import G

SHOT = r"""([side,hz,make,tie])=>{
 __g.S.attack=[-side,side];
""" + RESET + r"""
 const b=g.ball,dt=1/hz,p=off[1],el=id=>document.getElementById(id),score=tie?73:72;
 Object.assign(S,{quarter:4,hornQuarter:0,clock:4.3,score:[score,70],pendingEnd:false,
   replay:null,goal:null,highlight:null,lastReplay:S.gameT,afterReplay:false});
 g.rally.reset();
 at(p,7.65,1.3,Math.atan2(7.65*a,-1.3));
 for(const [j,q] of off.entries())if(q!==p)at(q,1.5+j,-4+j*2);
 for(const [j,q] of def.entries())at(q,10+j,-5+j*2.2);
 g.giveBall(p,'pass');p.forceMake=make;
 const bench=t=>g.roster[t].filter(q=>q.A && !q.onCourt && !q.hidden);
 const up=q=>q.amb==='bUpA'||q.amb==='bUp3';
 let signals=[],last=g.sfx.buzzer;
 g.sfx.buzzer=()=>signals.push([S.clock,b.state,S.score[1]]);
 g.CAM.cut=true;g.updateCamera(dt);g.startShot(p,'jump');
 let fired=false,held=false,resolved=false,clockSeen=false,framed=false,result='';
 const step=()=>{
  g.tick(1,dt);g.updateCamera(dt);g.hud();
  if(!fired && b.shot?.kind==='jump'){
    fired=true;S.clock=.28;
  }
  if(S.clock>0 && el('clk').textContent==='0.0')throw Error('premature zero');
  if(S.clock>0 && signals.length)throw Error('premature horn');
  if(S.pendingEnd && S.phase==='live' && b.state==='shot' && !b.missed){
    if(signals.length!==1 || el('lastShot').hidden || !el('scoreMoment').hidden || el('stakes').textContent!=='' ||
       S.score[1]!==70 || el('clk').textContent!=='0.0' ||
       !g.stage.hoops.every(h=>h.last==='|0.0|2'))throw Error('pending '+JSON.stringify([signals,S.clock,g.stage.hoops[0].last,S.score]));
    if(bench(0).some(up) || bench(1).some(up))throw Error('early bench celebration');
    held=true;
  }
  if(S.score[1]!==70 && !resolved){
    const card=el('scoreMoment');
    result=el('momentPlay').textContent;
    if(!make || !held || card.hidden || !el('lastShot').hidden ||
       result!==(tie?'壓哨追平':'壓哨反超') || el('momentPlayer').textContent!==p.name)
       throw Error('result '+JSON.stringify([result,p.name,S.score,held]));
    resolved=true;
  }
  if(!framed && resolved && S.phase==='dead' && S.goal?.age>=1){
    g.camera.updateMatrixWorld();
    const frame=[new g.THREE.Vector3(bx,3.048,0),p.pos.clone().setY(1.85)].map(v=>v.project(g.camera));
    const running=g.players.filter(q=>q.onCourt && !q.action && !q.pairing && !q.A.an.act &&
       !q.scripted && !(q.shoveT>0) && (q.sprint || Math.hypot(q.A.an.goal.vx,q.A.an.goal.vz)>.1));
    if(S.goal.team!==p.team || S.goal.slot!==p.idx || running.length ||
       !frame.every(v=>Math.abs(v.x)<.94 && Math.abs(v.y)<.94 && Math.abs(v.z)<1))
       throw Error('wrap '+JSON.stringify([frame,running.map(q=>q.name),S.goal]));
    const seats=bench(1);
    if(seats.length!==5 || seats.filter(up).length!==2 || bench(0).some(up))
      throw Error('bench '+JSON.stringify([seats.map(q=>q.amb),bench(0).map(q=>q.amb)]));
    framed=true;
  }
  if(!clockSeen && fired && S.clock>0 && S.clock<.06)clockSeen=true;
 };
 try{
   for(let i=0;i<hz*7 && !['over','break'].includes(S.phase);i++)step();
   if(!held || resolved!==make || framed!==make || signals.length!==1 || signals[0][0]!==0 ||
      signals[0][1]!=='shot'||signals[0][2]!==70 || !clockSeen ||
      S.phase!==((tie&&make)?'break':'over') || !el('lastShot').hidden)
       throw Error('finish '+JSON.stringify([S.phase,signals,held,clockSeen,S.score]));
   return {side,hz,make,result,framed,phase:S.phase,signals};
 }finally{g.sfx.buzzer=last}
}"""

async def main():
    async with G(port=8832,q='auto&manual&fast&pr=.45&norender&botinput&seed=7&q=300',size=(844,390)) as game:
        assert await game.ev(INIT)=='live'
        for index,case in enumerate([(1,60,True,False),(-1,30,True,True),(1,120,False,False)]):
            if index:
                await game.ev('__g.newGame()')
                assert await game.ev(INIT)=='live'
            print(await game.ev(SHOT,case),flush=True)
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
