"""Check the plant, swing and kit through a chase-down and recovery.

Run CLUBS=0,1 then 2,3 then 4,5 with CHASE_ROSTER=1 to cover all players.
Use CHASE_VIEW=width,height and CHASE_HZ to change the landscape test.
CHASE_SLOTS=7,16,7,16 can repeat specific runners at different stride phases.
"""
import asyncio
import os
from chase_block import DRIVE, START, SEED, SWAP, G
from pair_court import JS, probe

# Run the normal cloth cadence from the first stride. At 60 Hz and
# above the drawn kit may reuse an earlier frame's fabric offsets.
# The auxiliary screen probe suppresses the draw and reconstructs
# the actual LOD, including the skinning, after each render update.
WATCH = r"""()=>{
  const g=__g;
  let prev=null,carrying=false;
  // Reconstruct the sole in the final pose, after both late collision
  // passes. An animation flag alone does not put a shoe on the floor.
  function sole(body,h){
    const {c,D,P}=body,pts=c.soles[h],basis=[];
    const j=16+4*h;
    for(let i=j-1;i<=j+1;i++){
      const l=4*i,x=D[l],y=D[l+1],z=D[l+2],w=D[l+3];
      basis.push(2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),P[3*i+1]);
    }
    let floor=Infinity;
    for(let i=0;i<pts.length;i+=12){
      let y=0;
      for(let k=0;k<12;k++)y+=pts[i+k]*basis[k];
      floor=Math.min(floor,y);
    }
    return Math.round(floor*1000);
  }
  let toe=null;
  window.trial={tested:0,hits:[],swing:[],peak:[0,0],peakFrame:[-1,-1],held:0,roll:0,transfers:0,low:1000,off:1000,drift:0};
  window.watchChase=(p,index,dt,hand,elapsed)=>{
    g.render(dt);
    if(elapsed<0)return;
    const [kit,hands]=screenKit(p);
    // One or two slivers at a seam are below a pixel on court. Every
    // runner now has his own stride, so some of them land on such a frame.
    if(kit>2 || hands)trial.hits.push([elapsed,kit,hands]);
    trial.tested++;
    const {an,body}=p.A,step=an.act?.chase;
    if(step){
      const phase=an.f-an.act.ev.off;
      if(phase<=-2 && index<0){
        // The elbow of the swat arm must not rise behind the back with
        // a hanging hand. Measure in the ribs, not relative to the court.
        const {P,sk,c}=body,M=sk.data,h=step.hand,j=h?33:21,k=c.H/2.14;
        const along=(a,b,u)=>((P[a]-P[b])*M[u]+(P[a+1]-P[b+1])*M[u+1]+
          (P[a+2]-P[b+2])*M[u+2])/k;
        const high=along(j+3,j,52),back=-along(j+3,j,56),drop=along(j+3,j+6,52);
        const x=P[j+3]-P[j],y=P[j+4]-P[j+1],z=P[j+5]-P[j+2];
        const a=P[j+6]-P[j+3],b=P[j+7]-P[j+4],d=P[j+8]-P[j+5];
        const cos=(x*a+y*b+z*d)/(Math.hypot(x,y,z)*Math.hypot(a,b,d));
        if(high>.074 && back>.115 && drop>.125 || cos<Math.cos(142*Math.PI/180))
          trial.swing.push([elapsed,high,back,drop,cos]);
      }
      if(phase>=-3.4 && phase<0){
        const h=step.foot,j=3*(17+4*h);
        const y=sole(body,h);
        trial.low=Math.min(trial.low,y);
        trial.off=y;
        if(phase<=-.48 && y<=22){
          const x=body.P[j],z=body.P[j+2];
          toe??={x,z};
          const slip=Math.hypot(x-toe.x,z-toe.z);
          trial.drift=Math.max(trial.drift,Math.round(1000*slip));
        }
      }
    }
    if(index<0)return;
    if(g.ball.holder!==p){prev=null;return}
    trial.held++;
    const {P,D}=p.A.body;
    // When the block ends, both palms must keep their last displayed
    // orientation. Measure the final rotations after posing and cloth,
    // independently of the wrist history used by the catch solver.
    if(prev && carrying && p.A.bl.m==='hold'){
      for(const [i,j] of [[36,39],[52,43]]){
        let a=0,b=0,dot=0;
        for(let k=0;k<4;k++){
          const u=D[i+k],v=prev[j+k];
          a+=u*u;b+=v*v;dot+=u*v;
        }
        const angle=2*Math.acos(Math.min(1,Math.abs(dot)/Math.sqrt(a*b)));
        if(!Number.isFinite(angle))throw Error('invalid wrist quaternion');
        trial.roll=Math.max(trial.roll,angle);
      }
      trial.transfers++;
    }
    carrying=p.A.bl.m==='act';
    // Compare in the shoulder frame. Forward momentum of the body
    // must not be counted as a snap of the elbow during the catch.
    if(prev)for(let h=0;h<2;h++){
      const e=h?36:24,slot=h===hand?0:1;
      const d=i=>P[i]-P[i-3]-prev[i]+prev[i-3];
      const speed=Math.hypot(d(e),d(e+1),d(e+2))/dt;
      if(speed>trial.peak[slot]){
        trial.peak[slot]=speed;
        trial.peakFrame[slot]=index;
      }
    }
    (prev??=new Float32Array(47)).set(P.subarray(0,39));
    prev.set(D.subarray(36,40),39);
    prev.set(D.subarray(52,56),43);
  };
}"""


