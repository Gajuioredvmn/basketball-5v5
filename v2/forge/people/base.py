"""素體：MakeHuman 底模（CC0）＋五官調整。單位公尺，Y 往上、臉朝 +Z，跟遊戲一樣。"""
import gzip, numpy as np
from pathlib import Path
D=Path('/home/claude/ext/mpfb/src/mpfb/data')
def load():
    V=[];T=[];F=[];FT=[];G=[];g=''
    for l in open(D/'3dobjs/base.obj'):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': T.append([float(x) for x in s[1:3]])
        elif s[0]=='g': g=s[1]
        elif s[0]=='f':
            q=[x.split('/') for x in s[1:]]; F.append([int(x[0])-1 for x in q]); FT.append([int(x[1])-1 if len(x)>1 and x[1] else 0 for x in q]); G.append(g)
    return np.array(V),np.array(T),F,FT,np.array(G)
def target(name):
    p=D/'targets'/(name+'.target.gz')
    i=[];d=[]
    for l in gzip.open(p,'rt'):
        s=l.split()
        if len(s)==4 and s[0][0]!='#': i.append(int(s[0])); d.append([float(x) for x in s[1:]])
    return np.array(i,dtype=int),np.array(d,dtype=float).reshape(-1,3)
MACRO={'macrodetails/asian-male-young':1,'macrodetails/universal-male-young-averagemuscle-averageweight':.45,'macrodetails/universal-male-young-maxmuscle-averageweight':.55}
def shape(V,spec):
    """spec：{項目:-1~1}。成對的項目（decr/incr、in/out、down/up）用負值取前者、正值取後者。"""
    V=V.copy(); miss=[]
    for k,w in {**MACRO,**spec}.items():
        names=[k]
        if '|' in k: a,b=k.rsplit('-',1)[1].split('|'); names=[k.rsplit('-',1)[0]+'-'+(a if w<0 else b)]; w=abs(w)
        if '*' in names[0]: names=[names[0].replace('*',s) for s in 'lr']
        for n in names:
            try: i,d=target(n)
            except FileNotFoundError: miss.append(n); continue
            V[i]+=d*w
    return V*.1,miss
