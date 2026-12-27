"""Joystick and tap regressions, including early releases and delayed gathers.

Use --stationary to exercise double taps for every player, direction and rate.
Use --turn for a back-to-basket shot and the matching short-tap fake.
Use --live-turn for a live shot, a same-tick tap and their commentary.
"""
import asyncio
import sys
from play import G

CASE = r"""([id,kind,hz,sign])=>{
 const g=__g,I=g.inp,t=+(id>=100),team=g.roster[t],j=team.findIndex(p=>p.num===id%100);
 const old=g.roster[0][2],p=team[j],dt=1/hz,sid=p.sid;
 const out={kind,hz,sign,steps:0,changes:0,bounces:0,drift:0,retreat:0,dip:0,rise:0,edge:0};
 const rim=sign*12.725, dist=()=>Math.hypot(rim-p.pos.x,p.pos.z);
 const queued=kind==='queuedTurn'||kind==='queuedFake',fake=kind==='turnFake'||kind==='queuedFake';
 const play=p.A.an.play;
 const turn=queued||fake||kind==='turn', neutral=kind==='still', dunk=kind==='tom'||kind==='two';
 try{
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
   g.roster[0][2]=p;team[j]=old;p.team=0;p.sid=id;
   g.startPractice(false);
   g.S.attack=[sign,-sign];p.A.hand=p.lefty?0:1;
   Object.assign(I,{x:0,z:0,mag:0,b1:false,b1Down:false,b1Up:false,b3:false,b4Down:false,sprintHeld:false});
   g.setPos(p,rim-sign*(turn?4.1:neutral?3.4:9),0,(turn?-sign:sign)*Math.PI/2);
   if(turn)p.post={t:0,dur:1.8,away:0};
   const step=()=>{g.tick(1,dt);g.updateCamera(dt);out.steps++};
   // On a queued tap both clips may start on the same tick. Keep
   // the actual turnaround action even if it is never displayed.
   let started;
   if(queued)p.A.an.play=function(...args){
     const a=play.apply(this,args);
     if(a.name==='t'+id)started=a;
     return a;
   };
   if(queued){
     p.drib=true;p.A.bl.m='drib';p.A.bl.h=p.A.hand;p.A.mode='';p.A.setMode('drib');
     p.A.an.startDrib=1;p.A.an.dribGo=1;p.A.an.want=true;
     for(let i=0;i<hz && !p.A.bl.fly;i++)step();
   }else for(let i=0;i<hz*.6;i++)step();
   if(turn){
     out.back=!!p.post;
     I.b1Down=I.b1=true;
   }else if(!neutral){
     const target={fade:5.6,two:3.4,tom:4.8}[kind]||4.6;
     I.mag=1;I.x=sign;I.sprintHeld=dunk;
     for(let i=0;dist()>target && i<2.5*hz;i++)step();
     if(kind==='fade')I.x=-sign;
     I.b1Down=I.b1=true;
   }else I.b4Down=true;
   g.hud();
   out.hint=document.getElementById('b1t').textContent;
   const pos=p.pos.clone();
   let last=p.A.hand,high=-Infinity,min=Infinity,off=null,bottom=false;
   for(let i=0;i<hz*3;i++){
     if(i===Math.round(hz*(turn && !fake ? .30 : .075))){I.b1=false;I.b1Up=true;I.sprintHeld=false}
     if(i===Math.round(hz*.14)){
       if(kind==='double')I.b1Down=true;
       if(kind==='shoe'||neutral)I.b4Down=true;
     }
     step();
     const an=p.A.an,a=an.act,P=p.A.body.P,bl=p.A.bl;
     if(!i && queued)out.waiting=!!p.queue?.shot && !!p.A.bl.fly;
     if(!P.every(Number.isFinite))throw Error('non-finite joint');
     if(fake && p.action==='fake'){
       if(queued)out.turn=!!started?.fadeAway?.turn;
       out.fake=g.ball.holder===p && !p.released;
       break;
     }
     if(neutral){
       out.drift=Math.max(out.drift,pos.distanceTo(p.pos));
       /* 球在兩格之間落地彈起（30 Hz 常見）時，取樣高度看不到最低點，改看落地事件 */
       if(bl.impact&&bl.impact!==bottom)out.bounces++;
       bottom=bl.impact;
       if(p.A.hand!==last){last=p.A.hand;out.changes++}
       if(p.action==='move'&&(!a?.stationary||p.lastMove!=='cross')||p.post||p.burstT>0){
         throw Error('unwanted drive '+JSON.stringify({id,hz,sign,i,action:p.action,move:p.lastMove,
             clip:a?.name,stationary:a?.stationary,burst:p.burstT,fly:bl.fly,time:bl.T}));
       }
       if(!p.action&&!a&&out.changes>=2)break;
       continue;
     }
     if(a?.fadeAway){
       out.turn=!!a.fadeAway.turn;
       // Measure the rendered skeleton in the basket direction. Backward
       // movement alone used to pass even with vertical shoulders.
       const d=dist()||1, fx=(rim-p.pos.x)/d, fz=-p.pos.z/d;
       const lean=Math.atan2(fx*(2*P[0]-P[21]-P[33])+fz*(2*P[2]-P[23]-P[35]),P[22]+P[34]-2*P[1])*180/Math.PI;
       if(a.air){
         off??=dist();out.retreat=Math.max(out.retreat,dist()-off);
         if(p.released && out.lean==null){
           out.lean=lean;
           out.counter=fx*((P[48]+P[60])*.5-P[0])+fz*((P[50]+P[62])*.5-P[2]);
         }
       }else if(off!=null && p.released){
         if(out.landed==null){
           out.landed=i;out.landingLean=lean;
           // On a turnaround the unweighted toe can be millimetres
           // lower than the support toe as the trailing leg recovers.
           if(turn){
             const h=an.landing?.foot;
             out.planted=(h===0 || h===1) && an.feet[h].lock;
             out.toe=h===1?63:51;
           }else out.toe=P[52]<P[64]?51:63;
           out.plant=[P[out.toe],P[out.toe+2]];out.slide=0;
         }
         if(i-out.landed<=.10*hz){
           out.slide=Math.max(out.slide,Math.hypot(P[out.toe]-out.plant[0],P[out.toe+2]-out.plant[1]));
         }
       }
     }
     if(a?.scoop&&!p.released){
       const y=bl.y-P[10];high=Math.max(high,y);min=Math.min(y,min);
       out.dip=Math.max(out.dip,high-y);
       if(out.dip>.25)out.rise=Math.max(out.rise,y-min);
     }
     if(p.action==='dunk')out.style=p.dunk.two?'two':'tom';
     if(a?.air&&!p.released){
       g.camera.updateMatrixWorld();
       const ring=new g.THREE.Vector3(rim,3.05,0).project(g.camera);
       const ball=g.ball.pos.clone().project(g.camera);
       out.edge=Math.max(out.edge,Math.abs(ring.x),Math.abs(ring.y),Math.abs(ball.x),Math.abs(ball.y));
     }
     if(p.released && g.ball.holder!==p){out.released=true;I.x=I.mag=0;if(!(turn||kind==='fade')||!a?.fadeAway||i-out.landed>=.10*hz)break}
   }
   return out;
 }finally{
   if(queued)p.A.an.play=play;
   team[j]=p;g.roster[0][2]=old;p.team=t;p.sid=sid;
 }
}"""


