"""台中隊的髮型（江孟哲光頭，不用做）。python3 hairs_tc.py [名字…]"""
from hairs import *
def j1():   # 廖晉宇：旁分短髮，兩側漸層
    H,S=setup('j1'); k=H.k; S.cap(reg(H,4,top=lambda a:np.where(np.abs(deg(a))<60,0,34))); r,g=H.roots(270,reg(H,1,top=lambda a:np.where(np.abs(deg(a))<60,0,30)),1); az,el=polar(H,r); pt=.034*k; sd=np.where(r[:,0]>pt,1.,-1.)[:,None]; fz=sm(-.03*k,.07*k,r[:,2]-H.C[2]); lng=sm(.02*k,-.03*k,r[:,0]-pt*.6)
    comb=lambda p,t:X_*sd*(1.0-.25*t)-Z_*(.42-.25*fz[:,None]*(1-t))+Y_*(.55*(fz*lng)[:,None]*(1-t)*(1-t))-Y_*(.55*t)
    P=grow(H,r,g,comb,(.036+.034*lng+.012*fz*lng+.008*g.random(len(r)))*k,lift=.45+1.0*fz*lng,liftp=1.4,clear=.002+.005*g.random(len(r)),vol=(.004+.013*fz*lng)*k,grav=.35,noise=.12); S.add(P,(.0054+.0022*g.random(len(r)))*k,'point',kids=1,sway=.25,rng=g); S.hla=lambda a:46 if a<50 else 40; S.save('j1',far=3)
def j2():   # 洪啟倫：貼頭辮，一排一排往後編
    H,S=setup('j2'); k=H.k; g=np.random.default_rng(4); P=[]; 
    for i in range(-4,5):
        ph=np.radians(i*17.5); u=Y_*np.cos(ph)+X_*np.sin(ph); D=lambda th:Z_*np.cos(th)[...,None]+u*np.sin(th)[...,None]; th=np.radians(np.arange(5,215,1.)); d=D(th); az=np.arctan2(d[:,0],d[:,2]); el=np.arcsin(np.clip(d[:,1],-1,1)); ok=deg(el)>deg(H.hl(az))+1; a=int(np.argmax(ok)); b=len(ok)-1-int(np.argmax(ok[::-1])); t0,t1=th[a],th[b]; _,R=H.rad(H.C+D((th))); st=.0105*k/R.mean(); n=int((t1-t0)/st)
        for q in range(n):
            for s in (-1,1):
                tt=t0+st*(q+.5*(s>0))+np.linspace(0,1,NG)*st*1.75; d=D(tt); _,R=H.rad(H.C+d); lat=nz(np.cross(d,np.gradient(d,axis=0))); w=np.linspace(0,1,NG); end=min(1,(n-q)/6+.35)*min(1,q/7+.22); P.append(H.C+d*(R+.0012+.0052*k*np.sin(np.pi*w)**.7*end)[:,None]+lat*(s*.0058*k*end*np.cos(np.pi*w))[:,None])
    P=np.array(P); S.add(P,.0052*k,'blunt',hr=.62,shade=.42,sway=0,rng=g); S.hla=lambda a:85; S.save('j2',far=2)
def j3():   # 郭冠霆：短莫霍克，兩邊推到見皮
    H,S=setup('j3'); k=H.k; wd=lambda c,e:.028*k*np.where(c[:,2]<H.C[2],sm(-26,30,deg(e)),1); bd=lambda c,e:np.abs(c[:,0])<wd(c,e); f=reg(H,1); S.cap(lambda c,a,e:f(c,a,e)*(np.abs(c[:,0])<wd(c,e)*1.05)*(deg(e)>4)); r,g=H.roots(260,lambda c,a,e:f(c,a,e)*bd(c,e)*(deg(e)>-16),1); az,el=polar(H,r); fz=sm(-.09*k,.07*k,r[:,2]-H.C[2]); hi=sm(-10,40,deg(el)); ed=1-.45*np.minimum(1,np.abs(r[:,0])/(.028*k))
    P=grow(H,r,g,lambda p,t:-Z_*(.8-.5*fz[:,None])-X_*(np.sign(r[:,0])*.35)[:,None],(.014+(.017+.012*fz)*hi*ed+.006*g.random(len(r)))*k,lift=1.6+2.2*hi,liftp=.55,clear=.001,noise=.22,ears=False); S.add(P,(.0050+.002*g.random(len(r)))*k,'tuft',hr=.5,sway=.05,rng=g); S.hla=lambda a:85; S.save('j3',far=3)
