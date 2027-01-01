"""（出手一律放在「不錯」那一格，不是完美：量的是防守，不是手指）
假玩家：用真的按鍵輸入，每一回合都打同一招，量電腦擋不擋得住、隊友有沒有幫上忙。
human.py <每招幾回合> <亂數> [招,…|off|def] [選項 JSON] [輸出檔]　clubs 用環境變數 CLUBS（預設 0,1；玩家是第一隊）
進攻的招：right left both three pull stepb pnr kick post lob iso pass hold stuck（收球後找人傳） brk（搶到籃板打快攻） tpass（投三分，被兩個人包夾就傳） mix think（像一般人：想一下、運球找空檔、傳給有空的、切進去被補防就分球） feed（think 加上：籃下一有空檔就餵進去） dump（切進去，籃下隊友有機會就給他，不然自己上）　防守的招：good chase idle paint gamble lost dbrk（對方快攻、玩家不回防）（玩家控制的那個人怎麼守）、base（全部電腦守）"""
import asyncio,json,sys,os,statistics as st
from play import G
OFF='right,left,both,three,pull,stepb,pnr,kick,post,lob,iso,pass,hold,stuck,brk,tpass,mix,think,feed,dump'.split(','); DEF='base,good,chase,idle,paint,gamble,lost,dbrk'.split(',')
JS='''([N,seed,mode0,opt])=>{const g=__g,S=g.S,b=g.ball,I=g.inp;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};Object.assign(globalThis,opt.globals||{});globalThis.LITE=1;
 let own=seed*7+3;const rnd=()=>{own=(own*16807)%2147483647;return own/2147483647};for(let i=0;i<9;i++)rnd();S.diff=opt.diff??1;const out=[];const OFFM=__OFF__,isD=!OFFM.includes(mode0),T0=isD?1:0;
 const hy=Math.hypot,near=(q,t)=>{let m=9;for(const o of g.teams[t])m=Math.min(m,hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z));return m};
 const lane=(p,q)=>{const ex=q.pos.x-p.pos.x,ez=q.pos.z-p.pos.z,L=hy(ex,ez)||1;for(const o of g.teams[1]){const dx=o.pos.x-p.pos.x,dz=o.pos.z-p.pos.z,u=(dx*ex+dz*ez)/L;if(u<.5||u>L-.3)continue;if(Math.abs(dx*ez-dz*ex)/L<.62)return false}return true};
 for(let n=0;n<N;n++){g.resetPossession(T0,opt.df||'man',null);if(T0===1)S.defense[0]=opt.df||'man';const s=S.attack[T0],bx=s*12.725;let mode=mode0==='mix'?OFFM[Math.floor(rnd()*(OFFM.length-4))]:mode0;const D=q=>hy(q.pos.x-bx,q.pos.z);
  let who=g.teams[0][isD?[0,1,2,3][Math.floor(rnd()*4)]:0];if(!opt.auto)g.setCtrl(who);S.shotClock=20;S.next=null;const side=mode==='right'?1:mode==='left'?-1:rnd()<.5?1:-1;
  const rec={n,mode,side,hot:who.hotN=opt.hot||(opt.hot===0?0:who.hotN||0),ev:0,d:null,cd:null,to:0,op:0,of:0,sp:0,sn:0,cr:0};let nS=(window.__shots||[]).length,sr=null,t=0,srT=0;const tf0=S.teamFouls[1-T0],s0=S.score[T0],wait=.4+rnd()*.6;let press=-1,fired=0,st=0,stT=0,lastH=null,hT=0,jit=((n*37)%11-5)*.018,lastSteal=0,moveN=0;
  if(mode==='brk'||mode==='dbrk'){/* 球在另一頭：防守籃板剛被 T0 搶到，十個人都在那半場 */const ox=-bx,os=-s,Z=[[2.0,-1.2],[5.2,3.2],[6.4,-3.8],[3.0,2.4],[1.8,.9]],W=[[6.6,.6],[6.9,4.6],[7.4,-5.0],[3.6,3.4],[2.6,1.8]];g.teams[T0].forEach((q,i)=>g.setPos(q,ox-os*Z[i][0],Z[i][1]*os,0));g.teams[1-T0].forEach((q,i)=>g.setPos(q,ox-os*W[i][0],W[i][1]*os,0));S.fc=false;S.fcP=false;S.shotClock=24;S.trans={team:T0,t:4.5};S.back={team:T0,t0:S.gameT,q:0};g.giveBall(g.teams[T0][0],'reb');if(!opt.auto)g.setCtrl(who=isD?g.teams[0][1]:g.teams[0][0])}
  I.x=I.z=I.mag=0;I.b1=I.b2=false;I.sprintHeld=false;const spot={x:bx-s*5.2,z:(-s)*5.9*(rnd()<.5?1:-1)};
  const go=(p,x,z,sp,m)=>{z=Math.max(-6.5,Math.min(6.5,z));const dx=x-p.pos.x,dz=z-p.pos.z,l=hy(dx,dz);if(l>.3){I.x=dx/l;I.z=dz/l;I.mag=m||1;I.sprintHeld=!!sp}return l};
  const best=(p,minO)=>{let q=null,v=-9;for(const m of g.teams[0]){if(m===p||!lane(p,m))continue;const o=near(m,1),d=D(m);if(o<minO||d>9)continue;const w=o+(d<2.5?1.5:0)+(m.three>1&&d>6.7?.5:0)-.1*d;if(w>v){v=w;q=m}}return q};
  const pass=(p,q)=>{const dx=q.pos.x-p.pos.x,dz=q.pos.z-p.pos.z,l=hy(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=1;I.sprintHeld=false;I.b2Down=true};
  const shoot=()=>{I.b1Down=true;I.b1=true;press=t;fired=1;const p=g.ctrl2(),G=p&&(g.guardOf(p)||g.teams[1][0]);if(p){rec.cp=+near(p,1).toFixed(2);rec.gp=+hy(G.pos.x-p.pos.x,G.pos.z-p.pos.z).toFixed(2);rec.pv=+hy(p.vel.x,p.vel.z).toFixed(1);rec.tp0=+t.toFixed(1)}};
  for(let f=0;f<60*19;f++){t+=1/60;if(opt.film&&f%(opt.fe||6)===0){const A=S.attack[T0];(rec.F=rec.F||[]).push({t:+(S.shotClock??0).toFixed(1),p:g.players.map(q=>[q.team,q.role,+(q.pos.x*A).toFixed(2),+(q.pos.z*A).toFixed(2),q===b.holder?1:0,q.action||'',q.dbg?[+(q.dbg.x*A).toFixed(2),+(q.dbg.z*A).toFixed(2),q.dbg.on?1:0,q.dbg.man,q.dbg.onb!=null?1:0,...['v','gv','sp','sl','bt','hl'].map(k=>+(q.dbg[k]||0).toFixed(2)),q.A.mode||'',q.action||'',q.shoveT>0?'推':'',((an)=>{const db=an.db,fi=Math.max(0,Math.min(db.N-1,Math.round(an.f)));return db.clips[db.cid[fi]].n+'@'+(fi-db.clips[db.cid[fi]].s)+(an.mir?'m':'')+' 模擬'+Math.hypot(an.sim.vx,an.sim.vz).toFixed(1)+' '+(an.why?an.why[0]:'')+' 轉'+(((an.goal.yaw??Math.atan2(an.goal.vx,an.goal.vz))-an.root.yaw)*57.3).toFixed(0)+' 移向'+((Math.atan2(an.goal.vx,an.goal.vz)-an.root.yaw)*57.3).toFixed(0)})(q.A.an)]:0]),b:[+(b.pos.x*A).toFixed(2),+(b.pos.z*A).toFixed(2),b.state],pl:g.teams[1-T0].map(q=>(q.rimT>0?'R':'')+(q.contestT>0?'c':'')+(q.dkeyT>1?'k'+q.dkeyT.toFixed(0):'')||'-').join(' ')})}I.b1Down=I.b1Up=I.b2Down=I.b4Down=false;I.passLob=false;I.footHold=false;I.x=I.z=I.mag=0;I.sprintHeld=false;const p=opt.auto?null:g.ctrl2(),h=b.holder;
   if(h!==lastH){if(h&&h.team===T0&&t>.3){(rec.ct=rec.ct||[]).push(+Math.min(4,near(h,1-T0)).toFixed(2))}if(h){hT=0;if(h!==who)fired=0}lastH=h}hT+=1/60;
   if(p&&!isD&&h===p&&!I.b1&&!p.action){const d=D(p),cd=near(p,1),lat=-s*side,first=p===who;
     if(mode==='think'||mode==='feed'){const T=p.__th&&p.__th.n===n&&hT>.05?p.__th:(p.__th={n,u:.5+rnd()*1.3,sd:rnd()<.5?1:-1,dr:0});let c2=0;for(const o of g.teams[1])if(hy(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<1.9)c2++;
       const rimOf=()=>{let q=null,v=opt.fw||(opt.cut?1.12:1.25);for(const m of g.teams[0]){if(m===p||m.action||D(m)>(opt.cut?6.5:4.4))continue;const w=Math.max(D(m)<4.4?g.passWorth(p,m):0,opt.cut&&g.cutWorth?g.cutWorth(p,m):0);if(w>v){v=w;q=m}}if(opt.cut){/* 看到空檔到按下去要 0.2 秒 */if(q!==p.__rq){p.__rq=q;p.__rt=t}if(q&&t-p.__rt<.2)return null}if(q)rec.fv=+v.toFixed(2);return q};
       const rq=mode==='feed'&&hT>.3&&d>3.2?rimOf():null;if(rq){rec.fd=(rec.fd||0)+1;if(!rec.fi)rec.fi={d:+D(rq).toFixed(1),n:+near(rq,1).toFixed(1),L:+hy(rq.pos.x-p.pos.x,rq.pos.z-p.pos.z).toFixed(1),v:rec.fv,cut:rq.cutting>0?1:0,role:rq.role,dr:T.dr?1:0,v2:+hy(rq.vel.x,rq.vel.z).toFixed(1)};pass(p,rq)}else if(hT>.2&&(cd>1.9&&d<8.3||d<2.7||S.shotClock<3.5||t>15)){if(!fired)shoot()}
       else if(T.dr){if(c2>1||cd<1&&hT-T.dr>1.2){const q=best(p,1.5);if(q)pass(p,q);else if(hT-T.dr>2.4){T.dr=0;T.u=hT+.6}else go(p,bx-s*.9,T.sd*(d>5?2.2:0),true)}else go(p,bx-s*.9,T.sd*(d>5?2.2:0),true)}
       else if(hT>T.u){const q=best(p,1.6);if(q&&rnd()<.6)pass(p,q);else if(rnd()<.5||d>9){T.dr=hT}else T.u=hT+.4+rnd()*.8}
       else go(p,bx-s*(7.7-T.sd*.3),p.pos.z+T.sd*1.2,false,.4)}
     else if(!first&&mode!=='post'&&mode!=='lob'&&mode!=='brk'){/* 傳出去之後接球的人：有空就投，不然往裡面切 */if(hT>.12&&(cd>1.3&&d<8.4||d<3||hT>2.2||S.shotClock<4)&&!fired)shoot();else if(hT>.5)go(p,bx-s*1.1,0,true)}
     else if(mode==='right'||mode==='left'||mode==='both'||mode==='kick'||mode==='dump'){if(t>wait){let q0=null;if(mode==='dump'&&d<7){let v=opt.fw||1.2;for(const m of g.teams[0]){if(m===p||m.action||D(m)>4.4)continue;const w=g.passWorth(p,m);if(w>v){v=w;q0=m}}if(q0)rec.fi={d:+D(q0).toFixed(1),n:+near(q0,1).toFixed(1),L:+hy(q0.pos.x-p.pos.x,q0.pos.z-p.pos.z).toFixed(1),v:+v.toFixed(2),cut:q0.cutting>0?1:0,role:q0.role,dr:+d.toFixed(1),v2:+hy(q0.vel.x,q0.vel.z).toFixed(1)}}let tx=bx-s*1.1,tz;if(d>6.2){tx=p.pos.x+s*2.2;tz=p.pos.z+lat*2.4;if(Math.abs(tz)>5.5)tz=Math.sign(tz)*3}else tz=lat*Math.max(0,(d-2)*.45);
        if(q0)pass(p,q0);else if(mode==='kick'&&d<5.2){const q=best(p,1.7);if(q)pass(p,q);else if(d<2.6||t>9)shoot();else go(p,tx,tz,true)}else if(d<3||t>9)shoot();else go(p,tx,tz,true)}}
     else if(mode==='tpass'&&hT>.3&&g.teams[1].filter(o=>hy(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<2).length>1&&best(p,1.5)){rec.tp=1;pass(p,best(p,1.5))}
     else if(mode==='three'||mode==='tpass'){const l=hy(spot.x-p.pos.x,spot.z-p.pos.z);if(t>wait){if(l<.7&&(cd>1.6||t>6))shoot();else if(t>10)shoot();else go(p,spot.x,spot.z,false)}}
     else if(mode==='pull'){const tx=bx-s*4,tz=lat*2.6;if(t>wait){if(d<5.2&&(cd>1||t>5))shoot();else if(t>9)shoot();else go(p,tx,tz,true)}}
     else if(mode==='stepb'){if(t>wait){if(st===0){if(d>7.2)go(p,bx,0,true);else{const a=side*.7;I.x=-s*Math.cos(a);I.z=Math.sin(a);I.mag=1;I.b4Down=true;st=1;stT=t}}else if(t-stT>.45&&(cd>1.2||t-stT>1.4))shoot()}}
     else if(mode==='pnr'){const c=S.screen[0];if(st===0){if(c&&c.stage==='hold'){st=1;stT=t}else if(t>6)st=2;else if(d>8.6)go(p,bx,0,false,.5)}
        else if(st===1){const ss=c&&c.ox!=null?[c.ox,c.oz]:[0,lat];if(t-stT<.75)go(p,p.pos.x+ss[0]*3+s*1.2,p.pos.z+ss[1]*3,true);else{const q=c&&c.screener;if(q&&D(q)<3.4&&near(q,1)>1.1&&lane(p,q))pass(p,q);else if(cd>1.9&&d<8)shoot();else if(d<3)shoot();else st=2}}
        else{if(d<3||t>11)shoot();else if(cd>2.2&&d<8.2)shoot();else go(p,bx-s*1.1,0,true)}}
     else if(mode==='post'){const B=g.teams[0][4];if(p!==B){if(D(B)<5.5&&lane(p,B)&&t>wait||t>5)pass(p,B);}else if(d>4&&!p.post&&hT<2.5)go(p,bx-s*2,Math.sign(p.pos.z)*1.5,false);else if(!p.post&&hT<3){I.footHold=(f%30===0)}else if(p.post&&p.post.t<1.6)go(p,bx,0,false);else shoot()}
     else if(mode==='lob'){if(t>wait){const L=g.teams[0].filter(q=>q!==p&&q.canDunk&&D(q)<3.6&&near(q,1)>.9);if(L.length&&d<8.5||t>7){const q=L[0]||g.teams[0][4];pass(p,q);I.passLob=true;I.sprintHeld=true}else go(p,bx-s*5,lat*3,false,.6)}}
     else if(mode==='iso'){if(t>wait){if(moveN<3){if(f%22===0){I.b4Down=true;moveN++}}else if(cd>1.7&&d<8)shoot();else if(d<3||t>9)shoot();else go(p,bx-s*1.1,lat*1.5,true)}}
     else if(mode==='pass'){if(hT>.5){const q=best(p,1.3)||g.teams[0][1+Math.floor(rnd()*4)];pass(p,q)}}
     else if(mode==='stuck'){/* 運到弧頂收球，之後不能再運，看隊友幾秒內有空 */if(st===0){if(d>8)go(p,bx,lat*1.5,false,.7);else{shoot();I.b1=false;I.b1Up=true;st=1;stT=t}}else{const q=best(p,1.3);if(q&&hT>.3){rec.tw=+(t-stT).toFixed(2);pass(p,q)}else if(t-stT>5){rec.tw=5;shoot()}}}
     else if(mode==='brk'){/* 推快攻：前面有空的隊友就傳，不然自己衝到底 */const A=g.teams[0].filter(q=>q!==p&&(q.pos.x-p.pos.x)*s>2.5&&near(q,1)>1.8&&lane(p,q)).sort((a,b)=>D(a)-D(b));if(d<3)shoot();else if(A.length&&hT>.45&&D(A[0])<d-2)pass(p,A[0]);else if(d<8.2&&cd>1.7&&hT>.2||S.shotClock<9)shoot();else go(p,bx-s*1.1,d>7?p.pos.z*.8:0,true)}
     else if(mode==='hold'){if(t>6){const q=best(p,1.2);if(q)pass(p,q);else if(t>9)shoot()}}
   }else if(p&&!isD&&h===p&&I.b1){/* 出手中 */const l=D(p);if(p.action==='layup'||l<3.2)go(p,bx,0,false)}
   if(p&&isD&&h&&h.team===1){const gd=who;const m=g.teams[1].find((q,i)=>g.guardOf(q)===p)||g.teams[1][p.idx];
     if(mode==='chase')go(p,h.pos.x,h.pos.z,true);else if(mode==='good'){const x=m.pos.x+(bx-m.pos.x)*(m===h?.14:.2),z=m.pos.z*(m===h?.86:.8);const l=hy(x-p.pos.x,z-p.pos.z);if(l>.35)go(p,x,z,l>2)}
     else if(mode==='paint')go(p,bx-s*1.8,0,false);else if(mode==='lost'){const o=g.teams[1][(p.idx+2)%5];go(p,o.pos.x+(bx-o.pos.x)*.15,o.pos.z*.85,true)}
     else if(mode==='dbrk'){/* 站在前場不回防 */if(t<4)go(p,p.pos.x,p.pos.z,false,0)}
     else if(mode==='gamble'){const l=go(p,m.pos.x+(h.pos.x-m.pos.x)*.3,m.pos.z+(h.pos.z-m.pos.z)*.3,true);if(l<1.6&&t-lastSteal>.8){lastSteal=t;I.b2Down=true}if(h.action==='shoot'&&hy(h.pos.x-p.pos.x,h.pos.z-p.pos.z)<2.5)I.b1Down=true}}
   if(I.b1&&p&&p.sh&&p.sh.R>0&&p.sh.t>=p.sh.T+(opt.perfect?jit:1.6*p.sh.win)){I.b1=false;I.b1Up=true}else if(I.b1&&t-press>1.6){I.b1=false;I.b1Up=true}
   if(!isD&&h===p&&p){let ok=0,sp=0,cr=0;for(const m of g.teams[0]){if(m===p)continue;const o=near(m,1);if(o>1.7&&D(m)<8.6&&lane(p,m))ok=1;sp+=hy(m.vel.x,m.vel.z);if(hy(m.pos.x-p.pos.x,m.pos.z-p.pos.z)<2.5)cr++}rec.of++;rec.op+=ok;if(S.trap)rec.tr=(rec.tr||0)+1/60;if(near(p,1)<1.25&&t>1){rec.pn=(rec.pn||0)+1;rec.po=(rec.po||0)+ok}{let c=0;for(const o of g.teams[1])if(hy(o.pos.x-p.pos.x,o.pos.z-p.pos.z)<1.9)c++;if(c>1&&D(p)<6){rec.hn=(rec.hn||0)+1;rec.ho=(rec.ho||0)+ok}}if(!p.action&&t>1.2&&D(p)<9.4){rec.gs=(rec.gs||0)+Math.min(4,near(p,1));rec.gn=(rec.gn||0)+1}rec.sp+=sp/4;rec.cr+=cr>0?1:0;if(f%6===0&&g.passWorth){for(const m of g.teams[0]){if(m===p||D(m)>4.4)continue;const w=g.passWorth(p,m);if(w>1.25){rec.rc=(rec.rc||0)+1;if(!rec.rt)rec.rt=+t.toFixed(1)}}}{const M=g.teams[0].filter(q=>q!==p),sc=S.screen[0];let c=0,k=0;for(let i=0;i<4;i++){if(D(M[i])<4.4)k++;for(let j=i+1;j<4;j++)if(hy(M[i].pos.x-M[j].pos.x,M[i].pos.z-M[j].pos.z)<2)c=1}rec.pr=(rec.pr||0)+c;rec.k3=(rec.k3||0)+(k>2?1:0)}}
   if(opt.tr&&f%12===0&&p&&!isD&&h===p){const G=g.guardOf(p)||g.teams[1][0],m=near(p,1),sc=S.screen[0];(rec.T=rec.T||[]).push([+t.toFixed(1),+D(p).toFixed(1),+m.toFixed(2),+hy(G.pos.x-p.pos.x,G.pos.z-p.pos.z).toFixed(2),+hy(p.vel.x,p.vel.z).toFixed(1),+hy(G.vel.x,G.vel.z).toFixed(1),p.action||(p.mv?'mv':''),G.slowT>0?'slow':'',sc?sc.stage:''])}
   if(h&&h.team===T0&&S.phase==='live'&&S.fc&&D(h)<10.5&&!h.action){/* 防守方的站位：幾個人靠在持球者旁邊、有沒有人被放空、每個人離自己該守的人多遠 */const DF=g.teams[1-T0],G=g.guardOf(h);let c=0,open=0,md=0,mn=0;for(const o of DF){const q=hy(o.pos.x-h.pos.x,o.pos.z-h.pos.z);if(q<2.5)c++}
    for(const m of g.teams[T0]){if(m===h||D(m)>9.2)continue;const o=near(m,1-T0);if(o>3.2)open++;const gd=g.guardOf(m);if(gd){md+=Math.min(6,hy(gd.pos.x-m.pos.x,gd.pos.z-m.pos.z));mn++}}
    const K=rec.K||(rec.K=[0,0,0,0,0,0,0]);K[0]++;if(c>1)K[1]++;if(c>2)K[2]++;if(open)K[3]++;if(open>1)K[4]++;K[5]+=md;K[6]+=mn}
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   const W=window.__shots||[];if(W.length>nS){nS=W.length;const w=W[nS-1];if(w.team===T0&&!sr){sr=w;srT=t;rec.ev=(opt.perfect||w.b==null||T0?w.p:w.k==='jump'?Math.min(.96,w.b+.05):w.p)*(w.three?3:2);rec.k=w.k;rec.b=w.b;rec.ce=w.cd;const q=b.shot&&b.shot.shooter||h||p;rec.d=+D(q).toFixed(1);if(rec.d<3){rec.w=+(g.finishPress?.(q)??0).toFixed(2);rec.up=g.teams[1-T0].filter(o=>hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z)<1.8).map(o=>o.role+(o.action?'/'+o.action:o.handsUp>.12?'/手':'')+(o.rimT>0?'R':'')+' '+hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z).toFixed(1)).join(' ')}rec.cd=+near(q,1-T0).toFixed(2);rec.me=q===who?1:0;rec.u=q.uid;rec.sec=+t.toFixed(1)}}
   const F=S.pendingFT||S.ft;if(F&&F.shooter&&F.shooter.team===T0){const pm=sr?(T0||sr.k!=='jump'?sr.p:sr.b+.05):0;rec.ev=pm*((sr&&sr.three?3:2)+.75)+(1-pm)*F.n*.75;rec.ft=1;break}
   if(S.score[T0]>s0||S.phase!=='live'){if(!sr){if(S.teamFouls[1-T0]>tf0){rec.rf=1;rec.ev=1}else{rec.to=1;rec.why='停錶 '+S.phase+' '+(globalThis.__viol||'')+' '+(rec.lp||'')+' '+t.toFixed(1)+'s'}}break}if(b.holder&&b.holder.team===T0){rec.lh=b.holder.role+(b.holder.action?'/'+b.holder.action:'')+(b.holder.drib?' 運':' 停')+' 離框'+D(b.holder).toFixed(1)+' 防'+near(b.holder,1-T0).toFixed(1)+' '+b.holder.holdT.toFixed(1)+'s'+(b.holder.plan?' '+b.holder.plan.k:'')}if(b.state==='pass'&&b.pass){const q=b.pass,L=hy(q.to?.pos.x-q.from.pos.x,q.to?.pos.z-q.from.pos.z);rec.lp='傳 '+q.from.role+'→'+(q.to?q.to.role:'?')+' '+L.toFixed(1)+'m '+(q.kind||'')+(q.lob?' 高':'')+(q.deflected?' 被碰':'')+(q.untouched?' 沒接到':'')+' 接球人離框'+(q.to?D(q.to).toFixed(1):'')}else if(b.holder)rec.lp=rec.lh;if(b.holder&&b.holder.team===1-T0){rec.why=(rec.lp||'')+' ⇒ '+b.holder.role+'/'+(b.holder===g.ctrl2()?'玩家':'電腦')+(b.holder.action||'')+' '+t.toFixed(1)+'s';rec.to=sr?0:1;if(sr)rec.rb=0;break}if(sr&&b.holder&&b.holder.team===T0&&b.state==='held'&&t-srT>.8&&!b.shot){rec.rb=1;break}if(sr&&t-srT>4.5)break}
  if(sr&&/bl/i.test(sr.res||'')){rec.ev=0;rec.bl=1}I.b1=false;I.sprintHeld=false;I.x=I.z=I.mag=0;out.push(rec)}
 return out}'''.replace('__OFF__',json.dumps(OFF))
