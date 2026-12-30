"""Use the actual HUD, including touch down/up between simulation ticks."""
import asyncio
import json
import os
from lib import serve, browser, async_playwright
from receive_low import SEED

PREPARE="""([hz,seed,offset])=>{
 const g=__g,S=g.S,I=g.inp;
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/hz)}
 resetRandom(seed);g.newGame();S.introT=99;
 let n=-1;
 for(let k=0;k<10*hz;k++){
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/hz)}
   g.tick(1,1/hz);
   if(S.phase==='tipoff'&&S.tip.tossed){
     if(++n<hz*offset-.0001)continue;
     g.hud();
     const el=document.getElementById('b1'),text=document.getElementById('b1t').textContent;
     const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
     return {text,x,y,hit:el.contains(document.elementFromPoint(x,y)),ctrl:g.ctrl?.idx,
         blank:S.poss===-1&&[0,1].every(t=>document.getElementById('poss'+t).style.visibility==='hidden'),
         before:I.b1Down,y0:g.ball.pos.y,n};
   }
 }
 throw Error('did not toss');
}"""
RESOLVE="""hz=>{
 const g=__g,S=g.S,I=g.inp,b=g.ball;
 let jumped=false,cm,win,loose,got=null,press=I.b1Down;
 for(let i=0;i<3*hz;i++){
   g.tick(1,1/hz);
   if(g.teams[0][4].tipped)jumped=true;
   if(S.tip.res&&win==null){
     win=S.tip.win;loose=b.state==='loose'&&S.poss<0&&!b.holder;
     cm=+(100*(g.teams[win][4].A.handContact(1,[],null,b.pos)-.12)).toFixed(1);
   }
   if(b.holder){
     got=b.holder.team;g.hud();
     const shown=[0,1].filter(t=>document.getElementById('poss'+t).style.visibility==='visible');
     if(shown.length!==1 || shown[0]!==got)throw Error('wrong possession light '+shown);
     return {win,got,loose,idx:b.holder.idx,cm,jumped,press,arrow:S.arrow,poss:S.poss};
   }
 }
 throw Error('no controlled catch');
}"""


async def run(page):
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    await page.add_init_script(SEED)
    server=serve(0)
    try:
        clubs='&clubs='+os.environ['CLUBS'] if os.getenv('CLUBS') else ''
        await page.goto(f'http://127.0.0.1:{server.server_port}/index.html?manual&fast&pr=.55&norender&seed=7{clubs}')
        await page.wait_for_function('window.__loaded && __g.roster.flat().every(p=>p.A)',timeout=145000)
        bad=[]
        for w,h,hz in [(915,412,60),(740,360,30),(932,430,120),(844,390,144),(960,393,240)]:
            await page.set_viewport_size(dict(width=w,height=h))
            for action in ('none','tap','key','early'):
                settings=await page.evaluate(PREPARE,[hz,7,0 if action=='early' else .34])
                if action in ('tap','early'):
                    await page.touchscreen.tap(settings['x'],settings['y'])
                elif action=='key':
                    await page.keyboard.press('Space')
                v=await page.evaluate(RESOLVE,hz)
                row=dict(hz=hz,width=w,action=action,**settings,**v)
                print(json.dumps(row,ensure_ascii=False),flush=True)
                expected=int(action in ('none','early'))
                if not (settings['blank'] and settings['hit'] and settings['text']=='跳球' and settings['ctrl']==4 and
                        v['press']==v['jumped']==(action!='none') and v['loose'] and
                        v['cm']==0 and v['win']==v['got']==v['poss']==expected and
                        v['arrow']==1-v['got'] and v['idx']!=4):
                    bad.append(row)
        assert not errors,errors
        assert not bad,(len(bad),bad[:2])
    finally:
        server.shutdown()
        server.server_close()


async def main():
    async with async_playwright() as pw:
        b=await browser(pw)
        try:
            pg=await b.new_page(viewport=dict(width=915,height=412),has_touch=True,is_mobile=True)
            await run(pg)
        finally:
            await b.close()


if __name__=='__main__':
    asyncio.run(main())
