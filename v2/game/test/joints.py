# 關節有沒有超過真人的活動範圍：脖子、腰、膝蓋、手肘、髖、腳踝、整個人的傾斜、轉身速度、倒著或橫著跑太快   joints.py 分鐘 種子 [user]
from play import *
JS = r'''([N,user])=>{const g=__g,S=g.S,W=window,R=W.__jt=W.__jt||{n:0,by:{},tot:{}},db=g.db,I=g.inp,DEG=57.2958;
 const inv=(q,v)=>{const x=-q[0],y=-q[1],z=-q[2],w=q[3],tx=2*(y*v[2]-z*v[1]),ty=2*(z*v[0]-x*v[2]),tz=2*(x*v[1]-y*v[0]);return [v[0]+w*tx+y*tz-z*ty,v[1]+w*ty+z*tx-x*tz,v[2]+w*tz+x*ty-y*tx];};
 const rot=(q,v)=>inv([-q[0],-q[1],-q[2],q[3]],v),D=(b,i)=>[b.D[i*4],b.D[i*4+1],b.D[i*4+2],b.D[i*4+3]],P=(b,i)=>[b.P[i*3],b.P[i*3+1],b.P[i*3+2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],un=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
 // 子骨頭相對父骨頭：轉（繞自己的上軸）、前後、左右（度）
 const ypr=(b,p,c)=>{const q=D(b,p),f=inv(q,rot(D(b,c),[0,0,1])),u=inv(q,rot(D(b,c),[0,1,0]));return [Math.atan2(f[0],f[2])*DEG,Math.atan2(u[2],u[1])*DEG,Math.atan2(u[0],u[1])*DEG];};
 const all=()=>[...g.players.map(p=>['場上',p]),...g.refs.map(p=>['裁判',p]),...g.side.coaches.map(p=>['教練',p]),...[...g.roster[0],...g.roster[1]].filter(p=>!p.onCourt&&p.A).map(p=>['板凳',p]),...g.side.dancers.map(p=>['啦啦隊',p]),...g.crew.map(p=>['主播',p])];
 const last=W.__jl=W.__jl||new Map();
 for(let i=0;i<N;i++){if(user&&i%36===0){const a=Math.random()*6.283,on=Math.random()<.8;I.x=on?Math.cos(a):0;I.z=on?Math.sin(a):0;I.mag=on?1:0;I.sprintHeld=Math.random()<.3;if(Math.random()<.4)I.b4Down=true;if(Math.random()<.05)I.b2Down=true;if(Math.random()<.08){I.b1Down=true;I.b1=true;}else if(I.b1){I.b1=false;I.b1Up=true;}}
  g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(i%2)continue;
  for(const [gr,p] of all()){if(!p.A||p.hidden)continue;const b=p.A.body,an=p.A.an,cl=an.act?an.act.name:db.clips[db.cid[an.f|0]].n,nm=(gr==='場上'?'':gr+' ')+(an.ov&&an.ov.w>.4?'ov:'+an.ov.name+' ':'')+(p.action||'~'+p.A.mode)+':'+cl;R.n++;R.tot[nm]=(R.tot[nm]||0)+1;const add=(k,v)=>{const o=R.by[k]=R.by[k]||{n:0,c:{}};o.n++;const q=o.c[nm]=o.c[nm]||[0,0,''];q[0]++;if(Math.abs(v)>Math.abs(q[1])){q[1]=+v.toFixed(0);q[2]=(p.num??'')+'@'+Math.round(an.f-(an.act?an.act.c.s:db.clips[db.cid[an.f|0]].s));}};
   const nk=ypr(b,3,5);if(Math.abs(nk[1])>66)nk[0]=nk[2]=0;if(Math.abs(nk[0])>82)add('脖子左右轉>82',nk[0]);if(nk[1]>68||nk[1]<-72)add('脖子低頭>68/仰頭>72',nk[1]);if(Math.abs(nk[2])>48)add('脖子歪>48',nk[2]);
   const sp=ypr(b,0,3);if(Math.abs(sp[1])>66)sp[0]=sp[2]=0;if(Math.abs(sp[0])>58)add('腰扭轉>58',sp[0]);if(sp[1]>95||sp[1]<-42)add('腰前彎>95/後仰>42',sp[1]);if(Math.abs(sp[2])>45)add('腰側彎>45',sp[2]);
   for(const h of [0,1]){const u=h?18:14,s=h?-1:1;const th=un(sub(P(b,u+1),P(b,u))),sh=un(sub(P(b,u+2),P(b,u+1))),q=D(b,u),l=inv(q,sh);const fl=Math.acos(Math.max(-1,Math.min(1,th[0]*sh[0]+th[1]*sh[1]+th[2]*sh[2])))*DEG;if(l[2]>.10&&fl>7)add('膝蓋往前折',fl);if(Math.abs(l[0])>.30&&fl>18)add('膝蓋往旁邊折',Math.asin(l[0])*DEG);if(fl>150)add('膝蓋彎>150',fl);
    const hp=inv(D(b,0),th),abd=Math.atan2(hp[0]*s,-hp[1])*DEG,flx=Math.atan2(hp[2],-hp[1])*DEG;if(hp[1]<-.35&&abd>62)add('大腿外張>62',abd);if(hp[1]<-.35&&abd<-38)add('大腿內夾>38',abd);if(flx<-48&&hp[1]<-.2)add('大腿後擺>48',flx);
    const kn=inv(D(b,0),rot(D(b,u+1),[0,0,1])),ky=Math.atan2(kn[0]*s,kn[2])*DEG;if(kn[2]>0&&Math.hypot(kn[0],kn[2])>.5&&(ky>75||ky<-52))add('膝蓋朝外>75/朝內>52',ky);
    const ak=ypr(b,u+1,u+2);if(Math.abs(ak[0])>42)add('腳踝左右轉>42',ak[0]);if(ak[1]<-45)add('腳背勾>45',ak[1]);if(ak[1]>68)add('腳尖壓>68',ak[1]);if(Math.abs(ak[2])>38)add('腳踝側翻>38',ak[2]);
    const a=h?11:7,ua=un(sub(P(b,a+1),P(b,a))),fa=un(sub(P(b,a+2),P(b,a+1))),ef=Math.acos(Math.max(-1,Math.min(1,ua[0]*fa[0]+ua[1]*fa[1]+ua[2]*fa[2])))*DEG;if(ef>152)add('手肘彎>152',ef);const uc=inv(D(b,3),ua);if(uc[0]*s<-.80)add('上臂橫過胸口太多',uc[0]*s*100);if(uc[2]<-.80&&uc[1]<.3)add('上臂往後太多',uc[2]*100);}
   if(gr==='場上'||gr==='裁判'){const v=sub(P(b,5),P(b,0)),t=Math.atan2(Math.hypot(v[0],v[2]),v[1])*DEG;if(t>62&&!['fall','getup','pickup','hang'].includes(p.action)&&!p.fallen)add('整個人歪>62',t);
    const L=last.get(p),y=an.root.yaw,sp2=Math.hypot(p.vel.x,p.vel.z);if(L&&i-L.i===2){let d=y-L.y;d=Math.atan2(Math.sin(d),Math.cos(d));const w=Math.abs(d)*30;if(w>13)add('轉身>13弧度/秒',w);}last.set(p,{y,i});
    const hf=rot(D(b,0),[0,0,1]),mv=(p.vel.x*hf[0]+p.vel.z*hf[2])/(sp2||1)/(Math.hypot(hf[0],hf[2])||1);if(sp2>4.6&&mv<.25&&!an.act)add('身體沒朝跑的方向（>4.6m/s）',sp2);if(sp2>3.4&&mv<-.5&&!an.act)add('倒退跑>3.4m/s',sp2);}
  }}return 1;}'''
async def main():
    mins = float(sys.argv[1]); user = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    async with G(q=('manual&fast&pr=.3&norender&botinput' if user else 'auto&manual&fast&pr=.3&norender&q=180') + '&seed=' + sys.argv[2], size=(300, 200)) as g:
        if user: await g.ev('()=>{__g.newGame();}')
        for i in range(round(mins * 6)): await g.ev(JS, [600, user])
        r = await g.ev('__jt'); n = r['n']; print('人格數', n)
        for k, o in sorted(r['by'].items(), key=lambda x: -x[1]['n']):
            print(f"{k:22s} {o['n']:6d} {100*o['n']/n:5.2f}%", '｜'.join(f"{a} {q[0]}/{r['tot'][a]} 最大{q[1]} {q[2]}" for a, q in sorted(o['c'].items(), key=lambda x: -x[1][0])[:5]))
        print(g.err[:2])
asyncio.run(main())
