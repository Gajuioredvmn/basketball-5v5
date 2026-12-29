"""隊友聰不聰明：假玩家打整場（會想一下、傳球、切入、站著運球，防守時追一下球），一段一段檢查四個電腦隊友在做什麼，跟對手那四個比。
mates.py [分鐘=6] [種子=1] [JSON 選項] [輸出檔]　輸出每分鐘（或每次）發生幾次笨動作；輸出檔存每一次的軌跡，用 mates_plot.py 畫俯視圖"""
import sys,asyncio,json,os; from play import G
JS=r'''([T,seed,first,opt])=>{const g=__g,S=g.S,b=g.ball,I=g.inp,W=window,hy=Math.hypot;Object.assign(globalThis,opt.globals||{});globalThis.LITE=1;
 if(first){let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};let o=seed*131+7;W.__r=()=>{o=(o*16807)%2147483647;return o/2147483647};W.__M={n:{},t:{},ex:[],buf:[],st:new Map(),bot:{mode:'think',t:0,until:1},sh:0,time:0};document.getElementById('start').click()}
 const M=W.__M,R=W.__r,B=M.bot,near=(q,t)=>{let m=9;for(const o of g.teams[t])if(o!==q&&!o.fallen)m=Math.min(m,hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z));return m};
 const cnt=(k,side,v=1)=>{const o=M.n[k]||(M.n[k]=[0,0]);o[side]+=v};const time=(k,side,dt)=>{const o=M.t[k]||(M.t[k]=[0,0]);o[side]+=dt};
 const flag=(k,q,side,on,hold,info)=>{const key=k+q.uid;let c=M.st.get(key);if(!on){if(c)M.st.delete(key);return}if(!c){c={t:0};M.st.set(key,c)}c.t+=1/60;if(c.t>=hold&&!c.hit){c.hit=1;cnt(k,side);if(side===0&&M.ex.length<400)M.ex.push({k,who:q.name+q.role,gt:+S.gameT.toFixed(1),info:info||'',buf:M.buf.slice(-40)})}};
 const lane=(p,q,t)=>{const ex=q.pos.x-p.pos.x,ez=q.pos.z-p.pos.z,L=hy(ex,ez)||1;for(const o of g.teams[1-t]){const dx=o.pos.x-p.pos.x,dz=o.pos.z-p.pos.z,u=(dx*ex+dz*ez)/L;if(u<.5||u>L-.3)continue;if(Math.abs(dx*ez-dz*ex)/L<.62)return false}return true};
 for(let i=0;i<T*60;i++){M.time+=1/60;const c=g.ctrl,h=b.holder,live=S.phase==='live';I.x=I.z=I.mag=0;I.sprintHeld=false;I.b1Down=I.b1Up=I.b2Down=I.b4Down=false;I.passLob=false;
  const go=(p,x,z,sp,m)=>{x=Math.max(-13.4,Math.min(13.4,x));z=Math.max(-6.4,Math.min(6.4,z));const dx=x-p.pos.x,dz=z-p.pos.z,l=hy(dx,dz);if(l>.35){I.x=dx/l;I.z=dz/l;I.mag=m||1;I.sprintHeld=!!sp}return l};
  if(S.phase==='intro')S.introT=99;if(S.phase==='break'){const e=document.getElementById('brkBtn');e&&e.click()}if(S.phase==='timeout'){S.showT=0;const e=document.getElementById('subGo');e&&e.click()}if(S.phase==='over')g.newGame();
  if(S.phase==='inbound'&&S.ib&&S.ib.team===0&&!opt.auto){B.ibT=(B.ibT||0)+1/60;if(B.ibT>.9&&i%20===0)I.b2Down=true}else B.ibT=0;
  if(c&&live&&!opt.auto){B.t+=1/60;const s=S.attack[0],bx=s*12.725,D=q=>hy(q.pos.x-bx,q.pos.z);
   if(h===c){if(B.h!==c){B.h=c;B.mode='think';B.t=0;B.until=.5+R()*1.8;B.side=R()<.5?1:-1}
    const d=D(c),cd=near(c,1);if(I.b1){if(c.sh&&c.sh.R>0&&c.sh.t>=c.sh.T+1.4*c.sh.win||B.t>1.5){I.b1=false;I.b1Up=true}if(d<4)go(c,bx,0,false)}
    else if(!S.fc)go(c,bx-s*8,c.pos.z*.6,true,1);
    else if(!c.action){if(B.mode==='think'){go(c,bx-s*(7.6+B.side*.4),c.pos.z+B.side*1.2,false,.45);if(cd>2&&d<8&&B.t>.4&&R()<.03||S.shotClock<3){I.b1=I.b1Down=true;B.t=0;B.mode='shot'}else if(B.t>B.until){const r=R();B.mode=r<.42?'pass':r<.8?'drive':'think';B.t=0;B.until=.8+R()*1.5;B.side=R()<.5?1:-1}}
     else if(B.mode==='pass'){let q=null,v=-9;for(const m of g.teams[0]){if(m===c||!lane(c,m,0)||(m.pos.x-0)*s<.6)continue;const w=near(m,1)-.12*D(m)+R()*.8;if(w>v){v=w;q=m}}if(q){const dx=q.pos.x-c.pos.x,dz=q.pos.z-c.pos.z,l=hy(dx,dz);I.x=dx/l;I.z=dz/l;I.mag=1;I.b2Down=true;B.mode='think';B.t=0;B.until=1;cnt('玩家傳球',0)}else if(B.t>1.2){B.mode='drive';B.t=0}}
     else if(B.mode==='drive'){if(d<2.8){I.b1=I.b1Down=true;B.t=0;B.mode='shot'}else if(B.t>2.6||cd<.7&&R()<.02){B.mode='pass';B.t=0}else go(c,bx-s*.9,d>5?B.side*2.2:0,true)}
     else{B.mode='think';B.t=0;B.until=1}}}
   else{B.h=null;if(I.b1){I.b1=false;I.b1Up=true}
    if(h&&h.team===1){const os=S.attack[1],ox=os*12.725,m=g.teams[1].find(q=>g.guardOf(q)===c)||g.teams[1][c.idx];if(B.dt==null||S.gameT>B.dt){B.dt=S.gameT+1+R()*3;B.dm=R()<.3?'chase':R()<.15?'idle':'man'}
      if(B.dm==='chase')go(c,h.pos.x,h.pos.z,hy(h.pos.x-c.pos.x,h.pos.z-c.pos.z)>3);else if(B.dm==='man'){const k=m===h?.13:.22;go(c,m.pos.x+(ox-m.pos.x)*k,m.pos.z*(1-k),hy(m.pos.x-c.pos.x,m.pos.z-c.pos.z)>3)}if(h===m&&h.action==='shoot'&&R()<.03)I.b1Down=true}
    else if(!h&&b.state==='loose'){go(c,b.pos.x,b.pos.z,true)}}}
  const sh0=b.shot;try{g.tick(1,1/60)}catch(e){W.__err=String(e.stack).slice(0,300);break}if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(i%15===0){M.buf.push([+S.gameT.toFixed(2),+b.pos.x.toFixed(1),+b.pos.z.toFixed(1),b.holder?b.holder.uid:0,S.poss,g.ctrl?g.ctrl.uid:0,...g.teams.flat().map(q=>[q.uid,+q.pos.x.toFixed(1),+q.pos.z.toFixed(1)])]);if(M.buf.length>60)M.buf.shift()}
  {if(globalThis.__viol==null)globalThis.__viol='';if(globalThis.__viol){cnt('違例:'+globalThis.__viol.replace(/ .*/,''),S.poss===0?1:0);globalThis.__viol=''}
   if(b.holder){const t=b.holder.team;if(M.lt!=null&&M.lt!==t&&M.lp){const w=S.stats[t].stl>M.stl[t]?'被抄':M.shotSince?'投籃後':'其他';cnt('丟球權:'+w+(M.lpass&&S.gameT-M.lpass<2&&!M.shotSince?'（傳球）':''),1-t)}if(M.lt!==t)M.shotSince=0;M.lt=t;M.lp=1;M.stl=[S.stats[0].stl,S.stats[1].stl]}if(b.state==='pass')M.lpass=S.gameT;if(b.shot&&b.state==='shot')M.shotSince=1}
  if(S.phase!=='live')continue;const H=b.holder;
  for(const t of [0,1]){const s=S.attack[t],bx=s*12.725,D=q=>hy(q.pos.x-bx,q.pos.z),os=S.attack[1-t],ox=os*12.725,OD=q=>hy(q.pos.x-ox,q.pos.z),me=q=>q===g.ctrl&&!opt.auto;
   if(H&&H.team===t&&S.fc&&!S.trans){time('進攻',t,1/60);const sc=S.screen[t],hv=hy(H.vel.x,H.vel.z),hd=D(H),ux=(bx-H.pos.x)/(hd||1),uz=-H.pos.z/(hd||1),into=H.vel.x*ux+H.vel.z*uz;
    for(const q of g.teams[t]){if(q===H||me(q))continue;const n=near(q,1-t),v=hy(q.vel.x,q.vel.z),d=D(q),isSc=sc&&sc.screener===q;
     flag('站著發呆（被守住還不動）',q,t,v<.5&&n<1.7&&!isSc&&!q.post&&d>2,2.2);
     flag('站在太遠沒威脅',q,t,d>9.6&&v<1.5,1.5);
     const ex=q.pos.x-H.pos.x,ez=q.pos.z-H.pos.z,al=ex*ux+ez*uz,la=Math.abs(ex*uz-ez*ux);flag('擋在切入路線上',q,t,into>2&&al>.4&&al<4&&la<1.1&&!isSc,.25);
     for(const o of g.teams[t])if(o!==q&&o!==H&&o.uid>q.uid&&!me(o))flag('兩個隊友擠在一起',q,t,hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z)<1.9&&!(sc&&(sc.screener===q||sc.screener===o)),1);
     {let rt=9;const rx=bx-s*1,l=hy(rx-q.pos.x,q.pos.z);for(const o of g.teams[1-t]){const e=hy(o.pos.x-rx,o.pos.z);rt=Math.min(rt,e)}flag('籃下空著卻沒切',q,t,d<8.5&&d>3.5&&rt>l+.4&&!(q.cutting>0)&&v<2.5&&hd>5&&lane(H,q,t),.9)}
     flag('空檔但傳球路線被擋',q,t,n>2&&d<8.6&&!lane(H,q,t)&&v<1,1.2)}
    flag('持球人被貼住沒人可傳',H,t,near(H,1-t)<1.3&&!g.teams[t].some(m=>m!==H&&near(m,1-t)>1.6&&D(m)<9&&lane(H,m,t)),1.2);
   }
   if(H&&H.team===1-t&&S.fc&&!S.trans){time('防守',t,1/60);const hs=S.helpRot&&S.helpRot[t],lm=S.lowMan;for(const m of g.teams[1-t]){if(m===H)continue;const q=g.guardOf(m);if(!q||me(q))continue;const e=hy(q.pos.x-m.pos.x,q.pos.z-m.pos.z),d=OD(m);
      flag('自己的人在籃下沒人守',q,t,d<3.2&&near(m,t)>1.7&&!(hs&&hs.helper===q),.5);flag('射手完全沒人守',q,t,d>6.2&&d<8.8&&m.three>=.95&&near(m,t)>3.6,1)}
     const g0=g.guardOf(H);if(g0&&!me(g0))flag('持球人沒人守',g0,t,OD(H)<8.8&&near(H,t)>2.6,.6);
     for(const q of g.teams[t])for(const o of g.teams[t])if(o.uid>q.uid&&!me(q)&&!me(o))flag('兩個隊友守同一個人',q,t,g.teams[1-t].some(m=>m!==H&&hy(m.pos.x-q.pos.x,m.pos.z-q.pos.z)<1.6&&hy(m.pos.x-o.pos.x,m.pos.z-o.pos.z)<1.6)&&hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z)<2.2,1)}
   if(b.state==='loose'&&!b.holder){for(const q of g.teams[t]){if(me(q))continue;const e=hy(b.pos.x-q.pos.x,b.pos.z-q.pos.z);flag('球在旁邊不去撿',q,t,e<2.4&&b.pos.y<1.4&&hy(q.vel.x,q.vel.z)<1&&!q.action&&!g.teams[t].some(o=>o!==q&&hy(b.pos.x-o.pos.x,b.pos.z-o.pos.z)<e),.35)}}
  }
  if(b.shot&&b.shot!==M.sh){M.sh=b.shot;const z=b.shot,t=z.team,p=z.shooter;if(p&&z.kind!=='ft'){const dt=1-t,d=hy(p.pos.x-S.attack[t]*12.725,p.pos.z),n=near(p,dt);cnt(d<2.8?'對手籃下出手':'對手外線出手',dt);if(d<2.8&&n>1.4)cnt('對手籃下沒人封',dt);if(d>=2.8&&n>2.2)cnt('對手外線大空檔',dt);
    for(const m of g.teams[t]){if(m===p)continue;const q=g.guardOf(m);if(!q||q===g.ctrl)continue;const a=hy(m.pos.x-S.attack[t]*12.725,m.pos.z);if(a<4.5){cnt('搶籃板卡位機會',dt);if(hy(q.pos.x-S.attack[t]*12.725,q.pos.z)>a)cnt('沒卡到位',dt)}}}}
 }return W.__err||null}'''
