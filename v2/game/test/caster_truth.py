"""主播說的每一句，跟場上真的發生的事對照；順便量重複的程度。
用法：caster_truth.py [場數=2] [亂數] [每節秒數]。用獨立的紀錄（每格的位置、球、出手、比分）查證，不用轉播程式自己記的事實"""
import asyncio,json,sys,collections,re,os
from play import G
JS=r'''([seed,qlen])=>{const g=__g,S=g.S,b=g.ball;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const NM=Object.keys(g.PID),id=p=>p?NM.indexOf(p.name):-1,out=[],EV=[];window.__cast=[];const rim=p=>S.attack[p.team]*12.725,D=p=>Math.hypot(p.pos.x-rim(p),p.pos.z);
 S.qlen=qlen;g.newGame();let lastS=S.score.slice(),lh=null,ls=null,nS=(window.__shots||[]).length,shot=null,runP=[0,0],lp=null,fouls=new Map();const seq={};
 const ev=(k,o)=>{EV.push({k,t:S.gameT,...o});if(EV.length>4000)EV.shift()};const push=__cast.push.bind(__cast);let dirt=null;
 __cast.push=x=>{if(!/^(~~|--)$/.test(x[2])){const h=b.holder;out.push({t:+x[0].toFixed(1),v:x[1],k:x[2],d:+x[3].toFixed(2),x:x[4],why:x[5]||'',ph:S.phase,q:S.quarter,clk:S.clock,sc:S.score.slice(),shc:S.shotClock,
   h:id(h),hd:h?+D(h).toFixed(1):null,hz:h?+Math.abs(h.pos.z).toFixed(1):null,hu:h?+(12.725-h.pos.x*S.attack[h.team]).toFixed(1):null,post:!!(h&&h.post),ev:EV.filter(e=>S.gameT-e.t<15).map(e=>({...e,ago:+(S.gameT-e.t).toFixed(2)})),pts:Object.fromEntries([...g.roster[0],...g.roster[1]].map(p=>[id(p),[p.st.pts,p.st.tpm,p.st.pf]])),def:S.defense.slice(),poss:S.poss,cl:S.clubs.slice(),gt:S.gameT})}return push(x)};
 let to=0,tpT=-1,tp0=0;for(let i=0;i<60*qlen*14;i++){if(S.phase==='over'&&++to>60*40)break;if(S.phase==='intro')S.introT=99;const h0=b.holder,pf0=new Map([...g.players].map(p=>[p,p.st.pf])),stl0=g.players.map(p=>p.st.stl+p.st.blk*100);
  g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  const h=b.holder;if(h&&S.phase==='live'&&h.team!==tpT){tpT=h.team;tp0=S.gameT}if(h&&h!==lh){ev('hold',{p:id(h),from:id(lh),fd:lh?+D(lh).toFixed(1):0,d:+D(h).toFixed(1),same:!!(lh&&lh.team===h.team)});lh=h;}
  if(h&&S.phase==='live'){const s=S.attack[h.team],dx=rim(h)-h.pos.x,dz=-h.pos.z,l=Math.hypot(dx,dz)||1,into=(h.vel.x*dx+h.vel.z*dz)/l;if(into>2.6&&l<8.4)ev('into',{p:id(h),v:+into.toFixed(1)});const q=g.guardOf(h);if(q){const a=((q.pos.x-h.pos.x)*dx+(q.pos.z-h.pos.z)*dz)/l;if(a<.1&&into>1)ev('past',{p:id(h)})}
   for(const o of g.teams[1-h.team]){if(o===q)continue;const ex=o.pos.x-h.pos.x,ez=o.pos.z-h.pos.z,a=(ex*dx+ez*dz)/l;if(a>0&&Math.hypot(ex,ez)<2.3)ev('helper',{p:id(h)})}}
  g.players.forEach((p,k)=>{const v=p.st.stl+p.st.blk*100;if(k<stl0.length&&v>stl0[k])ev(v-stl0[k]>=100?'blk':'stl',{p:id(p)});if(pf0.has(p)&&p.st.pf>pf0.get(p))ev('foul',{p:id(p),n:p.st.pf})});
  if(b.state==='shot')lh=null;   // 自己投的自己搶回來也算一次「拿到球」
  const W=window.__shots||[];if(W.length>nS){nS=W.length;const w=W[nS-1],sp=b.shot&&b.shot.shooter||h0;shot={w,p:sp,t:S.gameT,c:null,rel:[sp.shotX??sp.pos.x,sp.shotZ??sp.pos.z]};ev('shot',{p:id(sp),g:id(g.guardOf(sp)),kind:w.k,three:!!w.three,cd:w.cd,d:w.d,shc:+S.shotClock.toFixed(1),since:+(S.gameT-tp0).toFixed(1),free:g.teams[sp.team].filter(q=>q!==sp&&q.pos.x*S.attack[sp.team]>0&&Math.min(...g.teams[1-sp.team].map(o=>Math.hypot(o.pos.x-q.pos.x,o.pos.z-q.pos.z)))>1.6).length})}
  if(shot&&!shot.c&&(b.state==='shot'||b.missed)&&b.pos.y>2.7&&b.pos.y<3.5){const X=Math.sign(b.pos.x)*12.725,ex=b.pos.x-X,ez=b.pos.z,e=Math.hypot(ex,ez);if(b.rimTouched&&e<.6){const ux=X-shot.rel[0],uz=-shot.rel[1],l=Math.hypot(ux,uz)||1;shot.c=+((ex*ux+ez*uz)/l).toFixed(2)}}
  for(let t=0;t<2;t++)if(S.score[t]>lastS[t]){const n=S.score[t]-lastS[t],w=W[W.length-1];runP[t]+=n;runP[1-t]=0;ev(S.phase==='ft'||(b.shot&&b.shot.kind==='ft')||n===1?'ftin':'score',{t2:t,n,p:shot?id(shot.p):-1,fin:w&&w.finish||null,kind:w&&w.k,run:runP[t]});if(n>1&&shot){const q=seq[id(shot.p)]=(seq[id(shot.p)]||[]);q.push(1);ev('seq',{p:id(shot.p),s:q.slice(-4).join('')});shot=null}}
  lastS=S.score.slice();if(shot&&(b.missed&&b.pos.y<2.8||b.holder&&S.gameT-shot.t>.3)&&!shot.done){shot.done=1;const q=seq[id(shot.p)]=(seq[id(shot.p)]||[]);q.push(0);ev('miss',{p:id(shot.p),c:shot.c,kind:shot.w.k,three:!!shot.w.three,cd:shot.w.cd,rim:!!b.rimTouched||shot.c!=null})}}
 return [out,S.phase,S.score,NM]}'''
