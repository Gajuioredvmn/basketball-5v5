"""Controlled 5v5 possessions. Exercise actual keyboard and HUD hit targets."""
import asyncio
import sys
from play import G

START = """()=>{const g=__g,S=g.S;g.newGame();S.introT=99;for(let i=0;i<2300&&!(S.phase==='live'&&g.ball.state==='held');i++)g.tick(1);return [g.S.phase,g.teams[0].map(p=>[p.num,p.canDunk,p.pass])]}"""
SETUP = """kind=>{
    const g=__g,S=g.S,I=g.inp;
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
    Object.assign(S,{phase:'live',poss:0,fc:true,shotClock:22,clock:200,pendingFT:null});
    let h=g.teams[0][0],q=g.teams[0][4];
    const s=S.attack[0];
    Object.assign(I,{x:0,z:0,mag:0,b1:false,b2Down:false,b3:false,lob:null,sprintHeld:false});
    let j=0;
    for(const p of g.players){
      if(p.A.an.act)p.A.an.endAct();
      if(p.A.bl.on)p.A.drop();
      Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,drib:false,keyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,wantLob:false});
      p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;
      p.vel.set(0,0,0);g.setPos(p,-s*(6+.38*j),-6+j*1.4,0);j++;
    }
    g.setPos(h,s*4.4,-2.6,s*1.57);g.setPos(q,s*9.65,1.24,s*1.57+.3);
    g.giveBall(h,'pass');g.ctrl=h;
    for(let i=0;i<12;i++)g.tick(1);
    const args={oop:[5.5,3.9],key:[5.5,3.9],sprint:[5.5,3.9],button:[5.5,3.9],chest:[5,0],high:[5,0],passB:[5,0],lead:[5,0],lookaway:[1,5],behind:[-2,4],outlet:[-12,3],post:[5,0],near:[1,.25]};
    const [x,z]=args[kind];
    g.setPos(h,s*4.4,-2.6,s*1.57);g.setPos(q,h.pos.x+s*x,h.pos.z+z,-s*1.57);
    q.vel.set(0,0,kind==='lead'?3:0);
    if(kind==='post')h.post={};
    if(kind==='behind'){
      // Independent drives with a defender closing the straight lane.
      S.behindUntil[0]=0;
      h.vel.set(s*2.9,0,0);
      g.setPos(g.teams[1][0],h.pos.x+s*1.25,h.pos.z,-s*1.57);
    }
    if(kind==='high'||kind==='passB'){
      const guard=g.teams[1][1];
      g.setPos(guard,h.pos.x+s*2.5,h.pos.z+.2,0);
      guard.vel.set(0,0,0);
      for(const w of [27,39])guard.A.body.P.set([guard.pos.x,kind==='high'?.86:1.88,guard.pos.z],w);
    }
    g.hud();const btn=document.getElementById('callLob'),txt=btn.hidden?'':btn.textContent;

    if(kind==='oop')g.lobPass(h,q);
    else if(!['key','button','sprint'].includes(kind))g.doPass(h,q);
    return txt;
}"""
PLAY = """([kind,txt])=>{
    const g=__g,I=g.inp;

    const q=g.teams[0][4],h=g.teams[0][0];
    const prior=(window.__shots||[]).length;
    let made=null,hang=false,gap=null;
    let release=-1,caught=-1,finish=-1,peak=-1,bounced=false,style='',state='',recipient=-1,jump=false,closest=100;
    for(let i=0;i<225;i++){
      g.tick(1);
      if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
      const b=g.ball;
      if(i===0)style=h.passKind;
      if(b.state==='pass'&&b.pass){
        if(release<0){release=i;recipient=b.pass.to.num;state=b.pass.kind}
        peak=Math.max(peak,b.pos.y);bounced=bounced||!!b.pass.bounced;
        closest=Math.min(closest,b.pos.y)
      }
      if(q.action==='dunkcatch')jump=true;
      // The defense and pass-skill roll now run at the catch.
      // Only a verified fumble can retry the input. Never count
      // recovering the loose ball as finishing an alley-oop.
      if(caught<0 && state==='oop' && b.state==='loose' && b.pass?.to===q && b.pass.rolled){
        if(b.holder || q.oop || q.dunk || q.A.bl.on || q.A.fix || q.A.rim || q.noGrabT<.4)
          throw Error('unfinished fumble');
        return {dropped:true,txt,style,state,recipient,jump,release};
      }
      if(b.holder===q&&caught<0){
        caught=i;
        gap=Math.min(...[0,1].map(h=>{
          const palm=[];q.A.palm(h,palm);
          return Math.hypot(palm[0]-b.pos.x,palm[1]-b.pos.y,palm[2]-b.pos.z);
        }));
      }
      // A missed dunk is still a completed lob and attempt, without a hang.
      // Match this possession's actual shot instead of an unused slam flag.
      if(caught>=0 && state==='oop'){
        const shot=window.__shots?.[prior];
        if(shot){
          if(shot.k!=='dunk' || shot.team!==q.team || shot.role!==q.role)throw Error('wrong finisher');
          finish=i;made=shot.make;hang=q.action==='hang';break;
        }
      }
      if(caught>=0&&state!=='oop')break;
      if(release<0&&i>55)break;
      if(!q.A.body.P.every(Number.isFinite)||!h.A.body.P.every(Number.isFinite))throw Error('pose')
    }
    return {txt,style,state,recipient,release,peak:+peak.toFixed(2),low:+closest.toFixed(2),bounced,jump,caught,finish,made,hang,gap:gap==null?null:+gap.toFixed(3)}
   }"""
