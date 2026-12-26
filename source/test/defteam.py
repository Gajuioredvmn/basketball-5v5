"""玩家這一隊防守、對方在前場持球時：除了防持球人的那一個，還有誰站在持球人 2.5 公尺內、為什麼。

defteam.py [秒數=300] [種子=1] [idle|chase|guard]   環境變數 ROOT（要測的版本）
idle＝玩家不碰搖桿；chase＝玩家操作的人一直追著持球人跑；guard＝玩家操作的人站到持球人和籃框之間。
分外線（離框 5.5 公尺以上）、中距離、禁區三區統計，列出多出來的人是誰（協防、輪轉、掩護者的防守者、他防的人就在旁邊、玩家自己…），
以及持球人當時有沒有在往籃框切。對方只是站著運球就有一堆人圍過去＝不正常：
  外線「自己防的人在 4 公尺外，卻站在持球人 2.5 公尺內」的格要少於 12%（剛換防 1.5 秒內、正要離開的人不算；對方快攻、大家正往回跑的時候也不算；掩護者的防守者、協防另外列）；
  中距離「對方沒在切、協防的人卻在他身邊」的格要少於一成三。
"""
import sys, asyncio, collections
from play import G
JS = r'''([T,seed,mode])=>{const g=__g,S=g.S,I=g.inp;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const out={n:0,zone:{},tags:{},flags:{},ex:[]};const add=(o,k)=>o[k]=(o[k]||0)+1;let mapKey='',swapAt=-9;
 for(let i=0;i<T*60;i++){
  const c=g.ctrl,hb=g.ball.holder; I.x=I.z=I.mag=0;I.sprintHeld=false;I.b1=I.b1Down=I.b1Up=I.b2Down=I.b4Down=false;
  if(mode==='guard'&&c&&hb&&hb.team===1&&S.phase==='live'){ // 玩家照一般玩法：操作的人站到持球人和籃框之間
    const bx=S.attack[1]*12.725,dx=bx-hb.pos.x,dz=-hb.pos.z,d=Math.hypot(dx,dz)||1,tx=hb.pos.x+dx/d*1.2,tz=hb.pos.z+dz/d*1.2,ex=tx-c.pos.x,ez=tz-c.pos.z,e=Math.hypot(ex,ez);
    if(e>0.25){I.x=ex/e;I.z=ez/e;I.mag=Math.min(1,e/1.2);I.sprintHeld=e>3;} }
  if(mode==='chase'&&c&&hb&&hb.team===1&&S.phase==='live'){ // 玩家直接追著持球人跑（不管站位）
    const ex=hb.pos.x-c.pos.x,ez=hb.pos.z-c.pos.z,e=Math.hypot(ex,ez); if(e>0.9){I.x=ex/e;I.z=ez/e;I.mag=1;I.sprintHeld=e>3;} }
  g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}if(S.phase!=='live')continue;
  {const k=S.dmap?S.dmap.join(''):'';if(k!==mapKey){mapKey=k;if(k)swapAt=S.gameT;}}
  const h=g.ball.holder;if(!h||h.team!==1||h.action||!S.fc)continue;
  const dB=Math.hypot(S.attack[1]*12.725-h.pos.x,h.pos.z),zone=dB>=5.5?'外線':dB>=3?'中距離':'禁區';
  const def=g.teams[0],dm=S.dmap,prim=dm?def.find(q=>dm[q.idx]===h.idx):def[h.idx],hr=S.helpRot&&S.helpRot[0],sc=S.screen&&S.screen[1];
  const near=def.filter(q=>q!==prim&&Math.hypot(q.pos.x-h.pos.x,q.pos.z-h.pos.z)<2.5);
  out.n++;const Z=out.zone[zone]=out.zone[zone]||{n:0,k:[0,0,0,0,0]};Z.n++;Z.k[near.length]++;
  const spd=((S.attack[1]*12.725-h.pos.x)*h.vel.x-h.pos.z*h.vel.z)/Math.max(.3,dB),drv=spd>1.7?'切入中':'沒在切';
  add(out.flags,zone+'格');if(hr)add(out.flags,zone+'·有協防指派');if(g.ctrl===prim)add(out.flags,zone+'·玩家操作的是防持球人的那個');
  const pd=Math.hypot(prim.pos.x-h.pos.x,prim.pos.z-h.pos.z);if(pd>2.5)add(out.flags,zone+'·防持球人的那個不在 2.5m 內');
  if(zone==='外線'&&near.some(q=>q!==g.ctrl))add(out.flags,'外線·有電腦隊友在 2.5m 內');let stray=false;if(zone==='中距離'&&drv==='沒在切'&&hr&&near.includes(hr.helper))add(out.flags,'中距離·沒在切卻有協防的人在身邊');
  for(const q of near){const man=g.teams[1][dm?dm[q.idx]:q.idx],md=Math.hypot(man.pos.x-h.pos.x,man.pos.z-h.pos.z);
    const tag=q===g.ctrl?'玩家操作的人':hr&&hr.helper===q?'協防的人':hr&&hr.rot===q?'輪轉補位的人':sc&&sc.screener===man?'掩護者的防守者('+sc.stage+')':md<2.5?'他防的人就在持球人旁邊':md<4?'他防的人離持球人 2.5~4m':'他防的人在 4m 外';
    add(out.tags,zone+'｜'+drv+'｜'+tag);if(zone==='外線'&&tag==='他防的人在 4m 外'&&S.gameT-swapAt>1.5&&!S.back&&!S.trans)stray=true;
    if(zone==='外線'&&out.ex.length<4&&tag.startsWith('他防的人在 4m')&&(!out.ex.length||S.gameT-out.ex[out.ex.length-1].t>2)){const t=g.aiTarget?g.aiTarget(q,null):null;out.ex.push({t:+S.gameT.toFixed(1),h:[+h.pos.x.toFixed(1),+h.pos.z.toFixed(1)],dB:+dB.toFixed(1),q:q.num,qp:[+q.pos.x.toFixed(1),+q.pos.z.toFixed(1)],man:[+man.pos.x.toFixed(1),+man.pos.z.toFixed(1)],tgt:t?[+t.x.toFixed(1),+t.z.toFixed(1)]:null,dk:+(q.dkeyT||0).toFixed(1),act:q.action||'',ctrlIsPrim:g.ctrl===prim,pd:+pd.toFixed(1)});}}
  if(stray)add(out.flags,'外線·有人丟下遠處的對位跑來持球人身邊');
 }
 return out;}'''
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 300; sd = int(sys.argv[2]) if len(sys.argv) > 2 else 1; mode = sys.argv[3] if len(sys.argv) > 3 else 'idle'
    async with G(port=8320 + sd * 3 + len(mode), q='manual&fast&pr=.4&norender&botinput&q=300', size=(400, 240)) as g:
        await g.pg.click('#start'); r = await g.ev(JS, [T, sd, mode])
        print('模式', mode, '｜對方前場持球的格', r['n'])
        for z, v in r['zone'].items(): print('  %s %d 格｜另外在 2.5m 內的防守者 %s' % (z, v['n'], ' '.join('%d人:%.0f%%' % (k, 100 * c / max(1, v['n'])) for k, c in enumerate(v['k']) if c)))
        f = r['flags']
        for z in ('外線', '中距離', '禁區'):
            n = max(1, f.get(z + '格', 0)); print('  %s：' % z, '｜'.join('%s %.0f%%' % (k.split('·')[1], 100 * v / n) for k, v in f.items() if k.startswith(z + '·')))
            for k, v in sorted(r['tags'].items(), key=lambda x: -x[1]):
                if k.startswith(z + '｜') and v / n > .012: print('     %.1f%% %s' % (100 * v / n, k[len(z) + 1:]))
        for e in r['ex']: print('  例', e)
        n1 = max(1, f.get('外線格', 0)); n2 = max(1, f.get('中距離格', 0)); ai = f.get('外線·有人丟下遠處的對位跑來持球人身邊', 0) / n1; hp = f.get('中距離·沒在切卻有協防的人在身邊', 0) / n2
        assert not g.err and ai < .12 and hp < .13, f'對方運球時太多人圍過去：外線有人丟下遠處的對位跑來持球人身邊 {ai:.0%}（要 <12%）、中距離沒在切卻被協防 {hp:.0%}（要 <13%；一次只有三四百格，前後差三四個百分點是正常的）'
asyncio.run(main())