FT={f'F{i}':x[1].split() for i,x in enumerate(json.load(open(__file__.rsplit('/test/',1)[0]+'/src/voice.json'))['live']['F'])}
TKT=dict(xc1='waste',xc2='hasty',xc3='heave',xc4='waste',xb1='bettermate',xt1='tight',xl1='open',axb='good',an1='good')
def judge(o):   # 評語對不對：用這裡自己記的出手（離手時的距離、防守、時間、空著的隊友）重算一次，跟轉播程式的判斷無關
    f=None
    for k in o['k'].split('+'):
        if k in FT: f=FT[k]
        m=re.match(r'T([a-z0-9]+)\.\d',k)
        if m and m[1] in TKT: f=[TKT[m[1]]]
    if not f or o['ph'] in('break','over','timeout'): return []
    R={'open':lambda e:e['cd']>=1.4 or e['kind']!='jump','near3':lambda e:e['cd']>=1.5,'tight':lambda e:e['cd']<=1.7,'three':lambda e:e['three'],'heave':lambda e:e['d']>=10.1,'deep':lambda e:e['d']>=8.6,'waste':lambda e:e['d']>=8.6 and e['shc']>=7.5,'range':lambda e:e['d']<=9.1,
     'good':lambda e:e['d']<=9 and (e['cd']>=1.2 or e['kind']!='jump'),'hasty':lambda e:e['since']<=4.2,'bettermate':lambda e:e['free']>=1,'bad':lambda e:not(e['cd']>2.4 and e['d']<8.4),'dunk':lambda e:e['kind']=='dunk','lay':lambda e:e['kind']=='layup'}
    if not any(t in R for t in f) or 'foul' in f or 'blk' in f: return []
    L=[e for e in o['ev'] if e['k']=='shot']; return [] if any(all(R[t](e) for t in f if t in R) for e in L) else [('評語不合理',' '.join(f),[(e['kind'],e['d'],e['cd'],e['shc'],e['since'],e['free']) for e in L[-2:]])]
