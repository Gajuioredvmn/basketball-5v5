"""新竹隊十個髮型。python3 hairs.py [名字…]"""
from hairlib import *
X_=np.array([1.,0,0]); Y_=np.array([0,1.,0]); Z_=np.array([0,0,1.])
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); deg=np.degrees
def setup(n): H=Head(n); H.line(); H.K=H.C+np.array([0,.90*H.r[1],-.42*H.r[2]]); return H,Style(H,seed=int(n[1:])*7+1)
def reg(H,mar=0,top=None,lo=None):   # 頭皮範圍：髮際線往內縮 mar 度；top＝只取高於這個仰角的
    def f(c,az,el): e=deg(el)-deg(H.hl(az))-mar; ok=sm(-2,2,e); 
    def g(c,az,el):
        ok=(deg(el)-deg(H.hl(az))>mar).astype(float)
        if top is not None: ok*=(deg(el)>(top(az) if callable(top) else top))
        if lo is not None: ok*=(deg(el)<(lo(az) if callable(lo) else lo))
        return ok
    return g
def polar(H,p): d=p-H.C; return np.arctan2(d[:,0],d[:,2]),np.arctan2(d[:,1],np.hypot(d[:,0],d[:,2]))
def whorl(H,p): return nz(p-H.K)
def h1():   # 彭子翔：中分瀏海，兩側和後面推短
    H,S=setup('h1'); k=H.k; S.cap(reg(H,4,top=lambda a:np.where(np.abs(a)>1.1,8+14*(np.abs(a)<2.2),0)))
    r,g=H.roots(250,reg(H,1,top=lambda a:np.where(np.abs(deg(a))<60,0,34)),1); az,el=polar(H,r); sd=np.where(np.abs(r[:,0])<.003,np.sign(g.random(len(r))-.5),np.sign(r[:,0]))[:,None]; fr=sm(-.05*k,.04*k,r[:,2]-H.C[2])[:,None]
    comb=lambda p,t:fr*(X_*sd*(1.05-.95*t)+Z_*(.75*(1-t)-.10)-Y_*(.25+1.7*t))+(1-fr)*(whorl(H,p)*1.+X_*sd*.35-Y_*.5*t)
    L=(.060+.058*fr[:,0]+.012*g.random(len(r)))*k; P=grow(H,r,g,comb,L,lift=.9*fr[:,0]+.35,clear=.002+.006*g.random(len(r)),vol=.009*fr[:,0]*k,grav=.9,noise=.16); S.add(P,(.0052+.0022*g.random(len(r)))*k,'point',kids=1,sway=.55,rng=g)
    S.hla=lambda a:46 if a<48 else 34; S.save('h1',far=3)
