"""Exercise the live title player selector, hands, WebAssembly pass and intro."""
import asyncio
from play import G

async def main():
    async with G(q='manual&fast&norender&botinput&seed=7',size=(844,390)) as game:
        await game.pg.wait_for_function('''()=>__g.roster.flat().every(p=>p.A)''',timeout=120000)
        for w,h in [(844,390),(720,350),(1140,580)]:
            await game.pg.set_viewport_size({'width':w,'height':h})
            assert await game.ev('''()=>{const r=start.getBoundingClientRect();
                return r.top>0 && r.bottom<=innerHeight && r.right<browsePoses.getBoundingClientRect().left
                  && Array.from(tin.querySelectorAll('button')).every(b=>{
                      const box=b.getBoundingClientRect();
                      return !box.width || (box.left>=0 && box.right<=tin.clientWidth && box.bottom<=innerHeight);
                  })}'''),(w,h)
        result=await game.ev('''()=>{
          const g=__g,team=g.roster.flat(),baseline=team.map(p=>p.onCourt).join('/');
          const by=id=>document.getElementById(id),click=id=>by(id).click();
          const change=(id,value)=>{const el=by(id);el.value=value;el.dispatchEvent(new Event('change'))};
          g.tick(3);click('browsePoses');
          click('posePrev');
          if(+by('poseIndex').value!==+by('poseIndex').max)throw Error('previous pose');
          click('poseNext');
          if(+by('poseIndex').value!==1)throw Error('next pose');
          const clips=new Set(),angles=new Set();
          for(let i=0;i<team.length;i++){
            change('posePlayer',i);
            const p=team[i],a=p.A,b=a.body;
            const id=500*i+(i%5)*100+((i*27)%100);
            change('poseIndex',id+1);
            const o=a.an.ov,v=o.variant;
            if(v.id!==id || o.name!==v.clip || a.bl.on)throw Error(p.name+' mismatched pose');
            g.tick(Math.ceil((o.c.l-1)*v.peak*2)+1);
            if(a.hands[0]!==v.left || a.hands[1]!==v.right)throw Error(p.name+' mismatched fingers');
            if(!b.P.every(Number.isFinite)||!b.sk.data.every(Number.isFinite))throw Error('joints');
            b.updateFabric(1/60,g.ball.pos);
            if(!b.contact || b.contact.active<0)throw Error(p.name+' unresolved contact');
            for(const f of b.fp){
              if(!f.every(Number.isFinite))throw Error('fingers');
              angles.add(f.join('/'));
            }
            clips.add(o.name);
          }
          click('poseZoom');click('poseShuffle');click('poseExit');g.tick(10);
          if(baseline!==team.map(p=>p.onCourt).join('/')||document.body.classList.contains('posing'))throw Error('roster');
          g.newGame();
          let n=0;const names=new Set();
          while(g.S.phase==='intro' && n<1020){
            g.tick(1);n++;
            const p=by('introCard').querySelector('span');
            if(p)names.add(p.textContent);
          }
          return [clips.size,angles.size,n/60,names.size,g.S.phase];
        }''')
        print('clips, hand samples, intro seconds, starters, phase',result)
        assert result[0]==20 and result[1]>=20 and 10<=result[2]<16.5 and result[3]==10 and result[4]!='intro'
        assert not game.err

if __name__=='__main__':
    asyncio.run(main())
