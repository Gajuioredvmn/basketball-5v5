// Both benches see the same ball. Only a credited basket can trigger a rise.
// The watch survives a rolling shot and the period horn, never a new game.
export class BenchWatch {
  constructor(){this.at=-1e5;this.shot=null;this.recoverBy=0}
  read(s,ball,rally){
    const shot=this.shot;
    if(s.paused || s.phase==='replay' || s.replay)return;
    if(s.quarter<4 || s.clock>24 || (s.mode!=='game' && s.mode!=='series') ||
       s.phase==='timeout' || s.phase==='intro' || s.phase==='tipoff'){
      this.shot=null;
      this.at=rally.at;
      return;
    }
    const gap=s.score[0]-s.score[1];
    if(this.at!==rally.at){
      this.at=rally.at;
      const team=rally.team,margin=team===0?gap:-gap;
      if(team>=0 && rally.quarter===s.quarter && s.gameT>=rally.at && s.gameT-rally.at<.2){
        const points=rally.moment?.points ?? (shot?.kind==='ft'?1:shot?.three?3:2);
        this.shot=null;
        if(Math.abs(margin-points)<=3){
          return {kind:'score',team,margin,points,expired:s.clock===0 && s.pendingEnd && !s.next?.ft,scorer:shot?.team===team?shot.shooter:null};
        }
        return;
      }
    }
    const now=ball.state==='shot' && (s.phase==='live'||s.phase==='ft') && ball.shot;
    if(now && now!==shot && Math.abs(gap)<=3 && (now.team===0 || now.team===1)){
      this.shot=now;
      this.resolved=false;
      return {kind:'watch',team:now.team};
    }
    if(!shot)return;
    if(this.resolved){
      if(this.recoverBy>s.gameT && s.phase==='live' && ball.state==='held' && ball.holder){
        this.recoverBy=0;
        return {kind:'recovery',team:shot.team,secured:ball.holder.team};
      }
      return;
    }
    // Some dunk clips set missed on release. Wait for the visible rejection,
    // a loose ball, or an actual recovery before taking eyes off the rim.
    if(now===shot && !(ball.missed && ball.vel.y<0 && ball.pos.y<2.95))return;
    this.resolved=true;
    this.recoverBy=0;
    if(!now && !ball.missed && ball.state!=='held' && s.phase!=='over' && s.phase!=='break')return;
    if(!ball.holder && s.phase==='live')this.recoverBy=s.gameT+1.25;
    return {kind:'miss',team:shot.team,secured:ball.holder?.team};
  }
}

const attention=['bClaspK','bWideS','bFold','bLean','bChinR'];
// Choose non-adjacent risers. The same two players need not lead every
// response, even on a run of consecutive threes.
export function benchCue(event,profile,team,chair,beat){
  const {fire,poise,empathy,actor}=profile;
  // Break the mirror symmetry across the scorer's table. Keep wide
  // elbows separated by seats that have their hands in their laps.
  const seat=(chair+beat+2*team)%5;
  const rate=.93+.14*fire+.04*((actor+beat)%3);
  const delay=.06+.17*(1-fire)+.035*seat;
  const cue={bench:true,rate,mir:!!((actor+beat)%2),t:delay,start:0};
  if(event.kind==='watch'){
    cue.n=attention[seat];
    cue.face=poise>.8?'focus':fire>.56?'press':empathy>.8?'worry':'aim';
    cue.t*=.66;
    cue.start=4+actor%6;
  }else if(event.kind==='score' && event.expired && event.margin<0){
    // A late basket can still leave the shooting team short at the horn.
    const win=team!==event.team;
    cue.n=win?'bClap':fire>.65?'bHide':'bFold';
    cue.face=win?'relief':poise>.8?'sigh':'regret';
  }else if(event.kind==='score' && team===event.team){
    const up=event.margin>=0 && (seat===0||seat===2);
    cue.n=up?(event.points===3 && seat===0?'bUp3':'bUpA'):'bClap';
    cue.start=up?9+Math.floor(5*fire):(actor*13+beat)%47;
    cue.to=up?undefined:cue.start+57+Math.round(22*empathy);
    cue.context=up?'rally':'assist';
    cue.look=event.scorer;
  }else if(event.kind==='score'){
    // Falling behind elicits disbelief, keeping the lead calls for focus.
    const hurt=event.margin>=0;
    cue.n=!hurt?'bElbow':seat===1 && poise<.85?'bHide':
      poise>.8?'bChinR':seat%2?'bPropB':'bFold';
    cue.face=!hurt?'focus':cue.n==='bHide'?'regret':poise>.8?'stern':fire>.55?'disbelief':'sigh';
    cue.t+=.09;
  }else if(team===event.team){
    // A loose rebound is not a stop. Keep following it rather than covering
    // the face, celebrating, or dropping the gaze to the floor.
    cue.n=poise>.8?'bElbow':seat%2?'bFold':'bLean';
    cue.face=event.secured===team?'focus':fire>.55?'frust':'worry';
  }else{
    const secured=event.secured===team;
    cue.n=secured && empathy>.75?'bClap':seat%2?'bLean':'bWideS';
    cue.face=secured?'relief':'focus';
    if(cue.n==='bClap')cue.to=57;
  }
  return cue;
}
