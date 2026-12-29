import os
# 規則一致性檢查：長時間自動打（可加隨機亂按的玩家），每一格檢查幾條不該被打破的規則，列出違反的事件
#   rules.py 分鐘 種子 [user=0]
#   A 得分後比賽沒停（還在 live 超過 1 秒）、得分後死球前還有人搶到球
#   B 24 秒：進攻時間小於 0 或大於 24
#   C 持球的人站在界外超過 0.3 秒沒吹；沒人拿的球滾出界外超過 0.6 秒沒吹
#   D 兩次運球：收球之後同一次持球又開始運
#   E 走步：拿著球、沒運球、也不在做動作（投籃、傳球、上籃…），離開原地（淨位移）超過 1 公尺（收球後）或 2.2 公尺（剛接到球）
#   F 場上人數不是 5 個
#   G 比分和統計對不起來（2 分球、3 分球、罰球加起來不等於比分）
#   H 8 秒：後場持球超過 8.3 秒沒吹
#   M 進球後發球的那一隊不是被得分的那一隊
#   O 犯滿 6 次的人還在場上
#   R 投籃碰框後進攻方搶到籃板，進攻時間不是 14 秒
#   S 三分球的判定和出手位置對不起來
from play import *
JS = r'''([N,user])=>{const g=__g,S=g.S,W=window,I=g.inp,b=g.ball,HX=14.325,HZ=7.62;const R=W.__ru=W.__ru||{t:0,ev:[],cnt:{},sc:[0,0],after:null,oob:0,foob:0,hold:null,live:0,games:0,ph:{}};
 const ev=(k,d)=>{R.cnt[k]=(R.cnt[k]||0)+1;if(R.ev.length<60)R.ev.push([k,+R.t.toFixed(1),S.quarter,+S.clock.toFixed(1),d]);};
 for(let i=0;i<N;i++){
  const ph0=S.phase;if(user&&i%40===0){const a=Math.random()*6.283,on=Math.random()<.8;I.x=on?Math.cos(a):0;I.z=on?Math.sin(a):0;I.mag=on?(Math.random()<.3?.5:1):0;I.sprintHeld=Math.random()<.4;const r=Math.random(),c=g.ctrl,mates=g.players.filter(q=>q.team===0&&q!==c);if(r<.10)I.b4Down=true;else if(r<.16){I.dashNew=true;}else if(r<.23)I.b2Down=true;else if(r<.35){I.b1Down=true;I.b1=true;W.__up=8+Math.random()*40|0;}else if(r<.45){I.b1Down=true;I.b1=true;W.__up=2+Math.random()*6|0;}else if(r<.58&&mates.length){const m=mates[Math.random()*mates.length|0];if(ph0==='inbound'&&S.ib&&S.ib.team===0&&S.ib.step==='wait'){S.ib.tapTo=m;g.setCtrl(m);}else if(ph0==='live'&&b.holder===c&&c&&!c.action&&!c.A.bl.fly)g.doPass(c,m);}}
  if(user&&W.__up>0&&--W.__up===0){I.b1=false;I.b1Up=true;}
  g.tick(1);R.t+=1/60;const ph=S.phase;R.ph[ph]=(R.ph[ph]||0)+1;
  if(ph==='intro')S.introT=99;if(ph==='replay'&&S.replay)S.replay.t=99;if(ph==='break'){const q=document.getElementById('brkBtn');q&&q.click();}if(ph==='timeout'){const q=document.getElementById('subGo');q&&q.click();}
  if(ph==='over'){const st=S.stats;for(const t of [0,1]){const want=2*(st[t].fgm-st[t].tpm)+3*st[t].tpm+st[t].ftm;if(want!==S.score[t])ev('G 比分對不上',[t,S.score[t],want,st[t].fgm,st[t].tpm,st[t].ftm]);}R.games++;g.newGame();R.sc=[0,0];R.after=null;continue;}
  // A
  if(S.score[0]!==R.sc[0]||S.score[1]!==R.sc[1]){const t=S.score[0]!==R.sc[0]?0:1,d=S.score[t]-R.sc[t];R.sc=[S.score[0],S.score[1]];if(d>0){R.after={t:0,team:t,live:0,d,grab:false,ph0:ph};R.ns=(R.ns||0)+1;if(ph!=='ft'&&!S.ft&&!S.pendingFT)R.want={team:1-t,t:0,q:S.quarter};}}
  if(R.want&&R.want.q!==S.quarter)R.want=null;if(R.want){R.want.t+=1/60;if(S.ib){if(S.ib.team!==R.want.team)ev('M 進球後發球隊不對',[S.ib.team,R.want.team,S.ib.kind]);R.want=null;}else if(R.want.t>6||ph==='ft'||ph==='tipoff'||ph==='break')R.want=null;}
  if(R.after){const A=R.after;A.t+=1/60;if(ph==='live'&&A.ph0!=='ft'){A.live+=1/60;if(b.state==='held'&&b.holder&&!A.grab&&A.live>.05){A.grab=true;ev('A 得分後有人拿到球',[A.d,b.holder.name,b.holder.team,+A.live.toFixed(2)]);}if(A.live>1&&!A.rep){A.rep=true;ev('A 得分後沒停',[A.d,+A.live.toFixed(2),b.state]);}}if(ph!=='live'||A.t>4)R.after=A.t>4||ph==='inbound'||ph==='dead'||ph==='ft'?null:A;}
  {const k=[S.poss,b.state,b.holder?b.holder.name:'',b.rimTouched?1:0,b.lastTeam,ph].join('|');if(k!==R.k2){R.k2=k;(R.tr2=R.tr2||[]).push([+R.t.toFixed(2),S.poss,b.state,b.holder?b.holder.name:'',+S.shotClock.toFixed(1),b.rimTouched?1:0,b.lastTeam,ph,b.shot?b.shot.kind:'']);if(R.tr2.length>60)R.tr2.splice(0,30);}}
  if(ph!=='live'){R.oob=0;R.foob=0;R.hold=null;R.shid=null;R.rimT=null;R.pf=null;continue;}
  R.live++;
  // B
  if((S.shotClock<-.1&&b.state!=='shot'&&b.state!=='loose'&&b.state!=='free')||S.shotClock>24.02){if(!R.scb){R.scb=true;ev('B 進攻時間不對',[+S.shotClock.toFixed(2),b.state]);}}else R.scb=false;
  // C
  const h=b.state==='held'?b.holder:null;
  if(h){const out=Math.max(Math.abs(h.pos.x)-HX,Math.abs(h.pos.z)-HZ);if(out>.15&&h.jy<=.06){R.oob+=1/60;if(R.oob>.3&&!R.oobr){R.oobr=true;ev('C 持球站在界外',[h.name,+h.pos.x.toFixed(2),+h.pos.z.toFixed(2),h.action,g.ctrl===h]);}}else{R.oob=0;R.oobr=false;}}else{R.oob=0;R.oobr=false;}
  if(b.state==='free'){const out=Math.max(Math.abs(b.pos.x)-HX,Math.abs(b.pos.z)-HZ);if(out>.3&&b.pos.y<.5){R.foob+=1/60;if(R.foob>.6&&!R.foobr){R.foobr=true;ev('C 球滾出界沒吹',[+b.pos.x.toFixed(2),+b.pos.z.toFixed(2),+b.pos.y.toFixed(2)]);}}else{R.foob=0;R.foobr=false;}}else{R.foob=0;R.foobr=false;}
  // D、E
  if(h&&!h.drib&&!h.action&&h.jy<.02&&ph==='live'&&h.A.mode==='tri'){const an=h.A.an,F=an.feet;let Q=R.pf;if(!Q||Q.p!==h)Q=R.pf={p:h,a:null,mv:[0,0],rep:false,t:0};
   if(!Q.a&&an.pvOn&&F[0].lock&&F[1].lock&&!F[0].st&&!F[1].st)Q.a=[F[0].lx,F[0].lz,F[1].lx,F[1].lz];
   if(Q.a){for(let k=0;k<2;k++)if(F[k].lock){const d=Math.hypot(F[k].lx-Q.a[k*2],F[k].lz-Q.a[k*2+1]);if(d>Q.mv[k])Q.mv[k]=d;}
    if(Q.mv[0]>.08&&Q.mv[1]>.08&&!Q.rep){Q.rep=true;R.dump=(R.tr||[]).slice(-150);ev('T 兩隻腳都換了落點（軸心腳動了）',[h.name,g.ctrl===h,+Q.mv[0].toFixed(2),+Q.mv[1].toFixed(2),h.usedDrib?'收球後':'接球後',an.pvH]);}}}
  else R.pf=null;
  if(h){const an=h.A.an,F=an.feet;(R.tr=R.tr||[]).push([+R.t.toFixed(2),+h.pos.x.toFixed(2),+h.pos.z.toFixed(2),+h.facing.toFixed(2),h.action||'',h.A.mode,an.pvH,an.pvOn?1:0,an.pvS&&an.pvS.st?+an.pvS.st.d.toFixed(2):0,F[0].lock?1:0,+F[0].px.toFixed(2),+F[0].pz.toFixed(2),F[1].lock?1:0,+F[1].px.toFixed(2),+F[1].pz.toFixed(2),h.usedDrib?1:0,h.drib?1:0,(F[0].con?1:0)+(F[1].con?2:0),+Math.min(...g.players.filter(o=>o!==h&&o.onCourt).map(o=>Math.hypot(o.pos.x-h.pos.x,o.pos.z-h.pos.z))).toFixed(2),an.mir?1:0]);if(R.tr.length>400)R.tr.splice(0,200);}
  if(h){let H=R.hold;if(!H||H.p!==h){H=R.hold={p:h,picked:false,d:0,x:h.pos.x,z:h.pos.z,t:0,rep:false,dd:false};R.nh=(R.nh||0)+1;if(g.ctrl===h)R.nu=(R.nu||0)+1;}H.t+=1/60;
   if(!h.drib&&h.usedDrib)H.picked=true;if(h.drib&&H.picked&&!H.dd){H.dd=true;ev('D 兩次運球',[h.name,g.ctrl===h,+H.t.toFixed(2)]);}
   const still=!h.drib&&!(h.A.bl&&h.A.bl.fly);if(!still||H.ox==null||h.action){H.ox=h.pos.x;H.oz=h.pos.z;H.ht=0;H.rep=false;H.la=h.action||H.la;}else{H.ht+=1/60;const nd=Math.hypot(h.pos.x-H.ox,h.pos.z-H.oz);H.d=Math.max(H.d,nd);R.mx=Math.max(R.mx||0,nd);
    if(nd>(H.best||0)){H.best=nd;H.bi=[h.name,g.ctrl===h?'U':'',+nd.toFixed(2),+H.ht.toFixed(2),h.usedDrib?'收球後':'接球後',h.A.mode,H.la||'',+R.t.toFixed(1)];if(!H.in){H.in=true;(R.hd=R.hd||[]).push(H);}}
    if(nd>(h.usedDrib?1.3:2.2)&&!H.rep){R.dump=(R.tr||[]).slice(-150);H.rep=true;ev('E 拿球沒運卻走了',[h.name,g.ctrl===h,+nd.toFixed(2),+H.ht.toFixed(2),h.usedDrib?'收球後':'接球後',+Math.hypot(h.vel.x,h.vel.z).toFixed(1),H.la||'',h.A.mode]);}}}else R.hold=null;
  // F
  if(i%30===0){for(const t of [0,1]){const n=g.players.filter(p=>p.team===t).length;if(n!==5){if(!R.nf){R.nf=true;ev('F 場上人數',[t,n]);}}}}
  // O
  if(i%30===1)for(const q of g.players)if(q.st&&q.st.pf>=6&&!q.__fo){q.__fo=true;ev('O 犯滿還在場上',[q.name,q.st.pf]);}
  // R：出手 → 碰框 → 同一隊拿到球
  if(b.state==='shot'&&b.shot&&b.shot.kind!=='ft'&&R.shid!==b.shot){R.shid=b.shot;R.rimT=null;R.shdead=false;const sh=b.shot,p=sh.shooter,px=p.shotX??p.pos.x,pz=p.shotZ??p.pos.z,bx=(S.attack[sh.team])*12.725,dx=px-bx,dz=pz,d=Math.hypot(dx,dz),corner=Math.abs(dz)>6.7056&&Math.abs(dx)<2.73,want=corner||(Math.abs(dx)>=2.73&&d>7.239);R.nsh=(R.nsh||0)+1;if(sh.kind==='jump'&&Math.abs(d-7.239)>.12&&Math.abs(Math.abs(dz)-6.7056)>.12&&want!==!!sh.three)ev('S 三分判定不對',[p.name,+d.toFixed(2),+dz.toFixed(2),!!sh.three,sh.kind]);if(sh.kind!=='jump'&&sh.three)ev('S 非跳投算三分',[p.name,sh.kind]);}
  if(R.shid&&b.rimTouched&&b.state!=='held')R.rimT=R.shid;
  if(b.state==='held'&&R.shid){if(R.rimT===R.shid&&!R.shdead&&ph==='live'&&b.holder.team===R.shid.team&&S.poss===R.shid.team&&Math.abs(S.shotClock-14)>.3&&!R.after){R.dump=(R.tr2||[]).slice(-16);ev('R 進攻籃板後不是 14 秒',[+S.shotClock.toFixed(1),b.holder.name,R.shid.kind,+R.t.toFixed(1)]);}R.shid=null;R.rimT=null;R.sh=null;R.shdead=false;}
  // H
  if(S.bcT>8.3&&!R.bc){R.bc=true;ev('H 後場超過 8 秒',[+S.bcT.toFixed(2)]);}if(S.bcT<1)R.bc=false;
 }return {t:R.t,cnt:R.cnt,ev:R.ev,games:R.games,live:R.live/60,score:S.score,ph:R.ph,ns:R.ns||0,nh:R.nh||0,nu:R.nu||0,v3:S.v3||0,mx:R.mx||0,nsh:R.nsh||0,dump:R.dump||null,hd:(R.hd||[]).map(H=>H.bi).sort((a,b)=>b[2]-a[2]).slice(0,8)};}'''