async def main():
    os.environ['INIT']=SEED
    view=tuple(map(int,os.getenv('CHASE_VIEW','915,412').split(',')))
    hz=int(os.getenv('CHASE_HZ','30'))
    order=[4]+[i for i in range(20) if i!=4] if os.getenv('CHASE_ROSTER')=='1' else [4,0,10,13,15]
    if os.getenv('CHASE_SLOTS'):
        order=list(map(int,os.environ['CHASE_SLOTS'].split(',')))
    async with G(port=9186,size=view,q='manual&fast&pr=1&botinput&norender&seed=7&touchin') as game:
        await game.ev(START)
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=100000)
        await game.ev(JS,dict(court=True,screen=True,wasm=probe()))
        total,caught,failed=0,0,[]
        players=set()
        swings=[]
        transfers=0
        rolls=[]
        speeds=[0,0]
        peaks=[None,None]
        plants=[]
        for i in order:
            model,*_=await game.ev(SWAP,i)
            players.add(model)
            for side,offset in ((1,.46),(-1,-.44)):
                await game.ev(WATCH)
                r=await game.ev(DRIVE,[hz,side,'dribble',43,2.95,offset,0,True,1,False,None,0,0])
                obs=await game.ev('()=>trial')
                n,hits=obs['tested'],obs['hits']
                if obs['swing']:
                    swings.append((model,side,obs['swing']))
                plants.append((obs['low'],obs['off'],obs['drift'],model,side))
                rc=r['recovery']
                assert r['model']==model and rc['thrown']>0 and n>=hz*.2,r
                assert rc['depthMm']<=9 and rc['separation']<=9 and rc['frames']==obs['held'],r
                transfers+=obs['transfers']
                rolls.append((obs['roll'],model,side,rc['thrown']))
                for j,v in enumerate(obs['peak']):
                    if v>speeds[j]:
                        speeds[j]=v
                        peaks[j]=(model,side,rc['thrown'],obs['peakFrame'][j])
                total+=n
                caught+=int(rc['secured'] is not None)
                if hits:
                    failed.append((model,side,hits))
            await game.ev(SWAP,i)
        print(hz,view,len(players),'players,',total,'poses,',caught,'grips,',len(failed),'clashes')
        print('worst plant clearance, toe-off, slip in mm',*[max(plants,key=lambda p:p[i]) for i in range(3)])
        print('upper-arm peak m/s, catching hand then guide',speeds)
        print('peak runner, side, carom and offset',*peaks)
        print('grip transfers, largest wrist turn in rad, player, side and carom',transfers,*max(rolls))
        assert max(rolls)[0]<=min(.55,22/hz),max(rolls)
        unsafe=[v for v in plants if v[0]>14 or v[1]>55 or v[2]>65]
        assert not unsafe,unsafe
        assert max(speeds)<16 and speeds[1]<10,speeds
        assert not swings,swings
        assert len(players)==len(set(order)) and caught>0 and not failed and not game.err,(failed,game.err)


if __name__=='__main__':
    asyncio.run(main())