async def main():
    mi=float(sys.argv[1]) if len(sys.argv)>1 else 6; sd=int(sys.argv[2]) if len(sys.argv)>2 else 1; opt=json.loads(sys.argv[3]) if len(sys.argv)>3 else {}; out=sys.argv[4] if len(sys.argv)>4 else None
    async with G(9180+(sd+os.getpid())%300,(300,200),('auto&' if opt.get('auto') else '')+'manual&botinput&fast&pr=.3&norender&q=300&clubs='+os.environ.get('CLUBS','0,1')) as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
        for i in range(int(mi*2)):
            e=await g.ev(JS,[30,sd,i==0,opt]); assert not e,e
        M=await g.ev('()=>{const M=window.__M;return {n:M.n,t:M.t,ex:M.ex,time:M.time,score:__g.S.score,st:__g.S.stats}}'); assert not g.err,g.err[:2]
    if out: json.dump(M,open(out,'w'),ensure_ascii=False)
    show(M)
def show(M):
    at,dt=M['t'].get('進攻',[1,1]),M['t'].get('防守',[1,1]); n=M['n']; print('比分',M['score'],'進攻秒數',[round(x) for x in at],'防守秒數',[round(x) for x in dt])
    A=['站著發呆（被守住還不動）','站在太遠沒威脅','擋在切入路線上','兩個隊友擠在一起','籃下空著卻沒切','空檔但傳球路線被擋','持球人被貼住沒人可傳']; D=['自己的人在籃下沒人守','射手完全沒人守','持球人沒人守','兩個隊友守同一個人']
    for L,t in ((A,at),(D,dt)):
        for k in L: v=n.get(k,[0,0]); print(f"  {k:16s} 我方隊友 {60*v[0]/max(1,t[0]):.1f}／分　對手 {60*v[1]/max(1,t[1]):.1f}／分")
    r=lambda a,b,i:f"{100*n.get(a,[0,0])[i]/max(1,n.get(b,[0,0])[i]):.0f}%（{n.get(b,[0,0])[i]}）"
    for a,b in (('對手籃下沒人封','對手籃下出手'),('對手外線大空檔','對手外線出手'),('沒卡到位','搶籃板卡位機會')): print('  ',a,'我方守',r(a,b,0),'　對手守',r(a,b,1))
    print('  ',{k:v for k,v in n.items() if ':' in k}); print('  ',M.get('st'))
    print('   球在旁邊不去撿',n.get('球在旁邊不去撿',[0,0]))
if __name__=='__main__': asyncio.run(main())