async def main():
    mins = float(sys.argv[1]) if len(sys.argv) > 1 else 6; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 3; user = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    async with G(port=8520 + seed % 20, q=('manual&fast&pr=.3&norender&botinput' if user else 'auto&manual&fast&pr=.3&norender&q=300'), size=(300, 200)) as g:
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        if user: await g.ev('()=>{__g.newGame();}')
        r = None
        for k in range(int(mins * 60 * 60 / 1800)): r = await g.ev(JS, [1800, user])
        print('模擬', round(r['t'] / 60, 1), '分鐘，比賽進行中', round(r['live'] / 60, 1), '分鐘，打完', r['games'], '場，目前比分', r['score'])
        print('出手', r['nsh'], '得分次數', r['ns'], '持球次數', r['nh'], '（玩家', r['nu'], '）', '三秒違例被吹', r['v3'], '各階段格數', {k: v for k, v in r['ph'].items()})
        print('違反次數', r['cnt'] if r['cnt'] else '無')
        if os.environ.get('TOP'):
            print('拿著球沒運、沒做動作時離開原地最遠的幾次：')
            for x in r['hd']: print('    ', x)
        for e in r['ev'][:40]: print('  ', e)
        if r.get('dump') and os.environ.get('DBG'):
            for x in (r["dump"] if len(r["dump"]) < 40 else r["dump"][::3]): print('    ', x)
asyncio.run(main())
