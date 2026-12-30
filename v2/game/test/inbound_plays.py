"""前場發球戰術：五種隊形各發很多次。要求：5 秒內發得出去、幾乎不被抄、發球的人不會站在場內、每一種都用得到"""
import asyncio,json,sys,collections,os
from receive_low import SEED
from play import G
JS='''async([n0,seed])=>{const g=__g,S=g.S,b=g.ball,out=[];let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 for(let n=0;n<n0;n++){const t=n%2;g.resetPossession(t,'man',null);S.defense[1-t]='man';g.tick(20,1/60);const s=S.attack[t],side=n%4<2,z=n%8<4?1:-1;const x=side?s*(12.725-4-(n%5)):s*(g.HX+.45),zz=side?z*(g.HZ+.45):z*3.4;
  g.deadBall({team:t,kind:side?'side':'baseline',x,z:zz},.3);let R={n:n+seed-77,t,side,play:null,T:0,got:null,cd:null,res:'',sec:0,rethrows:[]},prev=null,A=R;
  for(let f=0;f<1500;f++){S.defense[1-t]='man';g.tick(1,1/60);const ib=S.ib;
   if(ib && ib.team===t){
     // A deflection out of bounds can change the baseline throw into
     // a sideline throw. Check each throw's own clock, feet and grip.
     if(ib!==prev){
       if(prev){A={T:0};R.rethrows.push(A)}
       else if(ib.inward.x!==(side?0:-s)||ib.inward.z!==(side?-z:0))
         throw Error('unexpected first inbound spot '+R.n);
       prev=ib;
     }
     if(ib.play)A.play=ib.play.id;
     if(ib.step==='wait'&&ib.at)A.T+=1/60;
   }
   if(ib && ib.team===t && ib.step==='passed'){
     const h=ib.thrower,a=h.A;
     if(!A.kind){
       A.to=ib.play&&ib.play.slot.get(b.pass?b.pass.to:ib.receiver);
       A.kind=h.passKind;
       A.clip=a.an.act?.name;
       if(a.an.act?.stroke?.one!==false)throw Error('single hand or no stroke '+[h.model,A.kind,A.clip]);
     }
     if(b.holder===h){
       const P=a.body.P;
       for(const k of [48,51,60,63])if(P[k+1]<(k===48||k===60?.118:.07)){
         const line=ib.inward.x?-ib.inward.x*P[k]-g.HX:-ib.inward.z*P[k+2]-g.HZ;
         A.plant=Math.min(A.plant??10,line);
       }
       const dx=ib.receiver.pos.x-h.pos.x,dz=ib.receiver.pos.z-h.pos.z;
       A.facing=(dx*Math.sin(h.facing)+dz*Math.cos(h.facing))/Math.hypot(dx,dz);
       A.pads=[0,1].map(j=>Math.round((a.handContact(j,[],null,b.pos)-.12)*1000));
     }
     if(b.state==='pass'&&!A.sent)A.sent=b.pass.kind;
   }
   if(S.phase==='live'){if(b.holder){R.got=b.holder.team===t;const h=b.holder;R.cd=Math.min(...g.teams[1-t].map(q=>Math.hypot(q.pos.x-h.pos.x,q.pos.z-h.pos.z)));R.d=Math.hypot(h.pos.x-s*12.725,h.pos.z);R.res=R.got?'ok':'opponent';R.holder=h.model;break}}
   if(S.poss!==t&&f>60){R.res='turn';break}}
  out.push(R)}return out}'''
async def main():
    os.environ.setdefault('INIT',SEED)
    n=int(sys.argv[1]) if len(sys.argv)>1 else 80
    # Also replay the phone baseline where the thrower coasted back
    # over the arrival tolerance while the five-second count ran.
    phone=os.getenv('INBOUND_PHONE')=='1'
    batch=8 if phone else 20
    size=(844,390) if phone else (520,300)
    async with G(9188,size,'auto&manual&fast&pr=.3&norender&q=900&seed=7') as g:
        await g.ev("()=>{__g.tick(60,1/60)}"); await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)')
        A=[]
        for i in range(0,n,batch): A+=await g.ev(JS,[min(batch,n-i),77+i])
        by=collections.defaultdict(list)
        for x in A: by[x['play']].append(x)
        for k,v in by.items(): 
            ok=[x for x in v if x['got']]; print(k,len(v),'次 發成功',len(ok),'平均',round(sum(x['T'] for x in v)/len(v),1),'秒 接球時防守',round(sum(x['cd'] for x in ok)/max(1,len(ok)),1),'公尺 離框',round(sum(x['d'] for x in ok)/max(1,len(ok)),1),collections.Counter(x.get('to') for x in v))
        clips={'passC':'ps2','passB':'ps3','passO':'gps1'}
        print('傳法',collections.Counter(x.get('sent') for x in A))
        attempts=[v for x in A for v in (x,*x['rethrows'])]
        print('逐次檢查',len(attempts),'次發球，其中重發',len(attempts)-len(A))
        for x in A:
            if not x['got']: print('發球未接到',x)
        for x in attempts:
            assert x.get('kind') in clips and x['clip']==clips[x['kind']],x
            assert x.get('sent')==x['kind'] and x['T']<=5,x
            assert x['facing']>.5 and x.get('plant',1)>0,x
            assert max(map(abs,x['pads']))<=20,x
        good=sum(1 for x in A if x['got']); assert not g.err,g.err[:3]
        assert good>=len(A)*.9,(good,len(A),[x for x in A if not x['got']][:4]); print('通過',good,'/',len(A))
asyncio.run(main())
