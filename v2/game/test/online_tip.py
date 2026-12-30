"""Two Chromium tabs on the game's host/guest transport.

Check button ownership, contact and the scoreboard on the first catch. The
transport simulates one-way delay. TIP_LAG and TIP_VIEW override the defaults.
"""
import asyncio
from itertools import product
import json
import os
from online_pair import Pair
from receive_low import SEED


PREPARE = """([side,press])=>{
  resetRandom(11);
  const g=__g;
  Object.assign(g.inp,{x:0,z:0,mag:0,sprintHeld:false,b1:false,b1Down:false,b1Up:false});
  window.tx={side,press,n:0,base:-1,jump:[null,null],peak:[0,0]};
  g.S.tip=null;
  g.LINK.delay=.1;g.LINK.rtt=null;
}"""

STEP = """
const r=tx,S=g.S,b=g.ball,I=g.inp;
if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
const n=r.n++,me=g.ctrl2(),id=p=>p?p.team*10+p.idx:-1;
const lamp=()=>{
  g.hud();
  return [0,1].filter(t=>document.getElementById('poss'+t).style.visibility==='visible');
};
if(S.phase==='tipoff' && S.tip?.tossed && !S.tip.retry){
  if(r.base<0){
    r.base=n;r.start=id(me);r.blank=!lamp().length && S.poss===-1;
    r.label=document.getElementById('b1t').textContent;
    r.pulse=document.body.classList.contains('tiphint');r.bs=b.state;
  }
  const t=n-r.base;
  if(t===21 && r.press)I.b1Down=I.b1=true;
  if(t===22 && r.press){I.b1=false;I.b1Up=true}
}
if(r.base>=0 && !r.tap){
  for(let t=0;t<2;t++){
    const c=g.teams[t][4];
    if(!r.side){
      const next=c.A.palm(1,[]),z=r['p'+t];
      if(z)r.peak[t]=Math.max(r.peak[t],Math.round(60*Math.hypot(...z.map((x,j)=>x-next[j]))*100));
      r['p'+t]=next;
    }
    if(r.jump[t]==null && c.action==='block')r.jump[t]=n-r.base-1;
  }
  if(S.phase==='live'){
    r.tap=n;
    if(!r.side){
      r.win=S.tip.win;r.retoss=S.tip.retoss;
      r.margin=Math.round(1000*(g.teams[r.win][4].A.handContact(1,[],null,b.pos)-.12));
    }
  }
}
if(r.tap && b.state==='loose' && !b.holder && S.poss===-1)r.loose=true;
if(r.tap && !r.owner && b.holder){
  r.owner=[id(b.holder),S.poss,...lamp()];
  r.end=document.body.classList.contains('tiphint');
  if(!r.side)r.arrow=S.arrow;
}
"""

# Also fill every seat without creating ten WebGL contexts. Pressing a
# non-jumper's button must not cause either jumper to leave the floor.
SEATS = """([mode,hz])=>{
  const g=__g,S=g.S,I=g.inp,b=g.ball;
  const tr=()=>({send(){},close(){}});
  const list=[0,0,0,0,1,1,1,1,1].map(team=>({team,tr:tr()}));
  resetRandom(11);
  g.linkHost(list);g.newGame();
  const ids=()=>[g.ctrl2(),...g.humans.map(h=>h.p)].map(p=>p.team*10+p.idx);
  const before=ids();
  const away=g.humans.find(h=>h.team===1 && h.p.idx===4);
  const wing=g.humans.find(h=>h.team===1 && h.p.idx!==4);
  const press=h=>h.tr.onmsg(JSON.stringify({k:'in',e:['b1Down']}));
  let n=-1,attempt=0,jump=[false,false],auto=false;
  for(let i=0;i<12*hz;i++){
    if(S.phase==='tipoff'){
      if(S.tip.retry){n=-1;attempt++}
      if(S.tip.tossed && !S.tip.retry)n++;
      if(n===1)I.b4Down=true;
      if(n===Math.ceil(.34*hz)){
        if(!attempt)press(wing);
        if(mode==='away' && !attempt || mode==='retry' && attempt===1)press(away);
        if(mode==='home' && !attempt)I.b1Down=true;
      }
      auto=auto||S.tip.auto;
    }
    g.tick(1,1/hz);
    for(let t=0;t<2;t++)if(g.teams[t][4].tipped)jump[t]=true;
    if(b.holder){
      away.tr.onmsg(JSON.stringify({k:'in',e:['b1Down'],jump:performance.now()-100}));
      const late=!!away.inp.b1Down;
      const row={mode,hz,attempt,auto,jump,win:S.tip.win,owner:b.holder.team,before,after:ids(),late};
      g.linkEnd();
      return row;
    }
  }
  throw Error('jump stalled '+[mode,hz,S.phase]);
}"""


async def main():
    lags = list(map(int, os.getenv('TIP_LAG', '0,40,90').split(',')))
    size = tuple(map(int, os.getenv('TIP_VIEW', '915,412').split(',')))
    clubs = '&clubs='+os.environ['CLUBS'] if os.getenv('CLUBS') else ''
    query = 'manual&fast&pr=.5&botinput&norender&q=600&seed=11'+clubs
    async with Pair(port=8970, size=size, q=query) as pair:
        for page in pair.p:
            await page.evaluate('()=>{'+SEED+'}')
        for k, (lag, mode) in enumerate(product(lags, ('away','home','both'))):
            pressed = [mode!='away', mode!='home']
            for side, page in enumerate(pair.p):
                await page.evaluate(PREPARE, [side, pressed[side]])
            await pair.start(room='jump-'+str(k)+'-', teams=[1], lag=lag)
            for i in range(310):
                await pair.step(2, STEP, STEP)
                if i>72 and i%6==0 and await pair.g.evaluate('()=>!!tx.owner'):
                    break
            h, g = [await page.evaluate('()=>tx') for page in pair.p]
            print(json.dumps([lag,mode,h,g],ensure_ascii=False), flush=True)
            assert h['retoss']==0 and abs(h['margin'])<=1 and max(h['peak'])<1600, h
            assert pressed[h['win']] and h['arrow']==1-h['win'], h
            assert h['owner']==g['owner'] and h['owner'][1:]==[h['win']]*2, (h,g)
            for side, row in enumerate((h,g)):
                assert row['start']==side*10+4 and row['label']=='跳球', row
                assert row['bs']=='toss' and row['pulse'] and row['blank'], row
                assert row['loose'] and not row['end'], row
                assert [v is not None for v in row['jump']]==pressed, row
                await pair.p[side].evaluate('()=>__g.linkEnd()')
        for mode,hz in product(('away','home','retry','idle'), (30,60,120)):
            r = await pair.h.evaluate(SEATS,[mode,hz])
            print(json.dumps(r), flush=True)
            assert len(set(r['before']))==len(set(r['after']))==10, r
            assert r['attempt']==dict(idle=2,retry=1).get(mode,0), r
            assert r['auto']==(mode=='idle') and not r['late'], r
            assert r['owner']==r['win'] and r['jump']==[mode in ('idle','home'),mode!='home'], r
        assert not pair.err, pair.err[:2]


if __name__ == '__main__':
    asyncio.run(main())