def perfect(x):   # 出手時機在亮區內，實際封阻另外計算。
    if x.get('bl'):return 0
    d=x['d']
    chance=1 if d<=8.6 else max(x.get('b') or 0,.97*max(.05,min(1,1-(d-8.6)*.16)))
    return chance*(3 if d>7.2 else 2)
def line(L):
    e=[x['ev'] for x in L]; sh=[x for x in L if x['d'] is not None]; N=len(L); pc=lambda k:100*sum(x.get(k,0) for x in L)/N
    s=f"{N:4d} 期望 {st.mean(e):.2f} ±{st.pstdev(e)/N**.5:.2f}｜失誤 {pc('to'):.0f}% 罰球 {pc('ft'):.0f}% 普通犯規 {pc('rf'):.0f}% 蓋 {pc('bl'):.0f}%｜籃下 {100*sum(x['d']<2.8 for x in sh)/max(1,len(sh)):.0f}% 防距 {st.mean(min(4,x['cd']) for x in sh) if sh else 0:.2f} 空檔>2 {100*sum(x['cd']>2 for x in sh)/max(1,len(sh)):.0f}% 第 {st.mean(x['sec'] for x in sh) if sh else 0:.1f} 秒"
    of=sum(x['of'] for x in L)
    js=[x for x in sh if x.get('k')=='jump']; gn=sum(x.get('gn',0) for x in L)
    if js: s+=f"｜跳投 {len(js)}：貼<0.9 {100*sum(x['cd']<.9 for x in js)/len(js):.0f}% <1.5 {100*sum(x['cd']<1.5 for x in js)/len(js):.0f}% 完美放手 {st.mean(perfect(x) for x in js):.2f}"
    rb=[x for x in L if x.get('rb') is not None]; pn=sum(x.get('pn',0) for x in L); hn=sum(x.get('hn',0) for x in L); tw=[x['tw'] for x in L if x.get('tw') is not None]
    if rb: s+=f"｜進攻籃板 {100*sum(x['rb'] for x in rb)/len(rb):.0f}%（{len(rb)}）"
    if pn: s+=f"｜被貼時有人可傳 {100*sum(x.get('po',0) for x in L)/pn:.0f}%"
    if hn: s+=f" 被包夾時 {100*sum(x.get('ho',0) for x in L)/hn:.0f}%"
    tr=[x['tr'] for x in L if x.get('tr')]
    if tr: s+=f"｜被包夾 {100*len(tr)/N:.0f}% 的回合，平均 {st.mean(tr):.1f} 秒"
    ct=[c for x in L for c in x.get('ct',[])]
    if ct: s+=f"｜接到球那刻防距 {st.mean(ct):.2f}（{len(ct)} 次，超過 2 公尺 {100*sum(c>2 for c in ct)/len(ct):.0f}%）"
    K=[sum(x['K'][i] for x in L if x.get('K')) for i in range(7)]
    if K[0]: s+=f"｜防守站位：兩人以上靠在持球者旁 {100*K[1]/K[0]:.0f}% 三人以上 {100*K[2]/K[0]:.0f}%，有人被放空 {100*K[3]/K[0]:.0f}% 兩人以上被放空 {100*K[4]/K[0]:.0f}%，離自己的人 {K[5]/max(1,K[6]):.2f}"
    if tw: s+=f"｜收球後 {st.mean(tw):.2f} 秒才有人可傳（超過 2 秒 {100*sum(x>2 for x in tw)/len(tw):.0f}%）"
    if gn: s+=f"｜持球時防距 {sum(x.get('gs',0) for x in L)/gn:.2f}"
    if of: s+=f"｜隊友：有人可傳 {100*sum(x['op'] for x in L)/of:.0f}% 跑動 {sum(x['sp'] for x in L)/of:.2f} 擠在旁邊 {100*sum(x['cr'] for x in L)/of:.0f}% 兩個隊友擠一起 {100*sum(x.get('pr',0) for x in L)/of:.0f}% 籃下空檔機會 {100*sum(bool(x.get('rc')) for x in L)/N:.0f}% 的回合 三人以上都在籃下 {100*sum(x.get('k3',0) for x in L)/of:.0f}%"
    return s