# Live input is handled later in the tick than practice. A quick press
# can already have ended when the user shot starts, including mid-dribble.
LIVE_TURN = r"""([hz,mode])=>{
 const g=__g,I=g.inp,p=g.teams[0][0],s=g.S.attack[0],dt=1/hz;
 const fake=mode==='tap'||mode==='queued',calls=[];
 const queue=g.CA.q,push=queue.push,random=Math.random;
 try{
   g.setPos(p,s*(12.725-4.1),0,-s*Math.PI/2);
   p.post={t:0,dur:1.8,away:0};
   p.vel.set(0,0,0);p.fakeT=-9;p.released=false;
   if(mode==='queued'){
     p.drib=true;p.A.bl.m='drib';p.A.bl.h=p.A.hand;p.A.mode='';p.A.setMode('drib');
     p.A.an.startDrib=1;p.A.an.dribGo=1;p.A.an.want=true;
     for(let i=0;i<hz && !p.A.bl.fly;i++)g.tick(1,dt);
   }
   // Observe requests, not audio playback which may wait for another voice.
   Math.random=()=>.5;
   queue.push=function(entry){
     if(entry.o?.p===p && ['up2:p','up3:p'].includes(entry.list[0]))
       calls.push([entry.list[0],p.act.done.has('off'),p.act.done.has('rel')]);
     return push.call(this,entry);
   };
   I.b1Down=true;I.b1Up=fake;I.b1=!fake;
   g.tick(1,dt);
   const waiting=!!p.queue?.shot;
   // Emulate a clip without take-off. Such clips have no airborne
   // fade controller, which requires both a take-off and a landing.
   if(mode==='noOff'){delete p.act.ev.off;p.act.fadeAway=null}
   for(let i=0;i<hz*2 && p.action!=='fake' && !p.released;i++)g.tick(1,dt);
   return {calls,waiting,fake:p.action==='fake' && g.ball.holder===p,released:p.released};
 }finally{
   Math.random=random;queue.push=push;
   I.b1=I.b1Up=I.b1Down=false;
 }
}"""