def h2():   # 范凱傑：兩側剃光，頂上往後綁一球
    H,S=setup('h2'); k=H.k; top=lambda a:30+8*np.cos(a*2)*0; S.cap(reg(H,10,top=lambda a:40)); S.hla=lambda a:47 if a<50 else 42; D=np.radians(48); Kn=np.array([0,np.sin(D),-np.cos(D)])
    r,g=H.roots(420,reg(H,0,top=top),1); d0=nz(r-H.C); n=len(r); t=np.linspace(0,1,49)[None,:,None]; om=np.arccos(np.clip(d0@Kn,-1,1))[:,None,None]; d=(np.sin((1-t)*om)*d0[:,None]+np.sin(t*om)*Kn)/np.maximum(np.sin(om),1e-4); d=nz(d); _,R=H.rad(H.C+d); j=.0015+.004*g.random((n,1)); P=H.C+d*(R+j+.010*k*np.sin(np.pi*t[...,0])**.7*np.minimum(1,om[:,0]/1.2)+.006*t[...,0]**4)[...,None]; P[:,0]=r-H.normal(r)*.002
    P=P[:,np.round(np.linspace(0,48,NG)).astype(int)]; S.add(P,(.0030+.0018*g.random(n))*k,'blunt',hr=.34,sway=.02,vb=.8,rng=g)
    # 髮球：一圈一圈繞，外面留幾撮短尾
    b=H.C+Kn*(H.rad((H.C+Kn)[None])[1][0]+.022*k); u=nz(np.cross(Kn,X_)); v=X_; m=70; ph=g.random(m)*6.28; el=np.arccos(g.random(m)*1.7-.7); t=np.linspace(0,1,NG)[None]; a=ph[:,None]+t*(2.2+1.4*g.random((m,1))); e=el[:,None]+(g.random((m,1))-.5)*.9*t; q=(np.sin(e)*np.cos(a))[...,None]*u+(np.sin(e)*np.sin(a))[...,None]*v+np.cos(e)[...,None]*Kn; rb=(.026+.004*g.random((m,1)))*k; P=b+q*rb[...,None]*np.array([1.05,1,1]); S.add(P,(.0062+.002*g.random(m))*k,'blunt',hr=.45,sway=.04,va=.3,vb=.9,rng=g,up=nz(q))
    r=np.repeat(b[None],16,0); ph=g.random(16)*6.28; q=nz(Kn*.9+u*np.cos(ph)[:,None]+v*np.sin(ph)[:,None]); t=np.linspace(0,1,NG)[None,:,None]; P=r[:,None]+q[:,None]*(.018+.030*t)*k-Y_*(t**2*.012*k); S.add(P,.0032*k,'point',sway=.3,rng=g,up=np.repeat(nz(np.cross(q,X_+.1))[:,None],NG,1)); S.save('h2',far=3)
def h3():   # 曾宥廷：中長微捲狼尾
    H,S=setup('h3'); k=H.k; S.cap(reg(H,8));  r,g=H.roots(330,reg(H,0),1); az,el=polar(H,r); fr=sm(1.25,.5,np.abs(az))*sm(20,45,deg(el)); bk=sm(1.9,2.6,np.abs(az)); lo=sm(20,-30,deg(el)); sd=np.sign(r[:,0]+.012*k)[:,None]
    comb=lambda p,t:whorl(H,p)*(1-.4*fr[:,None])+X_*sd*(.75*fr[:,None])*(.3+t)-Y_*(.35+.7*t)+Z_*fr[:,None]*.35*(1-t)
    L=(.075+.020*fr+.022*bk*lo+.018*g.random(len(r)))*k; P=grow(H,r,g,comb,L,lift=.9,clear=.003+.012*g.random(len(r)),vol=(.012+.006*g.random(len(r)))*k,grav=.7,noise=.55,curl=.0042*k,curlf=1.5); S.add(P,(.0058+.0026*g.random(len(r)))*k,'point',kids=1,sway=.8,rng=g); S.save('h3',far=3)
def h4():   # 羅世勳：平頭
    H,S=setup('h4'); k=H.k; S.cap(reg(H,8,top=lambda a:np.where(np.abs(deg(a))<70,0,26)),off=.0015); S.hla=lambda a:46 if a<50 else 34; r,g=H.roots(620,reg(H,0,top=lambda a:np.where(np.abs(deg(a))<70,0,22)),1); az,el=polar(H,r); hi=sm(20,55,deg(el)); P=grow(H,r,g,lambda p,t:whorl(H,p)*.6+Z_*.5*hi[:,None]-Y_*.3,(.0055+.0085*hi+.003*g.random(len(r)))*k,lift=1.1+1.6*hi,clear=.0008,noise=.35,ears=False); S.add(P,(.0024+.0010*g.random(len(r)))*k,'tuft',sway=.02,rng=g); S.save('h4',far=3)
