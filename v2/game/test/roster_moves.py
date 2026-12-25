"""Run actual controller inputs on starters and reserves, on each player's own rig."""
import asyncio,json,sys
from play import G
from situations import JS,SHOTS

KINDS=[*SHOTS,'behind','xover','hesi','cross','stepback','post']
SWAP=r'''([sid,kind])=>{
 const g=__g,t=+(sid>=100),team=g.roster[t],j=team.findIndex(q=>q.num===sid%100);
 const old=g.roster[0][2],who=team[j];
 g.roster[0][2]=who;team[j]=old;who.team=0;
 who.forceDK=who.forceLU=who.forceStyle=who.forceHang=null;
 who.forceMake=true;
 who.sid=sid;who.A.hand=who.lefty?0:1;
 const ctrl=g.inp;
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
 let first,last,prev,steps=0,maxStep=0,where=[],bad=false,style,player=who;
 const step=()=>{
    g.tick(1);
    const {A,action}=player, q=A.body.P;
    if(!q.every(Number.isFinite))bad=true;
    if(action==='dunk')style=player.dunk?.two?'two':'one';
    if(steps++>40 && last){
       for(const k of [8,9,12,13]){
          const v=Math.hypot(...[0,1,2].map(d=>q[3*k+d]-last[3*k+d]-q[d]+last[d]));
          if(v>maxStep){maxStep=v;where=[steps,k,prev,action]}
       }
    }
    prev=action;last=q.slice();
 };
 try{
  const result=(RUN)(kind);
  return {result,style,bad,steps,maxStep,where};
 }finally{
  g.roster[0][2]=old; team[j]=who;who.team=t;delete who.sid;delete who.forceMake;
 }
}'''
DO=SWAP.replace('(RUN)', '('+JS.replace('g.tick(1)','step()')+')')
def valid(k,row):
    if row.get('bad'):return False
    r=row.get('result')
    if k in SHOTS:
        if not isinstance(r,list) or len(r)!=8:return False
        name,dist,released,clutched,hung,peak,gap,nan=r
        if not released or nan:return False
        if k in ('two','tom'):return row.get('style')==('two' if k=='two' else 'one') and hung
        if k=='clutch' and not clutched:return False
        return name.startswith(SHOTS[k])
    if k=='xover':return r in ('xover','dbl')
    if k=='post':return r=='poI'
    return r==k
async def run(g,kinds=KINDS,ids=None):
    if ids is None:ids=await g.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
    report={}
    for sid in ids:
        cases=report[sid]={}
        for kind in kinds:
            row=await g.ev(DO,[sid,kind])
            row['pass']=valid(kind,row)
            cases[kind]=row
        print(sid,{k:r['result'] for k,r in cases.items() if not r['pass']},flush=True)
    return report
async def main():
    async with G(q='manual&fast&pr=.4&norender&botinput&seed=35',size=(600,360)) as g:
        report=await run(g,sys.argv[1:] or KINDS)
        assert all(item['pass'] for p in report.values() for item in p.values()) and not g.err
if __name__=='__main__':asyncio.run(main())
