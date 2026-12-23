# 終結動作（上籃、灌籃、籃下出手）拿球的手對不對：20 人 × 每種動作，從收球到出手逐格量
#   合掌＝兩隻手掌貼在一起（<14 公分）球卻不在中間；離球＝該握球的手離球面 >6 公分；插球＝手掌插進球裡 >3.5 公分
# handsfin.py [代號,…] [背號,…|all] [按下距離=4.3]
from play import *
import collections
GO = open(os.path.dirname(os.path.abspath(__file__)) + '/finfilm.py').read().split("GO = r'''")[1].split("'''")[0]
RUN = r'''()=>{const g=__g,p=P,A=p.A,bl=A.bl,BR=.12,a=new Float32Array(3),b=new Float32Array(3),out={n:0,pray:0,off:0,ins:0,minpp:9,w:[],name:null,rel:false,one:0,two:0};const f2=x=>+(+x).toFixed(2);
 for(let i=0;i<260;i++){g.tick(1);const an=A.an,act=an.act;if(!out.name&&act)out.name=act.name;if(p.released){out.rel=true;break;}if(!act&&i>20)break;if(g.ball.holder!==p||!bl.on||bl.fly)continue;A.palm(0,a);A.palm(1,b);
  const d0=Math.hypot(a[0]-bl.x,a[1]-bl.y,a[2]-bl.z)-BR,d1=Math.hypot(b[0]-bl.x,b[1]-bl.y,b[2]-bl.z)-BR,pp=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]),w0=A.gw[0],w1=A.gw[1],f=act?f2(an.f-act.c.s):-1;out.n++;
  const both=d0<.05&&d1<.05;if(both)out.two++;else out.one++;if(both)out.minpp=Math.min(out.minpp,pp);
  const cs=((a[0]-bl.x)*(b[0]-bl.x)+(a[1]-bl.y)*(b[1]-bl.y)+(a[2]-bl.z)*(b[2]-bl.z))/((d0+BR)*(d1+BR)||1);
  let bad=null;if(pp<.14&&Math.min(d0,d1)<.06)bad='合掌';else if(both&&cs>.5)bad='同側';else if((w0>.7&&d0>.06)||(w1>.7&&d1>.06))bad='離球';else if(Math.min(d0,d1)<-.035)bad='插球';
  if(bad){out[bad==='合掌'||bad==='同側'?'pray':bad==='離球'?'off':'ins']++;if(out.w.length<3)out.w.push([bad,f,f2(pp),f2(d0),f2(d1),f2(w0),f2(w1),bl.m,f2(cs)]);}}
 return out;}'''
async def main():
    a = sys.argv; tags = (a[1] if len(a) > 1 else 'lA,lB,lC,lR,lF,lP,dD,dE,dP,dS').split(','); PD = float(a[3]) if len(a) > 3 else 4.3
    async with G(port=8361, q='manual&fast&pr=.3&norender&botinput', size=(400, 240)) as g:
        sids = await g.ev('[...__g.roster[0],...__g.roster[1]].map(p=>p.num+p.team*100)'); nums = sids if len(a) < 3 or a[2] == 'all' else [int(x) for x in a[2].split(',')]; tot = collections.Counter(); rows = []
        for tag in tags:
            for n in (nums if not tag.startswith('g') and not tag.startswith('lu') else nums[:1]):
                if not await g.ev('([t,n])=>!!(__g.db.by[t+n]||__g.db.by[t])', [tag, n]): continue
                r0 = await g.ev(GO, [n, tag, PD, 1, .8]); r = await g.ev(RUN); bad = r['pray'] + r['off'] + r['ins']; tot['n'] += r['n']; tot['pray'] += r['pray']; tot['off'] += r['off']; tot['ins'] += r['ins']; tot['runs'] += 1; tot['badruns'] += bad > 2
                rows.append((bad, f"{tag}{n:<4} {str(r0[0]):6} {str(r['name']):8} 格{r['n']:3} 兩手{r['two']:3} 單手{r['one']:3} 合掌/同側{r['pray']:3} 離球{r['off']:3} 插球{r['ins']:3} 兩掌最近{r['minpp']:.2f} {'出手' if r['rel'] else '沒出手'} {r['w'][:2]}"))
        for bad, s in sorted(rows, key=lambda x: -x[0])[:40]: print(s)
        print('總計', dict(tot), f"合掌/同側 {tot['pray']/max(1,tot['n']):.1%}  離球 {tot['off']/max(1,tot['n']):.1%}  插球 {tot['ins']/max(1,tot['n']):.1%}")
asyncio.run(main())
