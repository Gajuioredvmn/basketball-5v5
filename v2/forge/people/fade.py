"""推短的地方：不長立體髮束，直接在貼圖上把頭皮染成很短的頭髮（上深下淺的漸層、細細的顆粒）。python3 fade.py 名字…"""
from hairlib import *; import cv2
CFG={ # 髮色、最底的濃度、最高的濃度、從哪個仰角到哪個仰角
 'h1':((26,20,17),.12,.96,-42,14),'h2':((24,20,18),.30,.55,-40,30),'h3':((28,21,17),.55,.95,-30,10),'h4':((24,19,17),.45,.97,-44,-8),'h5':((23,19,17),.75,.95,-35,10),'h6':((38,27,20),.15,.95,-42,12),'h7':((28,21,18),.30,.96,-44,-6),'h8':((34,36,42),.08,.92,-40,26),'h9':((30,27,25),.65,.95,-40,5),'h10':((28,20,16),.22,.95,-40,14),
 'j1':((24,20,18),.15,.93,-42,16),'j2':((24,19,16),.28,.44,-40,20),'j3':((22,18,16),.25,.96,-42,16),'j5':((26,21,18),.70,.95,-35,10),'j6':((74,38,22),.20,.90,-42,12),'j7':((30,24,21),.45,.95,-35,8),'j8':((26,19,15),.50,.86,-35,10),'j9':((28,22,19),.32,.95,-44,6),'j10':((156,143,112),.30,.92,-44,-6),
 'n1':((24,20,17),.12,.96,-42,14),'n2':((26,18,17),.65,.95,-35,8),'n3':((22,18,16),.45,.95,-40,4),'n4':((22,18,16),.55,.95,-38,6),'n6':((30,24,30),.08,.80,-42,30),'n7':((24,20,18),.28,.95,-44,0),'n8':((22,18,16),.42,.90,-44,18),'n9':((22,19,17),.40,.96,-42,4),'n10':((20,17,16),.35,.95,-44,2),
 'y1':((26,19,15),.12,.94,-42,18),'y2':((44,33,25),.45,.95,-38,6),'y3':((20,17,16),.60,.95,-35,8),'y4':((20,17,15),.40,.97,-44,-6),'y5':((38,27,20),.60,.95,-35,6),'y6':((24,19,16),.10,.92,-42,22),'y7':((36,25,17),.65,.95,-35,8),'y8':((40,31,23),.35,.93,-42,8),'y9':((44,28,19),.40,.95,-42,4),'y10':((44,44,46),.10,.90,-42,26)}
# 推出來的線（剃線）：方位、仰角（離髮際線往上幾度）的折線，寬度幾度
CUT={'n8':([(58,10),(84,20),(112,27)],[(64,4),(90,13),(116,20)])}
def posmap(H,uv,I,S=1024):
    M=np.full((S,S,3),np.nan,np.float32); T=I
    for t in T:
        q=uv[t]*S; x0,y0=np.floor(q.min(0)).astype(int); x1,y1=np.ceil(q.max(0)).astype(int); 
        if x1-x0>400: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); d=np.array([(q[1,1]-q[2,1])*(q[0,0]-q[2,0])+(q[2,0]-q[1,0])*(q[0,1]-q[2,1])])[0]
        if abs(d)<1e-9: continue
        a=((q[1,1]-q[2,1])*(X+.5-q[2,0])+(q[2,0]-q[1,0])*(Y+.5-q[2,1]))/d; b=((q[2,1]-q[0,1])*(X+.5-q[2,0])+(q[0,0]-q[2,0])*(Y+.5-q[2,1]))/d; c=1-a-b; k=(a>-.02)&(b>-.02)&(c>-.02)&(X>=0)&(Y>=0)&(X<S)&(Y<S); M[Y[k],X[k]]=a[k][:,None]*H.P[t[0]]+b[k][:,None]*H.P[t[1]]+c[k][:,None]*H.P[t[2]]
    for _ in range(7):   # 接縫外面多填幾個像素
        b=~np.isfinite(M[...,0]); Z=np.nan_to_num(M); c=(~b).astype(np.float32); K=np.ones((3,3),np.float32); n_=cv2.filter2D(c,-1,K); v=cv2.filter2D(Z,-1,K); f=b&(n_>.5); M[f]=v[f]/n_[f][:,None]
    return M
def cuts(n,az,e):
    k=np.ones(az.shape,np.float32)
    for L in CUT.get(n,()):
        A=np.array(L,float); y=np.interp(az,A[:,0],A[:,1]); k*=np.where((az>A[0,0])&(az<A[-1,0]),np.clip((np.abs(e-y)-1.0)/.6,.12,1),1)
    return k
def run(n):
    H=Head(n); H.line(); src=Path(f'/tmp/cty/assets/pro_{n}.bin'); b=src.read_bytes(); L=struct.unpack('<4I',b[4:20]); o=np.cumsum([20,*L]); S=[b[o[i]:o[i+1]] for i in range(4)]; im=np.asarray(Image.open(io.BytesIO(S[1])).convert('RGB')).astype(np.float32); m,P,uv,hw,I,_=load(n)
    M=posmap(H,uv,H.Tr); ok=np.isfinite(M[...,0]); d=np.nan_to_num(M)-H.C; az=np.arctan2(d[...,0],d[...,2]); el=np.degrees(np.arctan2(d[...,1],np.hypot(d[...,0],d[...,2]))); hl=np.degrees(H.hl(az)); col,lo,hi,e0,e1=CFG[n]; rng=np.random.default_rng(5); g=cv2.GaussianBlur(rng.normal(size=(1024,1024)).astype(np.float32),(0,0),.8); g/=g.std(); f2=cv2.GaussianBlur(rng.normal(size=(1024,1024)).astype(np.float32),(0,0),sigmaX=.7,sigmaY=2.6); f2/=f2.std(); g2=cv2.GaussianBlur(rng.normal(size=(1024,1024)).astype(np.float32),(0,0),9); g2/=g2.std()
    edge=np.clip((el-hl+2+1.6*g2+1.2*g)/7,0,1); D=lo+(hi-lo)*np.clip((el-e0)/(e1-e0),0,1)**1.15; ear=(np.abs(d[...,0])>H.r[0]*1.02)&(np.abs(d[...,2]+.005)<.05)&(el<4); w=np.where(ok&~ear,edge*np.clip(D+.16*g+.08*f2-.04,0,1),0); w=w*cuts(n,np.degrees(az),el-hl); w=cv2.GaussianBlur(w.astype(np.float32),(0,0),.7)[...,None]; out=im*(1-w)+np.clip(np.array(col,np.float32)*(1.25+.42*g[...,None]+.38*f2[...,None]),0,255)*w
    q=io.BytesIO(); Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(q,'WEBP',quality=88,method=6); S[1]=q.getvalue(); (G/f'assets/pro_{n}.bin').write_bytes(b[:4]+struct.pack('<4I',*[len(x) for x in S])+b''.join(S)); print(n,'貼圖',len(S[1])//1024,'KB'); return H
if __name__=='__main__':
    for n in sys.argv[1:]: run(n)
