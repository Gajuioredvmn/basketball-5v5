"""Drive to both sides with the 5v5 inputs, then cycle the contest controls.

DUNK_HZ=30,60,144,240 and DUNK_ROSTER=1 extend the regular match drill.
DUNK_TEST=live or contest runs just one mode. CLUBS selects other rosters.
Examples for the oblique gather and the first frame after scoring:
CLUBS=4,5 DUNK_TEST=live DUNK_SLOTS=2,19 DUNK_HZ=30,60,120,144,240 python test/dunk_live.py
CLUBS=0,1 DUNK_TEST=live DUNK_SLOTS=9,19 DUNK_HZ=30 python test/dunk_live.py
# N2, both 17 degree approaches, turning through the last reach of a 360.
CLUBS=4,5 DUNK_TEST=turn DUNK_SLOTS=1 DUNK_HZ=30,60,120,144,240 python test/dunk_live.py
In 5v5 only the make is fixed, so we can measure the ball clearing the rim.
The contest and pressure modes use the actual make/miss roll.
DUNK_TEST=pressure DUNK_HZ=30,120 DUNK_ROSTER=1 python test/dunk_live.py
"""
import asyncio
import json
from collections import Counter
from itertools import product
import os

from receive_low import G, SEED, START, SETUP, SWAP

# Reuse the on-court reset up to where the pass drill places its passer.
reset, sep, _ = SETUP.partition("    g.setPos(h,")
assert sep
LIVE = reset.replace("kind=>{", "([hz,seed,angle,dist,side,cover])=>{").replace(
    "const s=S.attack[0];", "const s=side;S.attack=[s,-s];") + r"""
  const p=q,a=p.A,b=g.ball,dt=1/hz,bx=s*12.725;
  const yaw=s*Math.PI/2+angle*Math.PI/180;
  for(const v of g.players){
    v.scripted={x:v.pos.x,z:v.pos.z};
    v.stealCD=6;
    v.noGrabT=6;
  }
  p.scripted=null;p.noGrabT=0;
  p.forceLU=p.forceDK=p.forceStyle=p.forceHang=null;
  p.floater=p.reverse=p.clutched=false;
  const length=dist>0 ? 7 : .8;
  g.ctrl=p;
  g.setPos(p,bx-length*Math.sin(yaw),-length*Math.cos(yaw),yaw);
  g.giveBall(p,'pass');
  if(cover){
    // Keep the live attack, stop, ball and contacts. Only prescribe
    // where the marker is standing as the player asks for a dunk.
    const set=(slot,dep,lat)=>{
      const marker=g.teams[1][slot],x=bx-Math.sin(yaw)*dep+Math.cos(yaw)*lat;
      const z=-Math.cos(yaw)*dep-Math.sin(yaw)*lat;
      g.setPos(marker,x,z,yaw+Math.PI);
      marker.scripted={x,z};
    };
    if(cover==='single')set(4,dist?.26:-.02,.04);
    if(cover==='help')set(4,dist?.78:.26,side*.565);
    if(cover==='wall'){set(4,dist?1.48:.17,.40);set(0,dist?1.4:.17,-.40)}
    if(cover==='plant')set(4,1.72,0);
  }
"""

CONTEST = r"""([hz,seed,style,dist,side])=>{
  const g=__g,S=g.S,I=g.inp,b=g.ball,s=side,dt=1/hz,bx=s*12.725;
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
  resetRandom(seed);
  g.startDunk();
  const p=g.ctrl,a=p.A,menu=[];
  Object.assign(I,{mag:0,x:0,z:0,sprintHeld:false,b3:false,b1:false,b1Up:false,b1Down:false});
"""

