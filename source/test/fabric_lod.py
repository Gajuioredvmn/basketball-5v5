"""顯示最精細的模型時，球衣一定要整件算過。

fabric_lod.py [比賽秒數=120] [畫面=1200x540]
比賽中只算輕量模型用到的布料點。換成精細模型的那一格如果還沒整件算過，其餘的點停在舊位置，下襬會像被撕破。
"""
import sys, asyncio
from play import G
JS = r"""([seed,secs])=>{const g=__g,S=g.S,R=g.renderer;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};R.render=()=>{};
 const all=[...g.roster[0],...g.roster[1]].filter(p=>p.A);const last=new Map(),out={},ex=[];let fr=0;
 for(const p of all){const b=p.A.body;if(!b.cloth)continue;const o=b.updateFabric;b.updateFabric=function(dt,ball,up,d=2){last.set(b,d);return o.call(this,dt,ball,up,d)}}
 for(let i=0;i<60*secs;i++){if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;g.tick(1);if(g.CIN.p&&i%2)g.cineStep(1/60);g.render(1/60);fr++;
  for(const p of all){const b=p.A.body;if(!b.cloth||!b.cloth.active||!b.m0.visible||!b.group.visible||b.seen===false)continue;const k=(g.CIN.p?'灌籃特寫':g.CU.p?'特寫':S.phase)+(last.get(b)===0||!last.has(b)?' 沒算到':' 正常');out[k]=(out[k]||0)+1;if(k.endsWith('沒算到')&&ex.length<6)ex.push([i,k,p.num,b.near,b.fine])}}
 return [fr,out,ex]}"""


async def main():
    secs = int(sys.argv[1]) if len(sys.argv) > 1 else 120; w, h = (int(x) for x in (sys.argv[2] if len(sys.argv) > 2 else '1200x540').split('x'))
    async with G(port=8879, q='auto&manual&fast&pr=2&norender', size=(w, h)) as g:
        n, out, ex = await g.ev(JS, [5, secs]); bad = sum(v for k, v in out.items() if k.endswith('沒算到')); ok = sum(out.values()) - bad
        print(f'{w}×{h}｜{n} 格｜精細模型顯示 {ok + bad} 人次，球衣沒整件算過 {bad} 人次', ex); print(out)
        assert not g.err and not bad, (bad, g.err)


if __name__ == '__main__': asyncio.run(main())
