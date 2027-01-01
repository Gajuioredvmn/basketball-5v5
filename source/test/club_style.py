"""每一隊標榜的特色是不是真的打得出來：電腦對電腦打很多場，只看對手那一側（電腦完整操作的那一隊），一隊印一行。
用法：python3 club_style.py 場數 我方,對手 [我方,對手 …]　例：python3 club_style.py 12 0,1 0,2 0,3 0,4 0,5 1,0
要比就拿同一個我方去比；一隊至少二十場，差距才看得準（十場左右命中率會有五個百分點的運氣）。LITE＝不算只影響畫面的動作修正，一場約十幾秒。"""
import sys, asyncio, json, os
from play import *
JS='''([seed,no,ql])=>{const DT=1/30,g=__g,S=g.S;globalThis.LITE=1;globalThis.NOCLUB=no;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=ql;S.diff=1;g.newGame();const L=[],MV={};let sh=null,pt=0,prs=[0,0],liv=[0,0];let sc0=[0,0];const lm=new Map(),pas=[0,0],post=[0,0],fb=[0,0],pal=[0,0];let lh=null;for(let i=0;i<60*60*14;i++){if(S.phase==='over')break;if(S.phase==='intro')S.introT=99;const sc=S.shotClock;g.tick(1,DT);if(g.CIN.p){g.CIN.skip=true;g.cineStep(DT)}
 if(S.phase==='live'){liv[1-S.poss]+=DT;if(S.defense[1-S.poss]==='press')prs[1-S.poss]+=DT}
 for(const t of [0,1])if(S.score[t]!==sc0[t]){const k=S.score[t]-sc0[t];sc0[t]=S.score[t];if(k>1&&L.length&&L[L.length-1][0]===t)L[L.length-1][8]=1}
 {const h=g.ball.holder;if(h){if(lh&&h!==lh&&h.team===lh.team&&S.phase==='live')pas[h.team]++;lh=h;if(S.phase==='live'&&h.post){if(!h._pp){h._pp=1;post[h.team]++}}else h._pp=0}}
 for(const p of g.players){const m=p.mv||p.sbk;if(m&&lm.get(p)!==m){lm.set(p,m);const k=p.uid+':'+(p.mv?m.kind:'stepback');MV[k]=(MV[k]||0)+1}}
 if(g.ball.shot&&g.ball.shot!==sh){sh=g.ball.shot;if(sh.team!=null&&S.phase==='live'&&sh.kind!=='ft'){const p=sh.shooter;let cd=9;for(const q of g.players)if(q.team!==p.team&&q.onCourt)cd=Math.min(cd,Math.hypot(q.pos.x-p.pos.x,q.pos.z-p.pos.z));const tr=S.trans&&S.trans.team===p.team;L.push([sh.team,+(24-sc).toFixed(1),sh.three?1:0,+(sh.prob??sh.p??0).toFixed(3),+cd.toFixed(2),p.uid,sh.kind,+Math.hypot(p.pos.x-S.attack[p.team]*12.75,p.pos.z).toFixed(1),0,tr?1:0,g.PLK?0:0])}}}
 return {score:S.score,st:[0,1].map(t=>({...S.stats[t],ast:g.roster[t].reduce((a,p)=>a+p.st.ast,0)})),L,MV,prs,liv,pas,post,clubs:S.clubs,phase:S.phase}}'''
NM = ['台北', '高雄', '新竹', '台中', '台南', '花蓮']
def table(ALL):
    D = {}
    for r in ALL:
        for me in ((1, 0) if os.environ.get('BOTH') else (1,)):   # BOTH=1：兩側都算（兩隊都是電腦打的），場數等於加倍
            ot = 1 - me; c = r['clubs'][me]; d = D.setdefault(c, dict(g=0, w=0, A=[], B=[], st={}, ot={}, p=0, o=0, pas=0, post=0, prs=0, liv=0, off=0)); d['g'] += 1; d['w'] += r['score'][me] > r['score'][ot]; d['p'] += r['score'][me]; d['o'] += r['score'][ot]; d['pas'] += r['pas'][me]; d['post'] += r['post'][me]; d['prs'] += r['prs'][me]; d['liv'] += r['liv'][me]; d['off'] += r['liv'][ot]
            for s in r['L']: d['A' if s[0] == me else 'B'].append(s)
            for k, s in (('st', me), ('ot', ot)):
                for a, b in r['st'][s].items(): d[k][a] = d[k].get(a, 0) + (b or 0)
    P=lambda x:max(1,x['fga']-x.get('oreb',0)+x['tov']+.44*x['fta']); m=lambda L:sum(L)/max(1,len(L)); med=lambda L:sorted(L)[len(L)//2] if L else 0
    print('隊   場/勝 | 每波得 三分占 出手秒 籃下占 快攻占 每波傳 每10秒傳 助攻率 低位 進攻籃板 失誤 單人最多出手占 | 對手命中 對手每波 對手籃下占/命中 防距 逼失誤 緊逼')
    for c,d in sorted(D.items()):
        s,q=d['st'],d['ot']; n={}
        for x in d['A']: n[x[5]]=n.get(x[5],0)+1
        top=max(n.items(),key=lambda x:x[1]) if n else (0,0); rim=[x for x in d['B'] if x[7]<3.2]
        print(f"{NM[c]} {d['g']}/{d['w']} | {d['p']/P(s):.2f} {s['tpa']/max(1,s['fga']):.2f} {med([x[1] for x in d['A']]):.1f} {m([x[7]<3.2 for x in d['A']]):.2f} {m([x[9] for x in d['A']]):.2f} {d['pas']/P(s):.2f} {10*d['pas']/max(1,d['off']):.2f} {s['ast']/max(1,s['fgm']):.2f} {d['post']/P(s):.2f} {s.get('oreb',0)/max(1,s['fga']-s['fgm']):.2f} {s['tov']/d['g']:.1f} {top[0]}:{top[1]/max(1,len(d['A'])):.2f} | {q['fgm']/max(1,q['fga']):.2f} {d['o']/P(q):.2f} {len(rim)/max(1,len(d['B'])):.2f}/{m([x[8]==1 for x in rim]):.2f} {m([min(4,x[4]) for x in d['B']]):.2f} {q['tov']/d['g']:.1f} {d['prs']/max(1,d['liv']):.2f}")

async def main():
    ALL = []
    if sys.argv[1] == 'table': return table([json.loads(l) for f in sys.argv[2:] for l in open(f)])
    for cl in sys.argv[2:]:
        async with G(9400 + os.getpid() % 90, (300, 200), f'auto&manual&fast&pr=.3&norender&clubs={cl}') as g:
            for k in range(int(sys.argv[1])):
                r = await g.ev(JS, [int(os.environ.get('SEED', 1031)) + k * 7, 9, 75]); ALL.append(r)
                if os.environ.get('OUT'): open(os.environ['OUT'], 'a').write(json.dumps(r) + '\n')   # 每場存一行，中途停掉也留得住；看表：club_style.py table 檔案…
    table(ALL)
asyncio.run(main())
