# 統計隊友幫忙：擋拆、無球掩護、空中接力、違例   python3 plays.py [秒數] [場數]
from play import *
JS = '''(T)=>{const g=__g,S=g.S,o={set:0,hold:0,used:0,roll:0,pop:0,off:0,offrun:0,offshow:0,lob:0,oopDunk:0,switched:0,sig:0,dunk:0,live:0};let pc=[null,null],ps=['',''],po=[null,null],pos=['',''],pl=null;const sg=new Set();window.__cast=window.__cast||[];const V={};
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='live')o.live++;for(const t of [0,1]){const c=S.screen[t];if(c!==pc[t]){if(c)o.set++;pc[t]=c;ps[t]='';}if(c&&c.stage!==ps[t]){if(ps[t]!==''||c.stage!=='set')o[c.stage]=(o[c.stage]||0)+1;if((c.stage==='roll'||c.stage==='pop')&&c.used)o.used++;ps[t]=c.stage;}const f=S.off&&S.off[t];if(f!==po[t]){if(f)o.off++;po[t]=f;pos[t]='';}if(f&&f.stage!==pos[t]){if(f.stage!=='set')o['off'+f.stage]++;pos[t]=f.stage;}}
 const b=g.ball;if(b.pass!==pl){if(b.pass&&b.pass.lob)o.lob++;pl=b.pass;}for(const p of g.players){const a=p.A.an.act;if(a&&!sg.has(a)){sg.add(a);if(sg.size>200)sg.clear(),sg.add(a);if(p.action==='dunkcatch')o.oopDunk++;if(p.action==='dunk')o.dunk++;}}}
 for(const c of window.__cast)if(/^v|^out|^f/.test(c[2])){const k=c[2].split(/[.:]/)[0];V[k]=(V[k]||0)+1;}o.live=(o.live/60).toFixed(0);return [o,V,(window.__wd||[]).length,S.score];}'''
async def one(i, T):
    async with G(port=8170 + i, q='auto&manual&fast&pr=.5&norender&q=180', size=(400, 240)) as g:
        await g.ev('window.__cast=[]'); return await g.ev(JS, T)
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 600; n = int(sys.argv[2]) if len(sys.argv) > 2 else 2
    for r in await asyncio.gather(*[one(i, T) for i in range(n)]): print(r)
asyncio.run(main())