DRIVE = r"""
  const rim=v=>Math.hypot(v.x-bx,v.z);
  const tick=()=>{
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
  };
  const drive=()=>{
    const r=rim(p.pos)||1;
    Object.assign(I,{mag:1,x:(bx-p.pos.x)/r,z:-p.pos.z/r,sprintHeld:true});
  };
"""
LIVE += DRIVE + r"""
  for(let i=0;i<Math.max(10,Math.round(.35*hz));i++)tick();
  if(dist>0)for(let i=0;i<3*hz && rim(p.pos)>dist;i++){drive();tick()}
  p.forceMake=cover?null:true;
  const contest=false,menu=[];
  const ready=p.canDunk && (dist>0 || p.reach+.76*p.jmp>3.218);
"""
CONTEST += DRIVE + r"""
  const from=S.cd.style,contest=true;
  for(let it=0;it<12;it++){
    I.b4Down=true;tick();I.b4Down=false;
    const key=[...g.CA.q,g.CA.cur?.L].filter(l=>l?.list?.[0]?.startsWith('sty.')).at(-1);
    menu.push([S.cd.style,key?.list[0]]);
    if(S.cd.style===style)break;
    if(S.cd.style===from)throw Error('No menu item '+style);
  }
  for(let i=0;i<4*hz && rim(p.pos)>dist;i++){drive();tick()}
"""

TRACE = r"""
  const T=g.THREE,V=(...args)=>new T.Vector3(...args);
  const attrs=a.body.c.geo0.attributes,pos=attrs.position.array;
  const joints=attrs.skinIndex.array,weights=attrs.skinWeight.array;
  const arm=[],rest=[];
  for(let i=0;i<attrs.position.count;i++){
    const j=joints[i*4];
    if((j>=7&&j<=9)||(j>=11&&j<=13)||(j>=22&&j<=49)||j===52||j===53)arm.push(i);
    else rest.push(i);
  }
  const deg=180/Math.PI,mm=x=>Math.round(1000*x);
  let bend=0,dev=0,empty=0,overlap=0,steel=1,glass=1,pad=0,minHead=1;
  let d,release,through=false,last,spin=0,climb=0,pressed=true;
  const prev=V(),out={player:p.model,hz,seed,side,dist,menu};
  // Sample the last live dribble too. Checking only the held frames
  // misses an elbow snap or detached ball on the first gather step.
  const joint=j=>V().fromArray(a.body.P,j*3);
  const rotation=j=>new T.Quaternion().fromArray(a.body.D,j*4);
  const reach=h=>{
    const e=h?12:8;
    return [joint(e),joint(e+1),V().fromArray(a.palm(h,[])),
        rotation(e+1),rotation(e).invert().multiply(rotation(e+1))];
  };
  if(!contest && cover)Object.assign(out,{cover,angle,ready});
  const releaseMesh=arm.concat(rest),before=S.score[p.team];
  const swish=g.sfx.swish;
  let nets=0;
  g.sfx.swish=function(...args){
    if(args[0]==='dunk')nets++;
    return swish.apply(this,args);
  };
  resetRandom(seed);
  I.sprintHeld=true;
  I.b1=I.b1Down=true;
  for(let i=0;i<hz*4.7;i++){
    if(!d && !contest && dist>0)drive();
    const beforeLift=!d && !contest && cover && dist>0 && [reach(0),reach(1)];
    tick();
    if(pressed && (p.action||p.queue||p.appr)){
      pressed=I.b1=I.b1Down=false;
      I.b1Up=true;
    }else if(!pressed)I.b1Up=false;
    if(!d){
      if(!['layup','shoot','dunk'].includes(p.action))continue;
      I.x=I.z=I.mag=0;I.sprintHeld=false;
      d=p.dunk;
      if(!d){g.sfx.swish=swish;return {...out,other:p.action}}
      Object.assign(out,{clip:p.act.c.n,form:d.form,style:d.style,hand:d.hand,two:d.two});
      if(beforeLift && d.load){
        const h=d.load.near,last=beforeLift[h];
        const [elbow,wrist,palm,roll,bend]=reach(h).map((v,k)=>
          +(hz*(k<3?v.distanceTo(last[k]):v.angleTo(last[k]))).toFixed(2));
        out.lift={elbow,wrist,palm,roll,bend};
      }
    }
    if(p.dunk!==d)break;
    const {P,D}=a.body,B=b.pos,at=j=>V().fromArray(P,3*j);
    const rot=j=>new T.Quaternion().fromArray(D,4*j);
    if(b.holder!==p && release==null)release=i;
    if(release==null){
      const v=V(0,0,1).applyQuaternion(rot(3)),yaw=Math.atan2(v.x,v.z);
      if(last!=null){
        spin+=Math.atan2(Math.sin(yaw-last),Math.cos(yaw-last));
        climb=Math.max(climb,B.distanceTo(prev)*hz);
      }
      last=yaw;prev.copy(B);
      minHead=Math.min(minHead,at(5).distanceTo(B));
      const gaps=[0,1].map(j=>a.handContact(j,[],null,B)-.12);
      empty=Math.max(empty,Math.min(...gaps));
      overlap=Math.min(overlap,...gaps);
      for(const h of [0,1]){
        if(!d.two&&h!==d.hand)continue;
        if(a.fixU>.56)pad=Math.max(pad,gaps[h]);
        const j=h?11:7,sg=h?-1:1;
        const axis=V(sg,0,0).applyQuaternion(rot(j+1)).applyQuaternion(rot(j+2).invert());
        bend=Math.max(bend,Math.abs(Math.atan2(axis.y,axis.x*sg)));
        dev=Math.max(dev,Math.abs(Math.asin(Math.min(1,Math.max(-1,axis.z)))));
      }
    }else if(B.y<3.03 && B.y>2.30 && rim(B)<.225)through=true;
    // Skin the actual arm, wrist and finger vertices against the tilted
    // hoop, without consulting the contact solver's success flags.
    if(P[28]>2.55||P[40]>2.55||release!=null){
      const M=a.body.sk.data,tilt=s*(d.tilt||0),c=Math.cos(tilt),n=Math.sin(tilt);
      const hinge=s*(13.106-.02);
      // Check the dropping ball against the whole body, including
      // the far shoulder, while the shooter is hanging from the rim.
      const falling=release!=null && (i-release)/hz<.32;
      const verts=falling ? releaseMesh : arm;
      for(let step=0;step<verts.length;step++){
        const j=verts[step];
        let x=0,y=0,z=0;
        const px=pos[j*3],py=pos[j*3+1],pz=pos[j*3+2];
        for(let k=j*4;k<j*4+4;k++){
          const l=joints[k]*16,w=weights[k]/255;
          if(!w)continue;
          x+=w*(M[l]*px+M[l+4]*py+M[l+8]*pz+M[l+12]);
          y+=w*(M[l+1]*px+M[l+5]*py+M[l+9]*pz+M[l+13]);
          z+=w*(M[l+2]*px+M[l+6]*py+M[l+10]*pz+M[l+14]);
        }
        if((release==null || falling) && Math.abs(y-B.y)<.12)
          overlap=Math.min(overlap,Math.hypot(x-B.x,y-B.y,z-B.z)-.12);
        if(y<2.65 || step>=arm.length)continue;
        const ax=x-hinge,h=y-3.048,r=Math.hypot(ax*c+h*n+hinge-bx,z);
        steel=Math.min(steel,Math.hypot(r-.2376,h*c-ax*n)-.0095);
        if(y>2.896 && Math.abs(z)<.9145)glass=Math.min(glass,13.106-s*x);
      }
    }
    if(d.releasedGrip&&!p.unhook)break;
    if(release!=null && i-release>=hz*1.25)break;
  }
  g.sfx.swish=swish;
  const points=contest?2*Number(!!S.cd.made):S.score[p.team]-before;
  return {...out,nets,points,release,expected:d?.mk,through,turn:Math.round(spin*deg),
    bend:Math.round(bend*deg),dev:Math.round(dev*deg),head:mm(minHead),speed:+climb.toFixed(2),
    gap:mm(empty),pad:mm(pad),overlap:mm(overlap),rail:mm(steel),glass:mm(glass)};
}"""

