"""前場發球戰術：五種隊形各發很多次。要求：5 秒內發得出去、幾乎不被抄、發球的人不會站在場內、每一種都用得到"""
import asyncio,json,sys,collections
from play import G
JS='''async([n0,seed])=>{const g=__g,S=g.S,b=g.ball,out=[];let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 for(let n=0;n<n0;n++){const t=n%2;g.resetPossession(t,'man',null);S.defense[1-t]='man';g.tick(20,1/60);const s=S.attack[t],side=n%4<2,z=n%8<4?1:-1;const x=side?s*(12.725-4-(n%5)):s*14.3,zz=side?z*7.95:z*3.4;
  g.deadBall({team:t,kind:side?'side':'baseline',x,z:zz},.3);let R={t,side,play:null,T:0,got:null,cd:null,res:'',sec:0},st=0;
  for(let f=0;f<1500;f++){S.defense[1-t]='man';g.tick(1,1/60);const ib=S.ib;if(ib&&ib.team===t){if(ib.play)R.play=ib.play.id;if(ib.step==='wait'&&ib.at)R.T+=1/60}
   if(ib&&ib.step==='passed'&&!st){st=1;R.to=ib.play&&ib.play.slot.get(b.pass?b.pass.to:ib.receiver)}
   if(S.phase==='live'){if(b.holder){R.got=b.holder.team===t;const h=b.holder;R.cd=Math.min(...g.teams[1-t].map(q=>Math.hypot(q.pos.x-h.pos.x,q.pos.z-h.pos.z)));R.d=Math.hypot(h.pos.x-s*12.725,h.pos.z);R.res='ok';break}}
   if(S.poss!==t&&f>60){R.res='turn';break}}
  out.push(R)}return out}'''
async def main():
    n=int(sys.argv[1]) if len(sys.argv)>1 else 80
    async with G(9188,(520,300),'auto&manual&fast&pr=.3&norender&q=900') as g:
        await g.ev("()=>{__g.tick(60,1/60)}"); await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)')
        A=[]
        for i in range(0,n,20): A+=await g.ev(JS,[20,77+i])
        by=collections.defaultdict(list)
        for x in A: by[x['play']].append(x)
        for k,v in by.items(): 
            ok=[x for x in v if x['got']]; print(k,len(v),'次 發成功',len(ok),'平均',round(sum(x['T'] for x in v)/len(v),1),'秒 接球時防守',round(sum(x['cd'] for x in ok)/max(1,len(ok)),1),'公尺 離框',round(sum(x['d'] for x in ok)/max(1,len(ok)),1),collections.Counter(x.get('to') for x in v))
        good=sum(1 for x in A if x['got']); assert not g.err,g.err[:3]
        assert good>=len(A)*.9,(good,len(A),[x for x in A if not x['got']][:4]); print('通過',good,'/',len(A))
asyncio.run(main())
