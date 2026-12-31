"""Release the 5v5 control on the displayed arc with a marker in different positions."""
import asyncio
import json
import os
from itertools import product
from receive_low import G,SEED,SETUP,START,SWAP
reset,sep,_=SETUP.partition("    g.setPos(h,")
assert sep
PLAY=reset.replace("kind=>{", "([side,hz,dist,coverage,seed,offset])=>{").replace(
    "const s=S.attack[0];", "const s=side;S.attack=[s,-s];")+r"""
  const p=q,a=p.A,b=g.ball,dt=1/hz,bx=s*12.725;
  const d=g.teams[1][1],run=coverage==='block',face=s*Math.PI*.5;
  const at=(z,x,v,yaw)=>{g.setPos(z,bx-s*x,s*v,yaw);z.vel.set(0,0,0);z.scripted={x:z.pos.x,z:z.pos.z}};
  for(const other of g.players){
    other.scripted={x:other.pos.x,z:other.pos.z};other.noGrabT=6;other.stealCD=6;
    other.contestT=other.blockT=other.rimT=other.handsUp=0;
  }
  at(p,dist,0,face);p.scripted=null;p.noGrabT=0;p.floater=p.reverse=p.clutched=false;
  g.ctrl=p;p.forceLU=p.forceDK=p.forceStyle=p.forceJS=p.forceMake=null;
  g.giveBall(p,'pass');
  const loc={open:[3.9,2.9],front:[.99,.03],side:[.04,1.01],rear:[-1.03,0],behind:[-1,.18],high:[1.13,.01],block:[1.04,0],fade:[.98,.12],late:[1.8,.2]}[coverage];
  at(d,dist-loc[0],loc[1],-face);
  Object.assign(I,{b1:false,b1Down:false,b1Up:false,b3Down:false,b3Up:false,mag:0,sprintHeld:false});
  const tick=()=>{
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    if(!run && coverage!=='behind'){
      d.contestT=d.rimT=0;
      d.handsUp=coverage==='high'?.34:0;
    }
    g.tick(1,dt);
  };
  for(let i=0;i<Math.ceil(hz*.35);i++)tick();
  window.__shots=[];resetRandom(seed);
  if(coverage==='fade'){I.x=-s;I.z=0;I.mag=1}
  I.b1=I.b1Down=true;
  const score=S.score[p.team],before=S.stats[1].blk;
  const start=()=>[+(p.pos.x*s).toFixed(2),+p.pos.z.toFixed(2),+(d.pos.x*s).toFixed(2),+d.pos.z.toFixed(2)];
  let zone,shown,marked,saved,win,shot,rec,guard,released,form,fill,entry,raw;
  let near=999,deep=false,hit=false,touch=0,perfect=false;
  const v=[],span=()=>Math.min(...[0,1].map(j=>d.A.handContact(j,v,null,b.pos,d.action==='block' && j===d.reachBall)));
  for(let i=0;i<Math.round(hz*4.4);i++){
    const met=p.sh;
    if(met && (!p.released || b.shot?.late?.q===met) && I.b1 && met.t>=met.T+met.win*(offset || -.5)-dt*.49){
      g.render(dt);
      deep=document.getElementById('meter').classList.contains('deep');
      zone=document.getElementById('mz').getAttribute('stroke-dasharray').split(' ').map(Number);
      shown=+document.getElementById('mf').getAttribute('stroke-dasharray').split(' ')[0];
      marked=shown>=zone[1] && shown<=zone[1]+zone[2];win=met.win;
      I.b1Up=true;I.b1=false;
    }
    tick();I.b1Down=false;I.b1Up=false;
    if(p.action==='shoot' && !form){form=p.act.c.n;entry=start();I.x=I.mag=0}
    if(!shot && b.shot && b.shot.shooter===p && __shots.length){
      shot=b.shot;rec=__shots[0];released=i;raw=shot.mark;
      perfect=p.shotGrade==='perfect';fill=100*(raw?.fill??0);
      guard=[d.action,d.jy,d.handsUp,...start()];
    }
    if(shot){
      raw=shot.mark;perfect=p.shotGrade==='perfect';fill=100*(raw?.fill??0);   // 離手後 0.12 秒內放開還會重算
      if(i-released<.42*hz){
        const r=span(); near=Math.min(near,r);
        if(r<.122)touch++;
      }
      if(S.stats[1].blk>before){hit=true;break}
      if(S.score[0]>score||b.state!=='shot'||b.missed&&b.pos.y<1.6)break;
    }
  }
  I.x=I.z=I.mag=0;I.b1Up=I.b1=I.b1Down=false;
  return {side,hz,dist,coverage,seed,offset,model:p.model,deep,form,entry,guard,shown,win,fill,marked,perfect,
    actual:raw?.offset,cd:rec?.cd,prob:rec?.p,planned:rec?.make,points:S.score[0]-score,three:rec?.three,res:rec?.res,hit,
    near:Math.round(1000*near),touch,up:shot?.flight?.upRim,phase:S.phase};
}"""

