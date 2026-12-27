// Each seated photo keeps a similar outfit and hair silhouette on the way
// up. People without a plausible standing photo stay seated and lean in.
// Indices follow the two rectangle lists in crowd.json.
export const standingPose=[1,0,4,15,7,16,-1,-1,-1,9,18,-1,10,8,11,-1,12,0,14,2,11,15,13,17];

// One uniform for the whole bowl: anticipation, response age, signed team number,
// strength (negative for a miss). The sign of the team number is the rim
// side, which reverses at halftime. Its magnitude is 1 for home and 2 away.
export class CrowdResponse {
  constructor(){
    this.value=new Float32Array(4);
    this.reset();
  }
  reset(){
    this.quarter=0;
    this.shotSide=0;
    this.value.fill(0);
  }
  step(match,ball,dt){
    if(match?.paused)return;
    if(!match || (match.mode!=='game' && match.mode!=='series') ||
       match.quarter<4 || match.clock>24 || match.replay ||
       match.phase==='replay' || match.phase==='timeout' ||
       match.phase==='intro' || match.phase==='title'){
      if(this.quarter)this.reset();
      return;
    }
    const v=this.value,home=match.score[0],away=match.score[1];
    const fresh=match.quarter!==this.quarter || match.gameT<this.time ||
      home<this.home || away<this.away;
    if(fresh){
      this.reset();
      this.home=home;this.away=away;
      this.quarter=match.quarter;
    }
    // Follow elapsed play between draws. Repeated renders cannot age a wave.
    const elapsed=fresh || !Number.isFinite(match.gameT) ? dt : match.gameT-this.time;
    this.time=match.gameT;
    const dh=home-this.home,da=away-this.away;
    const tight=Math.abs(this.home-this.away)<=3;
    this.home=home;this.away=away;
    const live=match.phase==='live' || match.phase==='ft';
    const inRange=live && Math.abs(home-away)<=3;
    const flight=inRange && ball.state==='shot' && !ball.missed && ball.shot;
    const goal=match.goal;
    // Read actual score deltas, even for tips, dunks and free throws that
    // do not use the two-shot camera. A rim touch is still a live shot.
    const credited=tight && ((dh>0 && dh<=3 && !da) || (da>0 && da<=3 && !dh));
    if(credited){
      const team=dh>0?0:1;
      const margin=team===0?home-away:away-home;
      const big=margin>=0 && margin<=dh+da;
      v[1]=goal?.age??0;
      // A last basket that leaves the shooter behind brings relief to
      // the opposite section. An awarded free throw can still change it.
      const short=margin<0 && !match.clock && match.pendingEnd && !match.next?.ft;
      const side=goal?.age<.2 ? goal.side : match.attack[team];
      v[2]=side*(short ? 2-team : team+1);
      v[3]=short ? .67 : big ? (team===0 ? 1.10 : .96) : (team===0 ? .86 : .73);
      this.shotSide=0;
    }else if(this.shotSide && !flight && (ball.missed || ball.state==='loose' ||
        ball.state==='held' || match.phase==='over' || match.phase==='break')){
      v[1]=0;v[2]=this.shotSide;v[3]=-1;
      this.shotSide=0;
    }else if(v[3]){
      v[1]+=elapsed;
      if(v[1]>(v[3]>0 ? 4.25 : 1.26))v[3]=0;
    }
    if(flight){
      this.shotSide=match.attack[flight.team]*(flight.team+1);
      if(!v[3])v[2]=this.shotSide;
    }else if(!live)this.shotSide=0;

    const target=flight ? 1 : inRange && !ball.missed ? (match.clock<=5 ? .54 : .25) : 0;
    const k=target>v[0]?9:6;
    v[0]+=(target-v[0])*(1-Math.exp(-k*elapsed));
    if(!target && v[0]<.001)v[0]=0;
  }
}
