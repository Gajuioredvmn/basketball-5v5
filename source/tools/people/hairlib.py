"""髮片：在每個人自己的光頭上長頭髮。讀 pro_*.bin 的頭（真的進遊戲的形狀）和貼圖，找出頭皮範圍（貼圖上有鬍渣色的地方），
照髮型的梳法一束一束往外長，貼著頭皮、不會插進頭裡；輸出 hair_*.json（跟場邊舞者同一種格式）。"""
import numpy as np,json,struct,io,subprocess,base64,sys; from pathlib import Path; from PIL import Image
G=Path('/home/claude/work/game'); C0=np.array([0,1.628,-.010]); R0=[.108,.1195,.145,.1245,.1255]; NG=17
def load(n):
    d=Path(f'/tmp/cty/dump/{n}'); 
    subprocess.run(['node','/home/claude/work/forge/people/mk.mjs','dump',f'/tmp/cty/assets/pro_{n}.bin',str(d)],check=True,capture_output=True); m=json.loads((d/'meta.json').read_text()); rd=lambda k,t,c:np.fromfile(d/f'{k}.bin',t).reshape(-1,c)
    P=rd('pos',np.int16,4)[:,:3]/14000; uv=rd('uv',np.uint16,2)/65535; J=rd('jnt',np.uint8,4); W=rd('wgt',np.uint8,4); I=rd('i0',np.uint32,3); hw=(W*(J==5)).sum(1); return m,P,uv,hw,I,np.asarray(Image.open(d/'b.webp').convert('RGB')).astype(float)
