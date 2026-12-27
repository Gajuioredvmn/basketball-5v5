// Display one common countdown on the scorebug, arena screen and stanchion.
// Never signal zero while a fraction of a second remains for a legal release.
function tenth(seconds){
  return seconds<=0?'0.0':(Math.max(1,Math.ceil(10*seconds-1e-8))/10).toFixed(1);
}
export function fmtClock(t){
  if(t<60)return tenth(t);
  const s=Math.ceil(t-1e-9);
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
export function possessionClock(t){
  return t==null?'':t<5?tenth(t):String(Math.ceil(t-1e-9));
}
// A shot can spend more than a second in flight after the buzzer. The
// horn belongs to the clock, and not to the eventual score or replay.
export function periodHorn(match,audio){
  if(match.hornQuarter===match.quarter)return;
  match.hornQuarter=match.quarter;
  audio.buzzer();
}
export function arenaPlay(team,points,shot,run,moment){
  if(moment?.clutch)return moment.label;
  if(shot?.buzzer)return '壓哨命中';
  if(run.team===team && run.points>=6)return run.points+' – 0   RUN';
  if(shot?.kind==='dunk')return 'SLAM DUNK';
  if(points===3)return '3  POINTS';
  return '';
}
