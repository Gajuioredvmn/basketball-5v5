# 全部要錄的句子
import os; os.environ['VOX']='A'
from script import lines, K; from live import live_lines; from talk import talk_lines
def allof(v):
    D={}
    side=lambda y: y[0].split('.')[0] in K
    for x in [y for y in lines() if side(y)!=(v=='A') and y[0][0]!='z']+live_lines(v)+[x for p in talk_lines(v) for x in p]: D[x[0]]=x
    return D
if __name__=='__main__':
    for v in 'ACD': D=allof(v); print(v,len(D),sum(len(x[2]) for x in D.values()),'字')
