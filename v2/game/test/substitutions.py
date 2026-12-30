"""A change of lineup is atomic to the camera, pass targets and human controls.

Exercise the actual dead-ball and free-throw updates, including a live
baseline restart, one queued change, exhausted starters and six fouls.
"""
import asyncio
import json
import os
from itertools import product

from receive_low import START, G, SEED


CHECK = r"""([s,hz,idx,mode])=>{
 const g=__g,S=g.S,b=g.ball,dt=1/hz,d=g.teams[0],a=g.teams[1],r=g.roster[0];
 const {HX,HZ}=g;
 const live=mode==='made'||mode==='autoMade';
 const n=mode==='three'?3:mode==='pair'||mode==='ftFoul'?2:mode==='shooter'||mode==='one'?1:0;
 const out=d[idx],fresh=r[9-idx],sh=mode==='shooter'?out:d[(idx+1)%5];
 const order=!['auto','autoMade','fouled','ftFoul'].includes(mode);
 const forced=mode==='fouled'||mode==='ftFoul';
 const team=d.slice();
 g.ctrl=out;
 if(b.holder)b.holder.A.drop();
 Object.assign(S,{poss:1,fc:false,attack:[s,-s],mode:'game',phase:'dead',clock:110,
   shotClock:24,timer:.001,pendingFT:null,ft:null,ib:null,rb:null,trans:null,back:null,
   pendingEnd:false,highlight:null,runClock:false,autoSub:!forced && mode!=='manual',
   subQueue:order?[[out,fresh]]:[],run:[0,0],defense:['man','man'],
   next:n?{ft:true,n,shooter:sh}:{team:1,kind:live?'baseline':'side',x:s*(live?HX+.45:4),z:live?1.9:HZ+.45,live}});
 Object.assign(b,{holder:null,state:'dead',pass:null,shot:null,missed:false});
 b.pos.set(s*12.72,.25,.22);b.vel.set(0,0,.4);
 for(const t of [d,a])for(const [i,p] of t.entries()){
   p.sta=t===d?.23:1;
   if(p.A.an.act)p.A.an.endAct();
   Object.assign(p,{jy:0,action:null,appr:null,post:null,queue:null,fallen:false,drib:false,ftSpot:null});
   g.setPos(p,(4+i*1.8+(t===a?1:0))*s,(-5+i*2.45)*s,t===d?s*1.57:-s*1.57);
 }
 if(forced)out.st.pf=6;
 const seen=p=>Math.abs(p.pos.x)<HX && Math.abs(p.pos.z)<HZ;
 const rendered=p=>{const v=p.A.body.P;return Math.abs(v[0])<HX && Math.abs(v[2])<HZ};
 const snapshots=[];
 function check(expected,queued){
   const changes=team.filter(p=>!p.onCourt);
   const errors=[];
   if(changes.length!==expected)errors.push('changed '+changes.length+' starters');
   if(S.subQueue.length!==queued)errors.push('queue');
   if(n && S.ft?.shooter!==sh)errors.push('shooter');
   if(expected && order && (g.teams[0][idx]!==fresh || out.onCourt))errors.push('wrong slot');
   if(forced && out.onCourt)errors.push('six fouls');
   if(changes.some(p=>seen(p)||rendered(p)))errors.push('outgoing still visible');
   if(g.ctrl && !g.ctrl.onCourt)errors.push('stale control');
   snapshots.push({phase:S.phase,k:S.ft?.k,count:changes.length,queued:S.subQueue.length,errors});
 }
 let bad=0,peak=0,meshPeak=0;
 const tick=()=>{
   g.tick(1,dt);
   for(let t=0;t<2;t++){
     const squad=g.teams[t],uniforms=g.roster[t];
     const active=uniforms.filter(seen).length,drawn=uniforms.filter(rendered).length;
     peak=Math.max(peak,active);meshPeak=Math.max(meshPeak,drawn);
     if(squad.length!==5 || new Set(squad).size!==5 || squad.some((p,k)=>!p.onCourt||p.idx!==k) ||
        uniforms.filter(p=>p.onCourt).length!==5 || active>5 || drawn>5)bad++;
   }
 };
 tick();
 const awaitLast=order && (n>1 || live || mode==='shooter');
 check(live||awaitLast?0:1,awaitLast?1:0);
 // The last attempt is live. A replacement may report before the last
 // shot, never before an earlier one. Preserve the actual shooter.
 if(n>1 && S.ft)for(let k=0;k<n-1;k++){
   Object.assign(S.ft,{got:false,b:null,t:.702,k,stage:'between'});
   tick();
   const permitted=k===n-2;
   check(forced||permitted?1:0,order&&!permitted?1:0);
 }
 if(mode==='manual'||mode==='autoMade'||mode==='pair'){
   for(let i=0;i<Math.ceil(hz*1.45);i++)tick();
 }
 return {s,hz,idx,mode,out:out.model,fresh:fresh.model,snapshots,bad,peak,meshPeak};
}"""


async def main():
    os.environ['INIT'] = SEED
    modes = os.getenv('SUB_CASES','manual,made,auto,autoMade,fouled,one,shooter,pair,three,ftFoul').split(',')
    errors = []
    async with G(port=8956, q='manual&fast&pr=.45&botinput&norender&seed=7', size=(844,390)) as game:
        assert (await game.ev(START))[0] == 'live'
        await game.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=180000)
        for s,hz in product((1,-1),map(int,os.getenv('SUB_HZ','30,120').split(','))):
            for i,mode in enumerate(modes):
                await game.ev('()=>{resetRandom();__g.newGame();__g.S.introT=99;__g.tick(12)}')
                row = await game.ev(CHECK,[s,hz,(i*s)%5,mode])
                print(json.dumps(row),flush=True)
                if row['bad'] or any(f['errors'] for f in row['snapshots']):
                    errors.append(row)
        assert not game.err,game.err
    assert not errors,(len(errors),errors[:3])


if __name__=='__main__':
    asyncio.run(main())