# Key, motion, spoken category, number of hands on the finish.
STYLES = {
    'one': ('reach', 'one', 1), 'two': ('power', 'two', 2),
    'tom': ('tom', 'one', 1), 'sideTom': ('sideTom', 'one', 1),
    'twoTom': ('twoTom', 'two', 2), 'clutch': ('clutch', 'one', 1),
    'backOne': ('backOne', 'reverse', 1), 'reverse': ('backTwo', 'reverse', 2),
    'windmill': ('windmill', 'windmill', 1), '360': ('spin', '360', 1),
}
VOICE=['one','two','windmill','360','reverse']
DRIVES=[(78,4.8),(-78,4.8),(76,3.86),(-76,3.86),(45,4.29),(-45,4.29),
        (0,4.76),(0,3.34),(0,4.06),(25,4.35),(17,4.75)]


def check(r, style=None):
    assert 'release' in r and r['expected']==r['through'],r
    assert r['nets']==int(r['through']) and r['points']==2*r['nets'],r
    key=style or next(k for k,v in STYLES.items() if v[0]==r['form'])
    assert STYLES[key]==(r['form'],r['style'],int(r['two'])+1),r
    for choice,announcement in r['menu']:
        assert announcement=='sty.'+str(VOICE.index(STYLES[choice][1])),r
    if r['style']=='reverse':
        assert abs(r['turn'])>=104,r
    if key=='360':
        assert abs(r['turn'])>=300,r
    assert r['bend']<=61 and r['dev']<=23,r
    assert r['head']>=221 and r['rail']>=0 and r['glass']>=0,r
    if 'lift' in r:
        v=r['lift']
        assert v['elbow']<=12 and v['wrist']<=14 and v['palm']<=15,r
        assert v['roll']<=32 and v['bend']<=50,r
    assert r['gap']<=8 and r['pad']<=8 and r['overlap']>=-5,r


