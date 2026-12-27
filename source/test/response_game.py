"""Exercise the reaction book through the shipped game and actual event dispatch."""
import asyncio
from play import G

CHECK = r"""()=>{
 const g=__g,S=g.S,dt=1/60;
 g.newGame(); S.introT=99;g.tick(38);
 S.phase='dead';S.timer=5;S.next=null;S.runClock=false;S.tip=null;
 g.ball.state='dead';g.ball.holder=null;g.ball.pos.set(10,0,2);
 const p=g.teams[0].find(v=>v.num===7),q=g.teams[1].find(v=>v.num===9);
 const a=g.teams[0].find(v=>v.num===3),active=t=>t.A.an.ov?.response;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const state=t=>t.A.an.reaction.feel.responses;
 function clear(t){
   t.A.drop(); t.A.rim=t.A.fold=null;
   t.pairing=t.pairR=t.blOn=t.action=t.chat=t.cel=t.emo=t.post=t.follow=t.fallen=t.dunk=null;
   t.boxing=t.screening=t.lookQ=t.face.talk=t.face.ev=null;
   t.blT=100;t.blq=[];t.vel.set(0,0,0);
   if(t.A.an.act)t.A.an.endAct();
   t.A.an.ov=null;
   state(t).pending=null;
 }
 let n=0;
 for(const t of g.roster.flat()){
   const cards=g.responseCards(t);
   check(cards.length===100,'missing book');
   for(const c of cards){
     clear(t);
     check(g.performResponse(t,c)&&active(t)===c&&t.face.ev.card===c,'missing '+c.id+'/'+c.slot);
     n++;
   }
   clear(t);state(t).reset();
 }
 check(n===2000,'roster');
 check(!g.performResponse(q,g.responseCards(p)[0]),'foreign card');
 for(const t of g.players)g.setPos(t,-9,5,0);
 g.setPos(p,0,0,0);g.setPos(q,1,0,0);g.setPos(a,0,1.5,0);
 g.faceEvent('foul',q,{kind:'shoot',on:p,ft:false});
 check(state(a).pending?.to===p && state(a).pending.key==='talk','no mediator');
 S.gameT+=.5;g.bodyLang(dt);
 check(active(p)?.context==='contact' && active(q)?.context==='whistle' &&
       active(a)?.context==='talk','missing reactions');
 check(p.lookQ?.q===q && q.lookQ?.q===p && a.lookQ?.q===p,'looks');
 S.phase='live';g.bodyLang(dt);
 check([p,q,a].every(t=>t.A.an.ov.out && !t.lookQ),'return to play');
 for(const t of g.players)clear(t);
 S.phase='dead';g.faceEvent('foul',q,{kind:'shoot',on:p,ft:false});
 check(!state(a).pending && !state(p).pending.to,'cooldown');
 for(const t of g.players)clear(t);
 g.faceEvent('score',p,{team:0,three:false});
 g.faceEvent('score',p,{team:0,three:true,asst:a});
 g.hud();
 check(g.rally.points===5 && document.getElementById('run0').textContent==='5–0','run');
 p.emo={kind:'sig',t:-.45}; S.gameT+=.25;g.bodyLang(dt);
 check(active(p)?.context==='finish' && active(a)?.context==='assist' && !p.emo,'basket');
 const first=p.A.an.reaction.exchange,reply=a.A.an.reaction.exchange;
 check(first?.mate===a && reply?.mate===p && first.delay<reply.delay,'assist partners');
 check(p.face.scoreBeat?.role==='leader' && a.face.scoreBeat?.role==='partner','matching faces');
 g.faceEvent('ft',q,{team:1,made:false});check(g.rally.points===5,'miss counted');
 g.faceEvent('ft',q,{team:1,made:true});g.hud();
 check(g.rally.points===1&&g.rally.team===1&&!document.getElementById('run0').textContent,'reset');
 check(!p.A.an.reaction.exchange && !a.A.an.reaction.exchange,'old partners');
 clear(p); S.phase='dead';
 check(g.performResponse(p,g.responseCards(p)[90]),'sweat');
 for(let i=0;i<75;i++)g.stepActor(p,dt);
 const dry=p.A.body.mat.userData.u.uBrowDry.value;
 check(dry.x>.8 && dry.y>.8,'wipe contact '+dry.x+'/'+dry.y);
 for(const t of g.players)clear(t);
 S.phase='dead';S.quarter=4;S.clock=9;S.qlen=180;S.score[0]=78;S.score[1]=77;
 const el=id=>document.getElementById(id);
 g.faceEvent('score',p,{team:0,three:true,shot:{kind:'jump',finish:'bank'}});
 g.hud();
 check(!el('scoreMoment').hidden && el('momentPlay').textContent==='反超' &&
       el('momentPoints').textContent==='+3' && el('momentTeam').textContent.length>0,'lead change');
 check(state(p).pending?.key==='finish','finishing reaction');
 S.phase='live';g.bodyLang(dt);
 check(!state(p).pending,'stale reaction on restart');
 S.gameT+=2.2;g.hud();check(el('scoreMoment').hidden,'late banner');
 S.phase='dead';S.score[1]++;
 g.faceEvent('ft',q,{team:1,made:true,shot:{kind:'ft'}});g.hud();
 check(el('momentPlay').textContent==='追平'&&el('momentPoints').textContent==='+1','free throw tie');
 return [n,p.num,q.num,a.num,dry.x,dry.y];
}"""


async def main():
    async with G(port=8958, q='manual&fast&pr=.4&norender&botinput&seed=7', size=(640, 360)) as game:
        print('performances, dispute, mediator and brow wipe', await game.ev(CHECK))
        assert not game.err, game.err


if __name__ == '__main__':
    asyncio.run(main())
