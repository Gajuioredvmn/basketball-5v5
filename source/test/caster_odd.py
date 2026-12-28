"""亂打的時候，來賓的評語合不合理：剛搶到球就從後場丟、離三分線好幾步就投、被貼住硬投、該傳沒傳、站著不動耗掉二十四秒……
用真的按鍵出手，收集之後 9 秒內的每一句；帶「稱讚選擇」的句子只准出現在真的好的出手（這裡用距離、防守、時間另外算一次）。用法：caster_odd.py [每種幾次] [亂數]"""
import asyncio,json,sys,collections,os
from play import G
JS=r'''([N,seed,sc])=>{const g=__g,S=g.S,b=g.ball,I=g.inp;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const out=[];if(S.phase==='title'){g.newGame();for(let i=0;i<900&&S.phase!=='live';i++){if(S.phase==='intro')S.introT=99;g.tick(1,1/60)}}S.diff=1;S.mode='game';
 for(let n=0;n<N;n++){if(!sc.keep||!n)g.pbpReset&&g.pbpReset();g.resetPossession(0,'man',null);S.quarter=sc.q||2;S.qlen=180;S.clock=sc.clk||100;S.score=sc.score||[20,20];const p=g.teams[0][sc.who??1],s=S.attack[0],bx=s*12.725;
  if(sc.d!=null){const a=sc.a??0,x=bx-s*Math.cos(a)*sc.d,z=Math.sin(a)*Math.min(sc.d,6.6);p.pos.set(Math.max(-13.6,Math.min(13.6,x)),0,z);p.A.an.place(p.pos.x,p.pos.z,Math.atan2(bx-p.pos.x,-p.pos.z));
   if(sc.reb){S.poss=1;g.LV.po=null;const h=b.holder;if(h){h.A.drop();b.holder=null}g.giveBall(p,'rebound')}else{const h=b.holder;if(h&&h!==p){h.A.drop();b.holder=null}g.giveBall(p,'pass')}
   for(const q of g.teams[1]){const e=Math.hypot(q.pos.x-p.pos.x,q.pos.z-p.pos.z);if(e<(sc.clear||0)){const k=(sc.clear||0)/(e||.1);q.pos.x=p.pos.x+(q.pos.x-p.pos.x)*k+.01;q.pos.z=p.pos.z+(q.pos.z-p.pos.z)*k;q.A.an.place(q.pos.x,q.pos.z,q.facing)}}
   if(sc.tight){const q=g.teams[1][sc.who??1];q.pos.set(p.pos.x+s*.85,0,p.pos.z*.97);q.A.an.place(q.pos.x,q.pos.z,-s*Math.PI/2)}}
  g.setCtrl(p);S.shotClock=sc.shc??20;S.phase='live';S.fc=p.pos.x*s>0;p.forceMake=sc.make??false;window.__cast=[];const T0=S.gameT;let t=0,down=0,info=null,s0=(window.__shots||[]).length;I.x=I.z=I.mag=0;I.b1=I.b2=false;I.sprintHeld=false;
  for(let f=0;f<60*(sc.idle?26:11);f++){t+=1/60;I.b1Down=I.b1Up=I.b2Down=false;if(!sc.idle&&!down&&t>(sc.wait??.35)&&b.holder===p){down=t;I.b1Down=true;I.b1=true}if(I.b1&&(p.sh&&p.sh.R>0&&p.sh.t>=p.sh.T-.09||t-down>1.5)){I.b1=false;I.b1Up=true}if(sc.make!=null)p.forceMake=p.released?null:sc.make;else if(!p.released)p.forceMake=false;
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}const W=window.__shots||[];if(!info&&W.length>s0){const w=W[W.length-1];info={d:w.d,cd:w.cd,three:w.three,k:w.k,make:w.make,shc:+S.shotClock.toFixed(1),since:+(S.gameT-T0).toFixed(1)}}if(info&&S.gameT-T0>info.since+7.5)break}
  out.push({info,L:__cast.filter(x=>!/^(~~|--)$/.test(x[2])).map(x=>[x[1],x[2],x[4],x[5]||''])})}
 return out}'''
SC={'搶到籃板馬上丟超遠三分':dict(d=11.6,reb=1,clear=3,wait=.25),'同一個人一直亂投':dict(d=12,clear=3,wait=.5,keep=1),'後場搶到就丟':dict(d=25,reb=1,clear=3),'中線搶到就丟':dict(d=14,reb=1,clear=3),'離三分線四步':dict(d=11.2,clear=3,wait=.8),'離三分線兩步':dict(d=9.5,clear=3,wait=.8),'空檔三分':dict(d=7.7,a=.5,clear=3,wait=.3),'被貼住的三分':dict(d=7.8,tight=1,wait=.3),
 '被貼住的中距離':dict(d=5.2,tight=1,wait=.3,who=3),'遠投進了':dict(d=13,reb=1,clear=3,make=True),'時間到才丟':dict(d=12,clear=3,shc=2.3,wait=.3),'站著不動':dict(idle=1,d=10,clear=2)}
PRAISE=['機會是好的','下次還是要投','選擇其實','下次一樣要投','選擇很聰明','這球好可惜','回家會睡不著','平常會進','時機抓得很好','不敢相信。','防守守得好']
BADOK=['沒有必要','看錯時間','球權送','以為他要傳球','棒球','不能常常投','太急','還沒有站好','應該要傳','沒有看到','不太好','貪心','往前兩步','往前一點點','太勉強','勉強','不用急','急','多傳一次','丟丟看','碰碰運氣','距離','差太遠','差很多','超遠','中線','半場','後場']
NOVO=os.environ.get('NOVO')   # 設 1＝還沒錄好的句子也算（只看文字對不對）
async def main():
    N=int(sys.argv[1]) if len(sys.argv)>1 else 6; seed=int(sys.argv[2]) if len(sys.argv)>2 else 3; bad=[]
    async with G(9540,(520,300),'manual&fast&pr=.3&norender&botinput'+('' if NOVO else '&vo')) as g:
        if not NOVO: await g.pg.wait_for_function("()=>{if(!window.__bt){window.__bt=1;__g.booth()}return ['A_l','C_l','D_l','A_g','C_s','D_s','C_d','D_d'].every(k=>__g.VO.P[k])}",timeout=90000)
        for nm,sc in SC.items():
            R=await g.ev(JS,[N,seed,sc]); assert not g.err,g.err[:2]; print('##',nm,flush=True)
            for x in R:
                i=x['info']; good=bool(i and i['d']<=8.7 and i['cd']>1.3 and i['since']>0); L=[l for l in x['L'] if not l[1].startswith(('Ty','Tb'))]
                print('  ',i and f"{i['d']}公尺 防守{i['cd']} 剩{i['shc']}秒 {'進' if i['make'] else '沒進'}",'｜',' / '.join(f'{v}{t}' for v,k,t,w in L)[:260])
                for v,k,t,w in L:
                    if any(p in t for p in PRAISE) and not good and not(i and w and (' in' in ' '+w)!=bool(i['make'])): bad.append((nm,t,i,w)); print('   ✗ 不該稱讚：',t,w)
    print('不合理的評語',len(bad)); assert not bad,bad[:3]
if __name__=='__main__': asyncio.run(main())