CASES = {
    'key':'oop', 'button':'oop', 'sprint':'oop', 'chest':'passC', 'high':'high',
    'passB':'passB', 'lead':'lead', 'lookaway':'lookaway', 'behind':'behind',
    'outlet':'outlet', 'post':'passO', 'near':'passH'
}


async def run(game, kind):
    for _ in range(6):
        result=await play(game,kind)
        if not result.get('dropped'):
            return result
        assert (CASES[kind]=='oop' and result['state']=='oop' and result['recipient']==34
                and result['jump'] and result['release']>=0 and result['txt']=='空接 34 號'), result
        print('Dropped at contact',kind,result,flush=True)
    raise AssertionError(('No loaded catch',kind))


async def play(game, kind):
    text = await game.ev(SETUP, kind)
    if kind == 'key':
        await game.pg.keyboard.press('o')
    elif kind == 'button':
        await game.pg.locator('#callLob').click(timeout=8000)
    elif kind == 'sprint':
        await game.pg.keyboard.press('Shift+k')
    return await game.ev(PLAY, [kind, text])


async def main():
    async with G(q='manual&fast&botinput&norender&seed=7', size=(900,450)) as game:
        assert (await game.ev(START))[0] == 'live'
        for kind in sys.argv[1:] or CASES:
            result = await run(game, kind)
            print(kind, result, flush=True)
            assert result['state'] == CASES[kind] and result['recipient'] == 34
            assert result['caught'] > result['release'] >= 0
            assert result['bounced'] == (kind == 'passB')
            if kind == 'passB':
                assert result['low'] < .23
            if kind == 'high':
                assert result['peak'] >= 2.6
            if CASES[kind] == 'oop':
                assert result['txt'] == '空接 34 號'
                assert result['jump'] and result['finish'] > result['caught']
                assert result['made'] is not None and result['hang']==result['made']
        if not sys.argv[1:]:
            for make in [False,True]:
                await game.ev('v=>{__g.teams[0][4].forceMake=v}',make)
                result=await run(game,'button')
                print('controlled lob',make,result,flush=True)
                assert result['state']=='oop' and result['recipient']==34
                assert result['jump'] and result['finish']>result['caught']>result['release']>=0
                assert result['made']==result['hang']==make
        assert not game.err


if __name__ == '__main__':
    asyncio.run(main())