async def check_live_turn(game):
    from passing import START, SETUP
    assert (await game.ev(START))[0]=='live'
    for hz in (30,60,120):
        for mode in ('tap','queued','hold','noOff'):
            await game.ev(SETUP,'key')
            r=await game.ev(LIVE_TURN,[hz,mode])
            assert r['waiting']==(mode=='queued'), (hz,mode,r)
            if mode in ('tap','queued'):
                assert r['fake'] and not r['released'] and not r['calls'], (hz,mode,r)
            else:
                assert r['released'] and r['calls']==[['up2:p',mode=='hold',mode=='noOff']], (hz,mode,r)
    assert not game.err,game.err
    print('Live turn taps, queued taps and shot calls passed at 30/60/120 Hz')


def stationary_ok(result):
    return result['changes'] == result['bounces'] == 2 and result['drift'] < .16


async def check_stationary(game, roster):
    assert len(set(roster)) == 20
    for hz in (240, 30, 60, 120, 90, 144, 165):
        drift = 0
        for sign in (-1, 1):
            for sid in roster:
                result = await game.ev(CASE, [sid, 'still', hz, sign])
                assert stationary_ok(result), (sid, result)
                drift = max(drift, result['drift'])
        print(hz, 'Hz, both baskets, max drift (m)', round(drift, 5), flush=True)
    assert not game.err, game.err


def fade_ok(r):
    pose = (r.get('back') and r.get('turn') and r.get('planted')) if r['kind']=='turn' else r.get('hint')=='後仰'
    return (r.get('released') and pose and r['edge']<.98 and
            .40<r['retreat']<.65 and 12<r.get('lean',0)<26 and r['counter']>.04 and
            abs(r.get('landingLean',90))<9 and r['slide']<.035)


async def main():
    async with G(port=8498, q='manual&norender&fast&botinput&seed=92', size=(844, 390)) as game:
        roster = await game.ev("()=>__g.roster.flat().map(p=>p.num+100*p.team)")
        if sys.argv[1:] == ['--live-turn']:
            await check_live_turn(game)
            return
        if sys.argv[1:] in (['--fade'], ['--turn']):
            kind=sys.argv[1][2:]
            assert len(set(roster))==20
            for hz in (30,60,120):
                rows=[await game.ev(CASE,[sid,kind,hz,sign]) for sign in (1,-1) for sid in roster]
                if kind=='turn':
                    for sign in (1,-1):
                        for sid in roster:
                            tap=await game.ev(CASE,[sid,'turnFake',hz,sign])
                            assert tap.get('back') and tap.get('turn') and tap.get('fake'), (sid,tap)
                            early=await game.ev(CASE,[sid,'queuedFake',hz,sign])
                            assert early.get('back') and early.get('waiting') and early.get('turn') and early.get('fake'), (sid,early)
                            held=await game.ev(CASE,[sid,'queuedTurn',hz,sign])
                            assert held.get('back') and held.get('waiting') and held.get('turn') and held.get('released'), (sid,held)
                bad=[r for r in rows if not fade_ok(r)]
                print(hz,'Hz',len(rows),kind,[(k,round(min(r[k] for r in rows),3),
                      round(max(r[k] for r in rows),3)) for k in ('lean','counter','retreat','slide')],flush=True)
                assert not bad,bad
            assert not game.err,game.err
            return
        if sys.argv[1:] == ['--stationary']:
            await check_stationary(game, roster)
            return
        failures = []
        for index, sid in enumerate([int(x) for x in sys.argv[1:]] or roster):
            cases = []
            for kind in ('still', 'fade', 'double', 'shoe', 'tom', 'two'):
                hz = [60, 30, 120, 240][index % 4] if kind == 'still' else 60
                s = await game.ev(CASE, [sid, kind, hz, -1 if index % 2 else 1])
                ok = s.get('released') and s['edge'] < .98
                if kind == 'still':
                    ok = stationary_ok(s)
                elif kind == 'fade':
                    ok = ok and s['retreat'] > .45 and fade_ok(s)
                elif kind in ('double', 'shoe'):
                    ok = ok and s['dip'] > .25 and s['rise'] > .28
                else:
                    ok = ok and s.get('style') == kind and s['hint'] == '灌籃'
                if not ok:
                    failures.append((sid, s))
                cases.append(s)
            print(sid, [round(v, 3) for v in (cases[0]['drift'], cases[1]['retreat'],
                  cases[2]['dip'], cases[3]['dip'], max(c['edge'] for c in cases))],
                  [item for i, item in failures if i == sid], flush=True)
        assert not game.err and not failures, (game.err, failures)

if __name__ == '__main__':
    asyncio.run(main())