def h5():   # 鍾國維：長髮往後綁馬尾
    H,S=setup('h5'); k=H.k; S.cap(reg(H,9));  D=np.radians(16); Kn=np.array([0,np.sin(D),-np.cos(D)]); r,g=H.roots(460,reg(H,0),1); d0=nz(r-H.C); n=len(r); t=np.linspace(0,1,49)[None,:,None]; om=np.arccos(np.clip(d0@Kn,-1,1))[:,None,None]; d=nz((np.sin((1-t)*om)*d0[:,None]+np.sin(t*om)*Kn)/np.maximum(np.sin(om),1e-4)); _,R=H.rad(H.C+d,ears=True); j=.0015+.005*g.random((n,1)); P=H.C+d*(R+j+.007*k*np.sin(np.pi*t[...,0])**.7*np.minimum(1,om[:,0]/1.2)+.008*t[...,0]**4)[...,None]; P[:,0]=r-H.normal(r)*.002; P=P[:,np.round(np.linspace(0,48,NG)).astype(int)]; S.add(P,(.0034+.0018*g.random(n))*k,'blunt',hr=.34,sway=.02,vb=.6,rng=g)
    b=H.C+Kn*(H.rad((H.C+Kn)[None])[1][0]+.010*k); m=70; Lt=.235*k; ax=[b,b+np.array([0,-.012,-.045])*k,b+np.array([0,-.085,-.070])*k,b+np.array([0,-.160,-.066])*k,b+np.array([0,-Lt/k,-.052])*k]; S.j=ax[:4]; S.ch=[dict(b=[0,1,2,3],tip=ax[4])]; A=np.array(ax); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(A,axis=0),axis=1))]; tt=np.linspace(0,1,NG); c=np.stack([np.interp(tt*s[-1],s,A[:,q]) for q in range(3)],1); 
    for _ in range(3): c[1:-1]=(c[:-2]+2*c[1:-1]+c[2:])/4
    T=nz(np.gradient(c,axis=0)); u=np.repeat(X_[None],NG,0); v=nz(np.cross(T,u)); ph=g.random(m)*6.28; rr=np.sqrt(g.random(m)); prof=np.interp(tt,[0,.10,.45,.85,1],[.35,.85,1,.62,.15])*.021*k; ln=.82+.2*g.random(m); P=[]; U=[]
    for i in range(m): q=np.stack([np.interp(tt*ln[i],tt,c[:,z]) for z in range(3)],1); f=np.interp(tt*ln[i],tt,prof)*rr[i]; o=u*np.cos(ph[i]+.8*tt)[:,None]+v*np.sin(ph[i]+.8*tt)[:,None]; P.append(q+o*f[:,None]); U.append(o)
    S.add(np.array(P),(.0062+.002*g.random(m))*k,'point',hr=.45,chain=0,sway=0,va=.35,vb=1,rng=g,up=np.array(U)); S.save('h5',far=3)
def h6():   # 邱品睿：蓬蓬捲毛
    H,S=setup('h6'); k=H.k; S.cap(reg(H,8,top=lambda a:np.where(np.abs(deg(a))>70,14,0))); r,g=H.roots(300,reg(H,0,top=lambda a:np.where(np.abs(deg(a))>70,8,0)),1); az,el=polar(H,r); hi=sm(5,45,deg(el)); P=grow(H,r,g,lambda p,t:whorl(H,p)-Y_*.3,(.030+.028*hi+.010*g.random(len(r)))*k,lift=1.5,clear=.002+.016*hi*g.random(len(r)),vol=.008*k*hi,grav=.35,noise=.7,curl=.0062*k,curlf=1.9); S.add(P,(.0046+.0018*g.random(len(r)))*k,'blunt',hr=.42,sway=.45,rng=g)
    S.hla=lambda a:46 if a<50 else 22; S.save('h6',far=3)
def h7():   # 葉承恩：厚瀏海、耳上蓬鬆
    H,S=setup('h7'); k=H.k; S.cap(reg(H,8,top=lambda a:np.where(np.abs(deg(a))>115,-18,-40))); r,g=H.roots(330,reg(H,0,top=lambda a:np.where(np.abs(deg(a))>115,-24,-40)),1); az,el=polar(H,r); fr=sm(1.35,.7,np.abs(az)); side=sm(.9,1.4,np.abs(az))*sm(2.4,1.9,np.abs(az))
    comb=lambda p,t:whorl(H,p)*1.+Z_*fr[:,None]*(.8*(1-t))+X_*(.22*fr[:,None])-Y_*(.2+1.1*t)
    L=(.046+.056*fr*sm(75,40,deg(el))+.040*sm(45,80,deg(el))-.014*side*sm(40,10,deg(el))+.010*g.random(len(r)))*k; P=grow(H,r,g,comb,L,lift=.85,clear=.003+.008*g.random(len(r)),vol=.011*k,grav=.8,noise=.14); S.add(P,(.0058+.0024*g.random(len(r)))*k,'point',kids=1,sway=.6,rng=g)
    S.hla=lambda a:44 if a<45 else 14 if a<110 else -8; S.save('h7',far=3)