def j5():   # 石磊：中分直髮到下巴
    H,S=setup('j5'); k=H.k; S.cap(reg(H,3)); S.hla=lambda a:40 if a<48 else float(np.degrees(H.hl(np.radians(a))))+3; r,g=H.roots(420,reg(H,0,top=lambda a:np.where(np.abs(deg(a))>100,-6,-40)),1,dens=lambda c,a,e:1+2.2*(np.abs(c[:,0])<.018*k)*(c[:,2]>H.C[2]+.03*k)); az,el=polar(H,r); sd=np.where(np.abs(r[:,0])<.003,np.sign(g.random(len(r))-.5),np.sign(r[:,0]))[:,None]; fr=sm(.02*k,.08*k,r[:,2]-H.C[2])[:,None]; bk=sm(-.02*k,-.08*k,r[:,2]-H.C[2])[:,None]
    comb=lambda p,t:X_*sd*(1.25-1.05*t)*(1-.97*bk)-Z_*(.10+.75*bk-.0*fr)*(1-.7*t)-Y_*(.35+1.7*t)-Z_*fr*.30*t
    L=np.clip(.072+.108*el+.012*g.random(len(r))-.004*bk[:,0],.040,.25)*k; P=grow(H,r,g,comb,L,lift=.40,clear=.003+.008*g.random(len(r)),vol=.006*k,grav=1.2,noise=.07); S.add(P,(.0060+.0024*g.random(len(r)))*k,'point',hr=.34,kids=1,sway=.75,rng=g); S.save('j5',far=3)
def j6():   # 游尚恩：亂翹的橘色刺蝟頭
    H,S=setup('j6'); k=H.k; S.cap(reg(H,6,top=lambda a:np.where(np.abs(deg(a))>70,16,0))); r,g=H.roots(230,reg(H,0,top=lambda a:np.where(np.abs(deg(a))>70,10,0)),1); az,el=polar(H,r); hi=sm(5,45,deg(el)); n=len(r); q=r-H.C; tw=np.stack([np.sin(q[:,2]*38/k+1.3)+np.sin(q[:,0]*51/k),0*q[:,0],np.sin(q[:,0]*44/k+.4)+np.cos(q[:,2]*33/k)],1)*.55
    P=grow(H,r,g,lambda p,t:whorl(H,p)*.9+tw+Z_*.45*(hi*sm(0,.06*k,q[:,2]))[:,None],(.034+.026*hi+.014*g.random(n))*k,lift=1.5+1.1*hi,liftp=.8,clear=.002,vol=.004*k,grav=.15,noise=.35); S.add(P,(.0082+.0032*g.random(n))*k,'tuft',hr=.46,kids=1,sway=.22,rng=g); S.hla=lambda a:46 if a<50 else 26; S.save('j6',far=2)
def j7():   # 蘇靖堯：中分微捲，蓋到耳朵上緣
    H,S=setup('j7'); k=H.k; S.cap(reg(H,8,top=lambda a:np.where(np.abs(deg(a))>115,-24,-40))); r,g=H.roots(320,reg(H,0,top=lambda a:np.where(np.abs(deg(a))>115,-30,-40)),1); az,el=polar(H,r); pt=-.010*k; sd=np.sign(r[:,0]-pt+1e-5)[:,None]; fr=sm(-.05*k,.05*k,r[:,2]-H.C[2])[:,None]
    comb=lambda p,t:fr*(X_*sd*(1.1-.75*t)+Z_*(.45*(1-t)-.35*t)-Y_*(.25+1.35*t))+(1-fr)*(whorl(H,p)*1.+X_*sd*.25-Y_*.75*t)
    L=np.clip(.050+.075*el+.030*fr[:,0]+.012*g.random(len(r)),.030,.18)*k; P=grow(H,r,g,comb,L,lift=.75+.5*fr[:,0],clear=.002+.008*g.random(len(r)),vol=(.008+.006*fr[:,0])*k,grav=.9,noise=.20,curl=.0044*k,curlf=1.25); S.add(P,(.0056+.0024*g.random(len(r)))*k,'point',hr=.34,kids=1,sway=.6,rng=g); S.hla=lambda a:44 if a<45 else 14 if a<110 else -8; S.save('j7',far=3)
