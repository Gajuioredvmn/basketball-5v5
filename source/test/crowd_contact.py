"""Drive through a collapsing four-player group and test actual deformed uniforms."""
import asyncio,json,os,sys
from pathlib import Path
from pair_court import G,JS,probe

TAKE=r"""
window.crowd=k=>{
  reset(383+11*k);
  const row=blank(),I=g.inp,orig=g.roster[0][2],p=g.roster[0][k];
  const j=(k+5)%10;
  const group=[p,g.roster[1][k],g.roster[0][j],g.roster[1][j]];
  row.ids=group.map(t=>t.num+100*t.team);
  row.multi=0;row.crowded=group.map(()=>0);
  try{
    g.roster[0][2]=p;g.roster[0][k]=orig;
    g.startPractice(false);
    for(const [i,t] of group.entries()){
      if(i){g.players.push(t);t.idx=i;t.hidden=false;t.onCourt=true;}
      const a=[Math.PI,0,Math.PI/2,-Math.PI/2][i]+(i?.12*(k%5-2):0);
      const r=i?1.31+.09*((k+i)%3):k<5?2.23:1.57;
      const x=r*Math.cos(a),z=r*Math.sin(a);
      g.setPos(t,x,z,Math.atan2(-x,-z));
      t.scripted=i?{x:-.81*x,z:-.81*z}:null;
      t.A.body.cloth.reset();t.A.body.fabricTime=0;t.A.near=[];
      t.shoveT=t.slowT=t.burstT=t.moveOn=0;
    }
    for(let f=0;f<72;f++){
      Object.assign(I,{x:1,z:(k%5-2)*.063,mag:1,sprintHeld:true,b1Down:false,b1Up:false,b1:false,b4Down:k%2===1&&f===17});
      g.tick(1);
      if(f<10)continue;
      g.render(1/60);
      const seen=new Map(),near=group.map(()=>0);
      for(const [i,t] of group.entries()){
        if(!t.A.body.P.every(Number.isFinite)||!t.A.body.D.every(Number.isFinite))throw Error('invalid pose');
        for(let j=0;j<i;j++){
          const u=group[j],d=t.pos.distanceTo(u.pos);
          row.min=Math.min(row.min,d);
          if(d<.8)row.near++;
          if(d<1){near[i]++;near[j]++}
          if(d<1.35)audit(row,t,u,f,seen);
        }
      }
      if(near.some(x=>x>1))row.multi++;
      near.forEach((x,i)=>{if(x>=2)row.crowded[i]++});
    }
    return row;
  }finally{
    for(const q of group.slice(1)){q.hidden=true;q.onCourt=false;q.scripted=null}
    g.roster[0][2]=orig;g.roster[0][k]=p;
  }
};
"""
async def main():
    os.environ.setdefault('INIT','{let n=612;Math.random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}')
    async with G(port=8785,q='manual&fast&pr=1&norender&botinput&seed=7',size=(720,336)) as game:
        await game.ev(JS.replace('window.live=N=>{',TAKE+'window.live=N=>{'),probe())
        rows=[]
        for k in range(10):
            row=await game.ev('k=>crowd(k)',k)
            rows.append(row)
            print(k,row['ids'],row['samples'],row['multi'],row['crowded'],row['cross'],row['self'],row['hits'][:2],flush=True)
            if len(sys.argv)>1:Path(sys.argv[1]).write_text(json.dumps(rows))
        assert not game.err,game.err
        assert len({p for r in rows for p in r['ids']})==20
        assert all(r['multi']>0 and r['near']>0 for r in rows)
        assert len({p for r in rows for p,n in zip(r['ids'],r['crowded']) if n})==20
        assert not any(r['cross'] or r['self'] for r in rows)
if __name__=='__main__':asyncio.run(main())