def check(o,NM):
    ks=o['k'].split('+'); E=o['ev']; bad=[]
    def last(k,within=6): L=[e for e in E if e['k']==k and e['ago']<=within]; return L[-1] if L else None
    who={o['h']}|{e.get('p') for e in E if e['k'] in('shot','score','miss','stl','blk','foul','seq') and e['ago']<8}|{e.get('p') for e in E if e['k']=='hold' and e['ago']<3.5}|({e.get('g') for e in E if e['k']=='shot'}|{e.get('from') for e in E if e['k']=='hold' and e['ago']<12} if re.search(r'\+F\d',o['k']) else set())
    NUMK={'hi','lo','pt','rb','as','to','tt','tm','rn','sa','fa','sb','pc'}; num=lambda *a:[int(k.split(':')[1]) for k in ks if k.split(':')[0] in a]
    names=[int(k.split(':')[1]) for k in ks if re.match(r'^[a-z0-9]+:\d+$',k) and k.split(':')[0] not in NUMK]
    groups=[re.match(r'^q?([a-zA-Z0-9]+?)(?:\.\d+)?$',k).group(1) if re.match(r'^q?([a-zA-Z0-9]+?)(?:\.\d+)?$',k) else k.split(':')[0] for k in ks]
    G=set(g for g in groups); t=o['x']
    # 轉播整理全場得分時，榜首可能在板凳上。用當下的得分榜核對人名及數字。
    if 'topsc' in G:
        player=str(names[0]) if len(names)==1 else None
        points=num('pt')
        if player not in o['pts'] or o['pts'][player][0]!=max(v[0] for v in o['pts'].values()):
            bad.append('不是得分最高')
        elif points!=[o['pts'][player][0]]:
            bad.append(('得分',points,o['pts'][player]))
        else:
            who.add(names[0])
    sub=G&{'subin','suboff','subs','screen','roll','ft','one','two','three','mvp','top','as','rb','sub_t0','sub_t1'} or o['k'].startswith('sub_t')
    if not sub and not set(ks) & {"x"} and o['ph'] not in('over','break','timeout','intro','replay') and not o['k'].startswith(('T','pl')):
        for n in names:
            if n not in who: bad.append(f'名字 {NM[n]} 跟現在發生的事無關')
    sc=last('score',3.2); ms=last('miss',3); sh=last('shot',2.2)
    if G&{'corner'} and not(o['hz'] and o['hz']>5.6 and o['hu']<3.8): bad.append(('底角',o['hz'],o['hu']))
    if G&{'top'} and 'scored' not in G and not(o['hd'] and o['hd']>5.9 and o['hz']<3.2): bad.append(('弧頂',o['hd'],o['hz']))
    if G&{'wing'} and not(o['hd'] and o['hd']>5.6 and o['hz']>2): bad.append(('側翼',o['hd'],o['hz']))
    if G&{'low'} and not(o['hd'] is not None and o['hd']<3.7): bad.append(('低位',o['hd']))
    if G&{'post'} and not o['post']: bad.append('背框')
    if G&{'drive'} and not last('into',.8): bad.append('沒有在切')
    if G&{'beat'} and not last('past',1.2): bad.append('沒有過人')
    if G&{'help'} and not last('helper',1.2): bad.append('沒有人補')
    if G&{'in3','n3','in3b','deep'} and 'n3' not in G and not(sc and sc['n']==3): bad.append('不是三分')
    if G&{'in2','layin','layopen','layhard','floatin','hookin','fadein','stepin','eurin','revin','lay','put','tipin'} and not(sc and sc['n']==2): bad.append(('不是兩分',sc))
    if G&{'layin','layopen','layhard','eurin','revin','lay'} and not(sc and sc['kind'] in('layup','tip')): bad.append(('不是上籃',sc and sc['kind']))
    if G&{'dunk','dunkfb','dposter','oop','d_one','d_two','d_windmill','d_360','d_reverse'} and not(sh and sh['kind']=='dunk'): bad.append('不是灌籃')
    if G&{'clean'} and not(sc and sc['fin']=='clean'): bad.append(('不是空心',sc and sc['fin']))
    if G&{'bank'} and not(sc and 'bank' in (sc['fin'] or '')): bad.append(('沒擦板',sc and sc['fin']))
    if G&{'rimin','rimin2'} and not(sc and sc['fin'] in('graze','bounce','rattle','bank-rim')): bad.append(('沒彈框',sc and sc['fin']))
    if G&{'short','long','side','rimout','inout','laymiss','miss','air'} and not ms and not(last('shot',1.6) and not sc): bad.append('沒有投不進')
    if ms and ms['c'] is not None:
        if 'short' in G and ms['c']>.05: bad.append(('不是短',ms['c']))
        if 'long' in G and ms['c']<-.05: bad.append(('不是長',ms['c']))
    if 'air' in G and ms and ms['rim']: bad.append('有碰框')
    if G&{'up3','up3cs','up3far'} and not(last('shot',1) or o['h']>=0 or True): pass
    if G&{'reb','oreb'} and not last('hold',1.6): bad.append('沒有人抓到')
    if G&{'blk'} and not last('blk',1.5): bad.append('沒有火鍋')
    if G&{'poke','cut','stl','int'} and not last('stl',1.5): bad.append('沒有抄截')
    d=num('hi','lo')
    if d and 'treb' not in o['k'] and sorted(d,reverse=True)!=sorted(o['sc'],reverse=True): bad.append(('比數',d,o['sc']))
    m=re.match(r'.*up(\d+)_t(\d)',o['k']); side=lambda c:o['cl'].index(int(c))   # 台詞的 _t＝第幾隊（台北 0、高雄 1、新竹 2），換成場上哪一邊
    if m and o['sc'][side(m[2])]-o['sc'][1-side(m[2])]!=int(m[1]): bad.append(('領先',m[0][-7:],o['sc']))
    if num('pt') and names and o['pts'][str(names[0])][0]!=num('pt')[0]: bad.append(('得分',num('pt'),o['pts'][str(names[0])]))
    if num('tm') and names and o['pts'][str(names[0])][1]!=num('tm')[0]: bad.append(('三分數',num('tm'),o['pts'][str(names[0])]))
    m=re.search(r'over_t(\d)|lead_t(\d)',o['k'])
    if m: a=side(m[1] or m[2]); (o['sc'][a]>o['sc'][1-a]) or bad.append('沒有超前')
    if G&{'tie','even'} and o['sc'][0]!=o['sc'][1]: bad.append('不是平手')
    for k in G:
        m=re.match(r'^m([1-6])$',k)
        if m and abs(o['clk']-60*int(m[1]))>8: bad.append(('時間',k,o['clk']))
        m=re.match(r'^qn([1-5])$',k)
        if m and o['q']!=int(m[1]): bad.append(('節次',k,o['q']))
        m=re.match(r'^f([1-5])$',k)
        if m and names and o['pts'][str(names[0])][2]!=int(m[1]): bad.append(('犯規次數',k,o['pts'][str(names[0])][2]))
    if num('rn'):
        s=[e for e in E if e['k'] in('score','ftin')]; (s and s[-1]['run']==num('rn')[0]) or bad.append(('攻勢',num('rn'),s[-1] if s else None))
    s=last('seq',6)
    if G&{'st3'} and not(s and s['s'].endswith('111')): bad.append(('連三',s))
    bad+=judge(o)
    return bad