def j8():   # 沈英傑：一條一條的短扭轉辮
    H,S=setup('j8'); k=H.k; S.cap(reg(H,8,top=lambda a:np.where(np.abs(deg(a))>70,8,0))); r,g=H.roots(150,reg(H,1,top=lambda a:np.where(np.abs(deg(a))>70,2,0)),1); az,el=polar(H,r); hi=sm(0,55,deg(el)); n=len(r); sd=np.sign(r[:,0]+.004)[:,None]; L=(.040+.030*hi+.010*g.random(n))*k
    comb=lambda p,t:whorl(H,p)*(1.-.3*t)+X_*sd*.35-Y_*(.2+.9*t); c=grow(H,r,g,comb,L,lift=1.3+.7*hi,liftp=1.0,clear=.003,vol=.010*k*hi,grav=.9,noise=.28); T=nz(np.gradient(c,axis=1)); N=H.normal(c); B=nz(np.cross(T,N)); t=np.linspace(0,1,NG)[None]; ph=g.random((n,1))*6.28; a=.0028*k*np.interp(t,[0,.1,.85,1],[.3,1,1,.4])
    for o in (0,np.pi): th=ph+o+t*L[:,None]/(.020*k)*6.28; S.add(c+(N*(np.cos(th)*a)[...,None]+B*(np.sin(th)*a)[...,None]),.0062*k,'blunt',hr=.7,shade=.38,sway=.45,rng=g)
    S.hla=lambda a:46 if a<50 else 18; S.save('j8',far=2)
def j9():   # 呂文斌：西瓜皮，瀏海剪齊
    H,S=setup('j9'); k=H.k; S.cap(reg(H,0,top=lambda a:np.where(np.abs(deg(a))>60,12,0))); r,g=H.roots(330,reg(H,0,top=lambda a:np.where(np.abs(deg(a))>60,10,8)),1); az,el=polar(H,r); A=np.abs(deg(az)); end=np.interp(A,[0,45,75,110,180],[21,17,2,-6,-14]); th=np.radians(np.clip(deg(el)-end,6,95)); rr=np.interp(A,[0,90,180],[1.18*H.r[2],1.0*H.r[0]*1.12,1.05*H.r[2]])
    d0=nz(np.stack([np.sin(az),0*az,np.cos(az)],1)); top=sm(60,82,deg(el))[:,None]; w=nz(g.normal(size=(len(r),3))*[1,0,1])
    comb=lambda p,t:d0*(1-top)+(d0*.4+w*.7)*top-Y_*(.35+1.5*t); P=grow(H,r,g,comb,np.clip(th*rr*1.10+.006*g.random(len(r)),.02,.20),lift=.45,clear=.004+.006*g.random(len(r)),vol=.010*k,grav=.7,noise=.05,ears=True); S.add(P,(.0064+.0024*g.random(len(r)))*k,'blunt',hr=.34,kids=1,sway=.40,rng=g); S.hla=lambda a:36 if a<50 else 12; S.save('j9',far=3)
def j10():   # 朱大為：漂成白金的平頭
    H,S=setup('j10'); k=H.k; S.cap(reg(H,8,top=lambda a:np.where(np.abs(deg(a))<70,0,26)),off=.0015); S.hla=lambda a:46 if a<50 else 34; r,g=H.roots(860,reg(H,0,top=lambda a:np.where(np.abs(deg(a))<70,0,18)),1); az,el=polar(H,r); hi=sm(20,55,deg(el)); P=grow(H,r,g,lambda p,t:whorl(H,p)*.5+Z_*.6*hi[:,None]-Y_*.3,(.0055+.0100*hi+.003*g.random(len(r)))*k,lift=1.2+1.8*hi,clear=.0008,noise=.35,ears=False); S.add(P,(.0025+.0010*g.random(len(r)))*k,'tuft',hr=.5,sway=0,rng=g); S.save('j10',far=4)
if __name__=='__main__':
    for n in sys.argv[1:] or ['j1','j2','j3','j5','j6','j7','j8','j9','j10']: globals()[n]()
