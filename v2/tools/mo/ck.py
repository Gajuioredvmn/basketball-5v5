# 檢查片段：骨盆、雙腳（最後朝向座標）、手腕離地
from sheet import *; from mo import *; from clean import *
import sys
db=DB(); nm=sys.argv[1]; st=int(sys.argv[2]) if len(sys.argv)>2 else 2
c,i=db.clip(nm); P=fkD(c.D,c.hips); hd=heading(c.D); h=hd[-1]; L_=np.array([np.cos(h),0,-np.sin(h)]); F_=np.array([np.sin(h),0,np.cos(h)]); O=c.hips[-1]*[1,0,1]
q=lambda p:'%5.2f %5.2f %4.2f'%(float((p-O)@L_),float((p-O)@F_),float(p[1]))
for f in range(0,len(c.D),st): print('%3d yaw %4d | hip %s | LF %s | RF %s | LH %s | RH %s'%(f,np.degrees(hd[f]-h),q(c.hips[f]),q(P[f,BI['LFoot']]),q(P[f,BI['RFoot']]),q(P[f,BI['LHand']]),q(P[f,BI['RHand']])))