async def main():
    N,seed=int(sys.argv[1]),int(sys.argv[2]); a=sys.argv[3] if len(sys.argv)>3 else 'off'; H=OFF if a=='off' else DEF if a=='def' else a.split(','); opt=json.loads(sys.argv[4]) if len(sys.argv)>4 else {}; out=sys.argv[5] if len(sys.argv)>5 else None; clubs=os.environ.get('CLUBS','0,1'); res=[]
    for auto in (False,True):
        M=[h for h in H if (h=='base')==auto]
        if not M: continue
        async with G(9170+(seed+os.getpid())%300,(300,200),('auto&' if auto else '')+f'manual&botinput&fast&pr=.3&norender&q=900&clubs={clubs}') as g:
            await g.ev("()=>{__g.tick(60,1/60)}"); await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
            for h in M:
                await g.ev("()=>{const g=__g;g.scoutReset&&g.scoutReset()}"); L=[]
                for i in range(0,N,20):
                    L+=[dict(x,h=h) for x in await g.ev(JS,[min(20,N-i),seed*1000+i,h,dict(opt,auto=auto)])]; assert not g.err,g.err[:2]
                print(h.ljust(6),line(L),flush=True); res+=L
                if os.environ.get('WHY'): [print('      ',x['n'],x['why']) for x in L if x.get('to')]
                if out: open(out,'a').write('\n'.join(map(json.dumps,L))+'\n')
    O=[x['ev'] for x in res if x['h'] in OFF]; D=[x['ev'] for x in res if x['h'] in DEF and x['h']!='base']
    if O: print('進攻全部',round(st.mean(O),3),'±',round(st.pstdev(O)/len(O)**.5,3))
    if D: print('防守全部（對手期望得分）',round(st.mean(D),3),'±',round(st.pstdev(D)/len(D)**.5,3))
if __name__=='__main__': asyncio.run(main())