NOVO=os.environ.get('NOVO')   # 設 1＝還沒錄好的句子也算（只看文字對不對）
async def main():
    N=int(sys.argv[1]) if len(sys.argv)>1 else 2; seed=int(sys.argv[2]) if len(sys.argv)>2 else 11; ql=int(sys.argv[3]) if len(sys.argv)>3 else 120; tot=bad=0; W=[]
    for n in range(N):
        async with G(9420+n,(520,300),'auto&manual&fast&pr=.3&norender'+('' if NOVO else '&vo')) as g:
            if not NOVO: await g.pg.wait_for_function("()=>{if(!window.__bt){window.__bt=1;__g.booth()}return ['A_l','A_u','C_l','D_l','A_g','A_n','A_s','C_s','D_s','A_d','C_d','D_d'].every(k=>__g.VO.P[k])}",timeout=90000)
            out,ph,sc,NM=await g.ev(JS,[seed+n*7,ql]); assert not g.err,g.err[:3]
            used=collections.Counter(); at={}; near=0; say=0; ph_=collections.defaultdict(list)
            for o in out:
                b=check(o,NM); tot+=1; say+=o['d']
                if b: bad+=1; W.append(o); print('✗',o['t'],o['x'],o['k'],b,o['ph'],flush=True)
                for k in o['k'].split('+'):
                    if re.match(r'^(n|nk|nm|nx|hi|lo):',k) or k.startswith('Tb.'): continue
                    if k in at and o['t']-at[k]<30 and o['ph'] in('live','dead','inbound'): near+=1; ph_[k].append(round(o['t']-at[k]))
                    used[k]+=1; at[k]=o['t']
            T=out[-1]['t']; print(f'第 {n+1} 場 {sc}｜{len(out)} 句、{len(used)} 種說法｜開口的時間 {100*say/T:.0f}%｜每分鐘 {60*len(out)/T:.1f} 句｜30 秒內重複 {near} 次｜最多的',[(k,c) for k,c in used.most_common(8)],dict(list(ph_.items())[:8]),flush=True)
            json.dump(out,open(f'/tmp/caster_{n}.json','w'),ensure_ascii=False)
    print(f'查證 {tot} 句，不符事實 {bad} 句'); assert bad<=tot*.01,(bad,tot)
if __name__=='__main__': asyncio.run(main())
