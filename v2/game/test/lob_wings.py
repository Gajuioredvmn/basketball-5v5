"""Live 5v5 alley-oops. Measure both skinned hands for 100 ms after the catch."""
import asyncio
from itertools import product
import json
import os

from lob_roster import SWAP
from passing import START, SETUP
from play import G
from receive_low import SEED


from lob_contact import CHECK, catch_cut


# A non-dunking guard must receive a normal pass. There is no dunk clip
# to hide failed contact behind. Test a full called pass in that case.
NORMAL = """hz=>{
  const g=__g,b=g.ball,p=g.teams[0][4],a=p.A;
  let sent=false,got=-1;
  for(let i=0;i<hz*2.5;i++){
    g.tick(1,1/hz);
    if(b.state==='pass' && b.pass?.to===p){
      if(b.pass.lob || p.oop)throw Error('Ineligible lob');
      sent=true;
    }
    if(sent && b.holder===p){
      const pad=Math.min(a.handContact(0,[],null,b.pos),a.handContact(1,[],null,b.pos));
      return {model:p.model,normal:true,hz,got:i,gap:Math.round((pad-.12)*1000)};
    }
  }
  throw Error('No normal catch for '+p.model);
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=8834,q='manual&fast&pr=.35&botinput&norender&seed=7',size=(915,412)) as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        rates=tuple(map(int,os.getenv('LOB_HZ','240,144').split(',')))
        rows=[]
        for hz,i in product(rates,range(20)):
            model,_,eligible=await game.ev(SWAP,i)
            try:
                for side in (1,-1):
                    drill=SETUP.replace('const s=S.attack[0];',f'const s={side};S.attack=[s,-s];')
                    drill=drill.replace('s*4.4,-2.6','s*4.4,-2.6*s').replace('h.pos.z+z','h.pos.z+s*z')
                    if not eligible:
                        drill=drill.replace('g.lobPass(h,q)','g.doPass(h,q,12.5,true)')
                    row=await catch_cut(game,drill,hz,i,CHECK if eligible else NORMAL)
                    assert row['model']==model,row
                    rows.append(dict(row,side=side))
                    print(json.dumps(rows[-1]),flush=True)
            finally:
                await game.ev(SWAP,i)
        assert not game.err,game.err
        assert len({(r['model'],r['side'],r['hz']) for r in rows})==40*len(rates)
        bad=[]
        for r in rows:
            if r.get('normal'):
                if abs(r['gap'])>20:
                    bad.append(r)
                continue
            if not (r['release']>r['got']>=0 and len(r['pad']) >= .1*r['hz'] and
                    r['palm'][0]<=170 and max(r['palm'])<225 and
                    min(r['pad'])>=-10 and max(r['pad'])<=10 and
                    r['step']<11 and r['peak']<17):
                bad.append(r)
        assert not bad,(len(bad),bad[:4])


if __name__=='__main__':
    asyncio.run(main())