class Head:
    def __init__(s,n):
        s.n=n; m,P,uv,hw,I,tex=load(n); s.m=m; H=m['H']; k=H/1.75; f=json.load(open(G/'src/faces.json'))[n]['f']; hs=m['headScale']; s.brow=H-(H-f[43])*hs; top=P[hw>150][:,1].max(); s.top=top; y0=s.brow+.012*k
        cy=top-.100*k; X=P[(hw>150)&(np.abs(P[:,1]-(s.brow+.030*k))<.012*k)]; cz=(X[:,2].max()+X[:,2].min())/2; Y=P[(hw>150)&(P[:,1]>s.brow+.02*k)]; rx=(np.percentile(Y[:,0],99.5)-np.percentile(Y[:,0],.5))/2; ry=.100*k; rz=(X[:,2].max()-X[:,2].min())/2
        pad=.004; s.S=np.array([(rx+pad)/R0[0],(ry+pad)/R0[1],(rz+pad)/((R0[3]+R0[4])/2)]); s.C=np.array([0,cy,cz]); s.T=s.C-s.S*C0; s.k=k; s.r=(rx,ry,rz)
        # 頭的三角形、頭皮（貼圖顏色偏灰、飽和度低）
        T=I[(hw[I]>120).all(1)]; T=T[P[T][:,:,1].min(1)>s.C[1]-.14*k]; s.P,s.Tr=P,T; W_=I[(P[I][:,:,1].min(1)>s.C[1]-.27*k)&(np.abs(P[I][:,:,0]).max(1)<.082*k)&(P[I][:,:,1].max(1)<s.C[1]-.06*k)&(hw[I]<200).any(1)]; s.Wd=W_; c=uv[T].mean(1); px=tex[np.clip((c[:,1]*1024).astype(int),0,1023),np.clip((c[:,0]*1024).astype(int),0,1023)]
        s.sat=(px.max(1)-px.min(1))/(px.max(1)+1); s.lum=px.mean(1); s.cen=P[T].mean(1); nn=np.cross(P[T][:,1]-P[T][:,0],P[T][:,2]-P[T][:,0]); s.area=np.linalg.norm(nn,axis=1)/2; s.nrm=nn/(np.linalg.norm(nn,axis=1,keepdims=True)+1e-12)
        d=s.cen-s.C; s.az=np.arctan2(d[:,0],d[:,2]); s.el=np.arctan2(d[:,1],np.hypot(d[:,0],d[:,2])); s.radial()
    def radial(s,NA=180,NE=120):   # 從頭中心往外的半徑表：頭殼（不含耳朵）、含耳朵
        P,T=s.P,np.r_[s.Tr,s.Wd]; cen=P[T].mean(1); ear=(np.abs(cen[:,0])>.074*s.k)&(np.abs(cen[:,2]-s.C[2])<.05)&(cen[:,1]<s.C[1]+.015)&(cen[:,1]>s.C[1]-.09*s.k); s.NA,s.NE=NA,NE; s.R=np.full((NE,NA),np.nan); s.RE=s.R.copy(); A,E=np.meshgrid((np.arange(NA)+.5)/NA*2*np.pi-np.pi,(np.arange(NE)+.5)/NE*np.pi-np.pi/2); D=np.stack([np.sin(A)*np.cos(E),np.sin(E),np.cos(A)*np.cos(E)],-1).reshape(-1,3)
        v0,e1,e2=P[T][:,0]-s.C,P[T][:,1]-P[T][:,0],P[T][:,2]-P[T][:,0]; best=np.full(len(D),0.); be=np.full(len(D),0.)
        for i in range(0,len(D),400):
            d=D[i:i+400,None]; h=np.cross(d,e2[None]); a=(e1*h).sum(-1); f=1/np.where(np.abs(a)<1e-12,1e-12,a); q0=-v0; u=f*(q0*h).sum(-1); q=np.cross(q0,e1); v=f*(d*q[None]).sum(-1); t=f*(e2*q).sum(-1); ok=(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6)&(t>.02); tt=np.where(ok,t,0); be[i:i+400]=tt.max(1); best[i:i+400]=np.where(ear[None],0,tt).max(1)
        R=best.reshape(NE,NA); RE=be.reshape(NE,NA)
        for M in (R,RE):
            for _ in range(60):
                b=M<=0
                if not b.any(): break
                n=np.stack([np.roll(M,1,1),np.roll(M,-1,1),np.r_[M[:1],M[:-1]],np.r_[M[1:],M[-1:]]]); c=(n>0).sum(0); M[b&(c>0)]=(n.sum(0)/np.maximum(c,1))[b&(c>0)]
        s.R,s.RE=R,RE
    def rad(s,p,ears=False):
        d=p-s.C; l=np.linalg.norm(d,axis=-1)+1e-9; a=(np.arctan2(d[...,0],d[...,2])/(2*np.pi)+.5)*s.NA-.5; e=(np.arcsin(np.clip(d[...,1]/l,-1,1))/np.pi+.5)*s.NE-.5; M=s.RE if ears else s.R; i=np.floor(a).astype(int); j=np.clip(np.floor(e).astype(int),0,s.NE-2); u=a-i; v=np.clip(e-j,0,1); g=lambda x,y:M[y,x%s.NA]; return l,(g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v
    def normal(s,p): d=(p-s.C)/np.square(s.r); return d/(np.linalg.norm(d,axis=-1,keepdims=True)+1e-9)
    def hairline(s,sm=9):   # 每個方位頭皮最低到哪（仰角）；用貼圖：頭皮灰、皮膚紅
        up=s.cen[:,1]>s.brow; skin=np.median(s.sat[(s.cen[:,2]>s.C[2]+.07)&(np.abs(s.cen[:,0])<.03)&(s.cen[:,1]>s.brow+.005)&(s.cen[:,1]<s.brow+.03)]); scalp=np.median(s.sat[s.cen[:,1]>s.top-.03]); th=(skin+scalp)/2; ok=s.sat<th; print(s.n,'飽和度 皮膚',round(skin,2),'頭皮',round(scalp,2)); return ok
    def line(s):   # 每 5 度一格：髮際線的仰角（從頭頂往下走，走到皮膚為止）
        ok=s.hairline(); NB=72; L=np.zeros(NB); e=np.degrees(s.el); lum=s.lum; sk=np.median(lum[(s.cen[:,2]>s.C[2]+.07)&(np.abs(s.cen[:,0])<.03)&(s.cen[:,1]>s.brow+.005)&(s.cen[:,1]<s.brow+.03)]); sc=np.median(lum[s.cen[:,1]>s.top-.02]); ok=(np.abs(lum-sc)+140*np.abs(s.sat-np.median(s.sat[s.cen[:,1]>s.top-.02])))<(np.abs(lum-sk)+140*np.abs(s.sat-np.median(s.sat[(s.cen[:,2]>s.C[2]+.07)&(np.abs(s.cen[:,0])<.03)&(s.cen[:,1]>s.brow+.005)&(s.cen[:,1]<s.brow+.03)])))
        for i in range(NB):
            az=(i+.5)*5-180; k=np.abs((np.degrees(s.az)-az+180)%360-180)<5; E=80
            for y in np.arange(78,-60,-2.):
                q=k&(np.abs(e-y)<4); 
                if q.sum()==0: continue
                if (ok[q]*s.area[q]).sum()/s.area[q].sum()<.5: break
                E=y
            aa=abs(az); lo=-46 if aa>115 else -28 if aa>95 else -30 if aa>78 else 5 if aa>62 else 12; hi=-30 if aa>125 else 10 if aa>95 else 24 if aa>75 else 45 if aa>55 else 56; L[i]=np.clip(E,lo,hi)
        L=(L+L[::-1])/2; 
        for _ in range(3): L=(np.roll(L,1)+2*L+np.roll(L,-1))/4
        s.L=L; return L
    def hl(s,az): x=(np.degrees(az)+180)/5-.5; i=np.floor(x).astype(int); u=x-i; return np.radians(s.L[i%72]*(1-u)+s.L[(i+1)%72]*u)   # 髮際線仰角（弧度）
    def roots(s,n,sel,seed=1,dens=None):
        rng=np.random.default_rng(seed); w=s.area*sel(s.cen,s.az,s.el)*(1 if dens is None else dens(s.cen,s.az,s.el)); M=n*14; t=rng.choice(len(w),M,p=w/w.sum()); u=rng.random((M,2)); u[u.sum(1)>1]=1-u[u.sum(1)>1]; q=s.P[s.Tr[t]]; p=q[:,0]+(q[:,1]-q[:,0])*u[:,:1]+(q[:,2]-q[:,0])*u[:,1:]
        # 平均散開：每次挑離已選的最遠的
        out=[0]; d=np.linalg.norm(p-p[0],axis=1)
        for _ in range(n-1): i=int(d.argmax()); out.append(i); d=np.minimum(d,np.linalg.norm(p-p[i],axis=1))
        return p[out],rng
def nz(v): return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
def grow(H,root,rng,comb,length,lift=.6,liftp=1.6,clear=.002,vol=0,grav=.0,noise=.12,curl=0,curlf=3,ears=True,start=-.003,steps=48):
    """一次長很多束。comb(p,t)→切線方向；length 每束長度；lift 起始往外翹；clear 離頭皮多遠；vol 中段蓬起來多少；grav 越往髮尾越往下垂；curl 捲的半徑"""
    n=len(root); N0=H.normal(root); p=root+N0*start; P=[p.copy()]; ds=(length/steps)[:,None]; w=rng.normal(size=(n,3)); w2=rng.normal(size=(n,3)); clear=np.broadcast_to(np.asarray(clear,float),(n,)); vol=np.broadcast_to(np.asarray(vol,float),(n,)); lift=np.broadcast_to(np.asarray(lift,float),(n,)); grav=np.broadcast_to(np.asarray(grav,float),(n,))
    for i in range(steps):
        t=(i+1)/steps; N=H.normal(p); c=comb(p,t); c=nz(c-N*(c*N).sum(1,keepdims=True)); v=nz(c+N*(lift*(1-t)**liftp)[:,None]+np.array([0,-1,0])*(grav*t)[:,None]+(w*(1-t)+w2*t)*noise*.5); p=p+v*ds; l,R=H.rad(p,ears); need=R+clear+vol*np.sin(np.pi*min(1,t*1.15))**.8*(t>.06); s_=np.maximum(1,need/l)[:,None]; p=H.C+(p-H.C)*s_; P.append(p.copy())
    P=np.stack(P,1)
    if curl:   # 捲度：沿著原本的線繞圈
        T=nz(np.gradient(P,axis=1)); N=H.normal(P); B=nz(np.cross(T,N)); ph=rng.random((n,1))*6.28; f=curlf*(.8+.4*rng.random((n,1))); t=np.linspace(0,1,steps+1)[None]; a=np.minimum(1,t*3)*curl*(.7+.6*rng.random((n,1))); P=P+(N*(np.cos(ph+f*6.28*t)*a*.9+a*.9)[...,None]+B*(np.sin(ph+f*6.28*t)*a)[...,None])
    i=np.linspace(0,steps,NG); a=np.floor(i).astype(int).clip(0,steps-1); u=(i-a)[None,:,None]; return P[:,a]*(1-u)+P[:,a+1]*u
WP={'point':lambda t:np.interp(t,[0,.12,.45,.8,1],[.34,.8,1,.62,.10]),'blunt':lambda t:np.interp(t,[0,.15,.5,.88,1],[.22,.8,1,.85,.45]),'tuft':lambda t:np.interp(t,[0,.2,.6,1],[1,1,.7,.08])}
class Style:
    def __init__(s,H,seed=1): s.H=H; s.G=[]; s.ch=[]; s.j=[]; s.seed=seed; s.hla=None
    def add(s,P,w,prof='point',hr=.36,shade=.30,sway=.5,kids=0,va=0,vb=1,dye=0,chain=-1,rng=None,up=None):
        H=s.H; q=P-H.C; face=((q[...,2]>.045*H.k)&(P[...,1]<H.brow-.012*H.k)&(np.abs(q[...,0])<.066*H.k)).any(1)|((q[...,1]<-.17*H.k)&(q[...,2]>-.03*H.k)).any(1)|(q[...,1]<-.178*H.k).any(1); far=(np.linalg.norm(q,axis=2)>.26*H.k).any(1) if chain<0 else np.zeros(len(P),bool); ok=~face&~far&np.isfinite(P).all((1,2))   # 蓋到臉上、飛出去的不要
        if not ok.all():
            c=lambda x:x if np.isscalar(x) or np.ndim(x)==0 else np.asarray(x)[ok]; P=P[ok]; w=c(w); va,vb,dye=c(va),c(vb),c(dye); up=None if up is None else up[ok]
        n=len(P); rng=rng or np.random.default_rng(3); t=np.linspace(0,1,NG); w=np.broadcast_to(np.asarray(w,float),(n,)); U=s.H.normal(P) if up is None else up
        for i in range(n): s.G.append((P[i],U[i],w[i]*WP[prof](t),np.full(NG,hr),[shade,rng.random(),1,7,chain,va if np.isscalar(va) else va[i],vb if np.isscalar(vb) else vb[i],kids,sway,dye if np.isscalar(dye) else dye[i],0,0]))
    def cap(s,sel,off=.0025,shrink=1):   # 底層：貼著頭皮的一片，髮束的縫隙看到的是它
        H=s.H; k=sel(H.cen,H.az,H.el)>0; T=H.Tr[k]; u,inv=np.unique(T,return_inverse=True); V=H.P[u]; key=np.round(V*20000).astype(int); q,ix,iv=np.unique(key,axis=0,return_index=True,return_inverse=True); T=iv.ravel()[inv.reshape(-1)].reshape(-1,3); V=V[ix]; T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]; N=H.normal(V); s.CP=(V+N*off,N,T)
    def save(s,name,**kw):
        H=s.H; inv=lambda p:(p-H.T)/H.S; g=np.array([inv(x[0]) for x in s.G]); V,N,T=getattr(s,'CP',(np.zeros((0,3)),np.zeros((0,3)),np.zeros((0,3),int))); V=inv(V) if len(V) else V; allp=np.r_[g.reshape(-1,3),V]; lo=allp.min(0); sc=float((allp.max(0)-lo).max()/65000); sa=H.S.mean()
        pk=lambda *a:base64.b64encode(b''.join((lambda b:b+b'\0'*(-len(b)%4))(np.ascontiguousarray(x).tobytes()) for x in a)).decode(); nv=len(V); n8=lambda v:np.clip(np.round(v*127),-127,127).astype(np.int8)
        nn=nz(N*H.S) if nv else N; d=pk(np.c_[np.round((V-lo)/sc),np.zeros(nv)].astype(np.uint16),np.c_[n8(nn),np.zeros(nv,np.int8)],(np.zeros((nv,2))+[32768,9000]).astype(np.uint16),np.tile(np.array([5,0,0,0],np.uint8),(nv,1)),np.tile(np.array([255,0,0,0],np.uint8),(nv,1)),np.tile(np.array([7,128,255,6],np.uint8),(nv,1)),T.astype(np.uint16)) if nv else ''
        W=np.array([x[2] for x in s.G])/sa; q=np.c_[np.round((g.reshape(-1,3)-lo)/sc),np.round(np.clip(W.reshape(-1)/.08,0,1)*65535)].astype(np.uint16); up=nz(np.array([x[1] for x in s.G])*H.S); o=np.c_[n8(up.reshape(-1,3)),np.round(np.array([x[3] for x in s.G]).reshape(-1)*60).astype(np.int8)]; gp=np.array([x[4] for x in s.G],np.float32)
        j=[inv(np.array(x)).round(5).tolist() for x in s.j]+[[0,0,0]]*(8-len(s.j)); ch=[dict(b=[28+i for i in c['b']],tip=inv(np.array(c['tip'])).round(5).tolist(),**{k:v for k,v in c.items() if k in('lim','kk')}) for c in s.ch]
        h=dict(fit=dict(s=H.S.round(6).tolist(),t=H.T.round(6).tolist(),C=H.C.round(5).tolist(),r=[round(float(x),5) for x in H.r],top=round(float(H.top),5),brow=round(float(H.brow),5),k=round(H.k,5)),hl=[(lambda A:round(float(np.sin(np.radians(min(85,float(s.hla(abs(np.degrees(A)))) if s.hla else float(np.degrees(H.hl(np.array(A))))+2)))),3))((i+.5)/24*2*np.pi-np.pi) for i in range(24)],nv=nv,nt=len(T),ng=len(s.G),lo=lo.round(6).tolist(),s=sc,j=j,ch=ch,seed=s.seed,**kw); f=G/f'assets/hair_{name}.json'; f.write_text(json.dumps(dict(h=h,d=d,g=pk(q,o,gp)),separators=(',',':'))); print(name,'髮束',len(s.G),'底層面',len(T),round(f.stat().st_size/1024),'KB')