def h8():   # 詹育銘：銀藍色上梳油頭，兩側漸層
    H,S=setup('h8'); k=H.k; top=lambda a:np.where(np.abs(deg(a))<60,0,30); S.cap(reg(H,4,top=lambda a:np.where(np.abs(deg(a))<60,0,34))); r,g=H.roots(270,reg(H,0,top=top),1); az,el=polar(H,r); fz=sm(-.03*k,.075*k,r[:,2]-H.C[2]); sd=np.sign(r[:,0]+.02*k)
    mid=np.exp(-(r[:,0]/(.050*k))**2)
    comb=lambda p,t:-Z_*1.-X_*(np.clip(p[:,0]/(.05*k),-1,1)[:,None]*.30)+Y_*(.45*(fz*mid)[:,None]*(1-t))
    P=grow(H,r,g,comb,(.046+.040*fz*mid+.010*g.random(len(r)))*k,lift=.35+2.6*fz*mid,liftp=1.2,clear=.002+.008*mid*g.random(len(r)),vol=(.004+.032*fz*mid)*k,grav=.1,noise=.20); S.add(P,(.0060+.0026*g.random(len(r)))*k,'point',kids=1,sway=.22,rng=g)
    S.hla=lambda a:47 if a<50 else 40; S.save('h8',far=3)
def h9():   # 溫柏翰：全部往後梳
    H,S=setup('h9'); k=H.k; S.cap(reg(H,8));  r,g=H.roots(420,reg(H,0),1); az,el=polar(H,r); fz=sm(-.05*k,.08*k,r[:,2]-H.C[2]); hi=sm(0,45,deg(el)); lo=sm(1.7,2.4,np.abs(az))
    comb=lambda p,t:-Z_*(1-.8*lo[:,None])-Y_*(.55*(1-hi)[:,None]+.8*lo[:,None]+.35*t)+X_*(np.sign(r[:,0])[:,None]*.10)
    P=grow(H,r,g,comb,(.026+.060*hi+.010*g.random(len(r)))*k*(1-.45*lo*(1-hi)),lift=.25+.7*fz*hi,clear=.002+.005*g.random(len(r)),vol=(.003+.010*fz*hi)*k,grav=.25,noise=.10); S.add(P,(.0040+.0020*g.random(len(r)))*k,'point',hr=.34,kids=1,sway=.10,rng=g); S.save('h9',far=3)
def h10():   # 賴俊豪：刺刺短髮，髮尾染金
    H,S=setup('h10'); k=H.k; S.cap(reg(H,8,top=lambda a:np.where(np.abs(deg(a))>70,18,0))); r,g=H.roots(360,reg(H,0,top=lambda a:np.where(np.abs(deg(a))>70,12,0)),1); az,el=polar(H,r); hi=sm(5,50,deg(el)); P=grow(H,r,g,lambda p,t:whorl(H,p)*.8+Z_*.35*hi[:,None],(.018+.018*hi+.008*g.random(len(r)))*k,lift=1.6+1.6*hi,liftp=.6,clear=.001,noise=.45,ears=False); S.add(P,(.0052+.002*g.random(len(r)))*k,'tuft',hr=.5,sway=.06,rng=g)
    S.hla=lambda a:46 if a<50 else 26; S.save('h10',far=3)
if __name__=='__main__':
    for n in sys.argv[1:] or [f'h{i}' for i in range(1,11)]: globals()[n]()