async def main():
    os.environ['INIT']=SEED
    view=tuple(map(int,os.getenv('SHOT_VIEW','844,390').split(',')))
    rates=list(map(int,os.getenv('SHOT_HZ','30,120').split(',')))
    # Include the reserve big even on a short run. His old minimum
    # erased the difference between an open and a contested three.
    slots=list(map(int,os.getenv('SHOT_SLOTS','0,9').split(',')))
    if os.getenv('SHOT_ROSTER')=='1':
        slots=list(range(20))
    coverage=os.getenv('SHOT_DEF','front,rear,high,block,open,fade,side').split(',')
    errors=[]
    async with G(port=8874,q='manual&fast&pr=.5&botinput&norender&seed=7',size=view) as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000)
        # Keep the real meter, input, camera, defence, flight and score.
        await g.ev('()=>{__g.renderer.render=()=>{}}')
        for slot in slots:
            model=(await g.ev(SWAP,slot))[0]
            try:
                for hz,s in product(rates,(1,-1)):
                    windows={}
                    cases=[(d,c,0) for d,c in product((7.65,4.85),coverage)]
                    cases.extend([(7.65,'open',-1.5),(9.85,'open',0)])
                    for d,c,offset in cases:
                        seed=7+slot*31
                        await g.ev('k=>{resetRandom(k);__g.newGame();__g.S.introT=99}',seed)
                        r=await g.ev(PLAY,[s,hz,d,c,seed,offset])
                        print(json.dumps(r),flush=True)
                        if (r['model']!=model or r.get('marked')!=(offset==0) or
                                r['perfect']!=r.get('marked') or r['deep']!=(d>8.6)):
                            errors.append(r)
                            continue
                        if d>8.6 or offset:
                            if not (0<r.get('prob',0)<1):
                                errors.append(r)
                            continue
                        windows[d,c]=r['win']
                        if r.get('prob')!=1 or not r.get('planned'):
                            errors.append(r)
                        elif r['hit']:
                            if r.get('res')!='blk' or r['near']>123 or r['points']:
                                errors.append(r)
                        elif r['points']!=(3 if r['three'] else 2):
                            errors.append(r)
                    # At the same distance a hand in front changes the
                    # target before release. A trail defender does not.
                    for d in (7.65,4.85):
                        if all((d,c) in windows for c in ('front','rear','open')):
                            front,rear,clear=(windows[d,c] for c in ('front','rear','open'))
                            high=windows.get((d,'high'),front)
                            if not (.024<=high<=front<rear and abs(clear-rear)<.003):
                                errors.append((model,hz,d,windows))
            finally:
                await g.ev(SWAP,slot)
        assert not g.err,g.err
        assert not errors,(len(errors),errors[:3])


if __name__=='__main__':
    asyncio.run(main())