async def main():
    os.environ['INIT']=SEED
    rates=list(map(int,os.getenv('DUNK_HZ','60').split(',')))
    mode=os.getenv('DUNK_TEST','both')
    roster=os.getenv('DUNK_ROSTER')
    sides=list(map(int,os.getenv('DUNK_SIDE','1,-1').split(',')))
    slots=list(map(int,os.getenv('DUNK_SLOTS','2,4').split(',')))
    if roster:
        slots.extend(i for i in range(20) if i not in slots)
    view=tuple(map(int,os.getenv('DUNK_VIEW','915,412').split(',')))
    async with G(port=int(os.getenv('PORT',8918)),size=view,
                 q='manual&fast&pr=.65&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000)
        results=[]
        if mode in ('live','both','turn'):
            # Keep the real selector, input, wrist limits and flight.
            drives=[(17,4.75)] if mode=='turn' else DRIVES
            for i in slots:
                model,_,can=await game.ev(SWAP,i)
                try:
                    if not can:
                        continue
                    for hz, (angle,dist), side in product(rates,drives,sides):
                        await game.ev('s=>{resetRandom(s);__g.newGame();__g.S.introT=99}',i+7)
                        r=await game.ev(LIVE+TRACE,[hz,i+7,angle,dist,side])
                        r['angle']=angle
                        assert r['player']==model,r
                        check(r)
                        results.append(r)
                    print(model,Counter(x['form'] for x in results if x['player']==model),flush=True)
                finally:
                    await game.ev(SWAP,i)
            if mode=='turn':
                assert any(x['form']=='spin' for x in results), 'No 360 selected'
            else:
                assert len({x['form'] for x in results})>=4
        if mode=='pressure':
            covers=os.getenv('DUNK_COVER','single,help,wall,plant').split(',')
            bad=[]
            for i in slots:
                model=(await game.ev(SWAP,i))[0]
                try:
                    for hz,side,dist,cover in product(rates,sides,[0,3.94],covers):
                        if not dist and cover=='plant':
                            continue
                        await game.ev('s=>{resetRandom(s);__g.newGame();__g.S.introT=99}',7+i)
                        angle=side*float(os.getenv('DUNK_ANGLE','19'))
                        r=await game.ev(LIVE+TRACE,[hz,i+7,angle,dist,side,cover])
                        print(json.dumps(r),flush=True)
                        results.append(r)
                        assert r['player']==model,r
                        if r['ready'] and cover in ('single','help'):
                            try:
                                check(r)
                            except AssertionError:
                                bad.append(r)
                        elif r.get('other') not in ('layup','shoot'):
                            bad.append(r)
                finally:
                    await game.ev(SWAP,i)
            assert not bad,(len(bad),bad[:2])
            assert results and not game.err,game.err
            return
        if mode in ('contest','both'):
            outcomes=set()
            for hz,style,seed in product(rates,STYLES,[7,12]):
                r=await game.ev(CONTEST+TRACE,[hz,seed,style,4.42,1])
                check(r,style)
                outcomes.add(r['through'])
                results.append(r)
                print(style,hz,seed,r['through'],r['turn'],r['rail'],flush=True)
            assert outcomes=={True,False}
        assert results and not game.err,game.err
        print(len(results),'finishes','max grip gap',max(x['gap'] for x in results),'mm',
              'min rim clearance',min(x['rail'] for x in results),'mm')


if __name__=='__main__':
    asyncio.run(main())
