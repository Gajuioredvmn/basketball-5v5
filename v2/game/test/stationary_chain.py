"""Practice at either basket. Exercise actual shoe taps, not AI move requests."""
import asyncio
from play import G

CHAIN = r"""([id,sign,hz,count,period])=>{
 const g=__g,t=+(id>=100),team=g.roster[t],j=team.findIndex(p=>p.num===id%100);
 const original=g.roster[0][2],p=team[j],sid=p.sid,b=p.A.body,dt=1/hz;
 const btn=document.getElementById('b3');
 const pointer=type=>btn.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:29}));
 const {position,skinWeight,skinIndex}=b.c.geo0.attributes;
 const P=position.array,J=skinIndex.array,W=skinWeight.array,legs=[];
 for(let i=0;i<position.count;i++)if(J[i*4]>=14&&J[i*4]<=21)legs.push(i);

 // Compare against the posed player, including the shorts, before any
 // ball avoidance in the material. No assumption about clip mirroring.
 function clearance(ball){
   const M=b.sk.data;
   let nearest=1;
   for(const k of legs){
     let x=0,y=0,z=0,w=0;
     const ax=P[k*3],ay=P[k*3+1],az=P[k*3+2];
     for(let l=k*4;l<k*4+4;l++){
       if(!W[l])continue;
       const o=J[l]*16;
       x+=W[l]*(ax*M[o]+ay*M[o+4]+az*M[o+8]+M[o+12]);
       y+=W[l]*(ax*M[o+1]+ay*M[o+5]+az*M[o+9]+M[o+13]);
       z+=W[l]*(ax*M[o+2]+ay*M[o+6]+az*M[o+10]+M[o+14]);
       w+=W[l];
     }
     nearest=Math.min(nearest,(x/w-ball.x)**2+(y/w-ball.y)**2+(z/w-ball.z)**2);
   }
   return Math.sqrt(nearest)-.12;
 }
 try{
   g.roster[0][2]=p;team[j]=original;p.team=0;p.sid=id;
   g.startPractice(false);
   g.S.attack=[sign,-sign];p.A.hand=p.lefty?0:1;
   g.setPos(p,sign*3.2,0,sign*Math.PI/2);
   g.tick(Math.round(hz*.6),dt);
   const pos=p.pos.clone(),beats=[];
   let last=p.A.hand,taps=0,release=-1,changes=0,drift=0,gap=1,prior,lead;
   for(let i=0;i<hz*(count*.78+1);i++){
     if(taps<count && i>=Math.round(hz*period*taps)){
       pointer('pointerdown');release=i+Math.max(1,Math.round(hz*.06));taps++;
     }
     if(i===release)pointer('pointerup');
     g.tick(1,dt);
     const A=p.A.an.act,F=b.P,bl=p.A.bl;
     if(!F.every(Number.isFinite)||!b.D.every(Number.isFinite))throw Error('invalid pose');
     if(p.burstT>0 || p.post || (A && !A.stationary))throw Error('unexpected drive');
     if(A){
       if(prior!==A){
         prior=A;
         lead={hand:p.A.hand,front:0,inside:0};beats.push(lead);
       }
       if(bl.fly && bl.up && !lead.front){
         const sn=Math.sin(p.facing),cs=Math.cos(p.facing);
         // The receiving foot leads. The bounce passes between both ankles.
         lead.front=(sn*(F[48]-F[60])+cs*(F[50]-F[62]))*(lead.hand?1:-1);
         lead.inside=Math.min(cs*(F[48]-bl.x)-sn*(F[50]-bl.z),
                              cs*(bl.x-F[60])-sn*(bl.z-F[62]));
       }
       gap=Math.min(gap,clearance(bl));
     }
     drift=Math.max(drift,pos.distanceTo(p.pos));
     if(p.A.hand!==last){changes++;last=p.A.hand}
     if(!p.action&&!p.queue&&!p.pre&&!A&&!p.mv&&taps===count&&i>=release){
       return {id,sign,hz,drift,beats,changes,gap};
     }
   }
   throw Error('did not finish '+id);
 }finally{
   pointer('pointerup');
   team[j]=p;g.roster[0][2]=original;p.team=t;p.sid=sid;
 }
}"""

# Keyboard hold repeats only while the same player still controls the ball.
KEYS = r"""([key,mode])=>{
 const g=__g;
 g.startPractice(false);
 const p=g.ctrl;
 g.setPos(p,3,0,Math.PI/2);
 g.tick(36);
 const event=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
 let last,starts=[],shot=false;
 for(let i=0;i<212;i++){
   if(i===0||((i===7||i===15)&&mode!=='hold'))event('keydown',key);
   if((mode==='hold'&&i===123)||(mode!=='hold'&&[2,9,17].includes(i)))event('keyup',key);
   if(mode==='move'&&i===19)event('keydown','KeyD');
   if(mode==='move'&&i===98)event('keyup','KeyD');
   if(mode==='shot'&&i===19)event('keydown','Space');
   if(mode==='shot'&&i===51)event('keyup','Space');
   g.tick(1);
   const a=p.A.an.act;
   if(p.action==='shoot')shot=true;
   if(a?.stationary&&a!==last){starts.push([i,p.A.hand]);last=a;}
   if(mode==='shot'&&shot&&i>52)break;
 }
 return {key,mode,starts,shot,post:!!p.post,active:!!p.A.an.act?.stationary};
}"""

async def main():
    async with G(port=8859, q='manual&fast&pr=.5&norender&seed=92',size=(844,390)) as game:
        ids=await game.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
        assert len(set(ids))==20
        results=[]
        for sign in (1,-1):
            for sid in ids:
                r=await game.ev(CHAIN,[sid,sign,60,6,.45])
                print(sid,sign,r['changes'],round(r['drift'],4),round(r['gap'],4),flush=True)
                results.append(r)
        for r in results:
            beats=r['beats']
            assert len(beats)==r['changes']==6 and r['drift']<.16 and r['gap']>=0, r
            assert all(v['front']>.3 and v['inside']>.16 for v in beats),r
            assert all(a['hand']!=b['hand'] for a,b in zip(beats,beats[1:])),r
        for mode,count in [('taps',3),('hold',4),('move',1),('shot',1)]:
            for key in ('KeyI','KeyQ'):
                r=await game.ev(KEYS,[key,mode])
                assert len(r['starts'])==count and not r['post'] and not r['active'],r
                assert r['shot']==(mode=='shot'),r
        print('240 alternating steps and keyboard transitions passed')
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
