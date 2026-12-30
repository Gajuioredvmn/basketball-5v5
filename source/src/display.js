// Use screen pixels for the court. Reflections are rendered separately.
// Bound supersampling on large desktops and high-DPI tablets.
export function courtRatio(quality,dpr,width,height,touch=false,ios=false){
  const native=dpr||1;
  if(quality==='low')return Math.min(native,1.1);
  const high=quality==='high',pixels=Math.max(1,width*height);
  const cap=Math.sqrt((high?3900000:2300000)/pixels);
  // Phones: at most 2. They need the time for the match itself, and the
  // difference to 2.6 cannot be seen on a six inch screen in motion.
  // iPhones run the same scene through Safari with less to spare.
  const target=high?Math.max(1.32,Math.min(ios?1.6:touch?2:2.60,native)):Math.min(ios?1.4:1.6,native);
  return Math.min(target,Math.max(1,cap));
}

// One sample per 1.5 s. Lower the buffer until the game reaches the display
// rate, and raise it again only with sustained headroom.
// A 60 Hz phone that needs 17 to 33 ms for a frame shows exactly 30 fps, the
// same number as a power-saving 30 fps cap. The reading alone cannot tell the
// two apart, so always try a smaller buffer first. Only if three steps down
// bring nothing is it a cap (or the CPU): go back up and leave it for a while.
export function nextScale(state,quality,scale,fps){
  const floor=.60;
  if(state.wait>0){state.wait--;return scale}
  if(state.hold>0)state.hold--;
  if(fps>=54){
    state.bad=state.prev=0;
    state.good=(state.good||0)+1;
    if(state.good>=2 && scale<1 && !(state.hold>0)){
      state.good=0;state.wait=1;state.last=scale;
      return Math.min(1,scale+.06);
    }
    return scale;
  }
  state.good=0;
  // The last step up was too much. Take it back and wait before trying again:
  // one minute, then twice as long every time.
  if(state.last && fps<48){
    const back=state.last;
    state.last=0;state.span=Math.min(400,(state.span||20)*2);state.hold=state.span;
    return back;
  }
  if(fps>=48)return scale;
  if(state.prev && fps<state.prev*1.05){
    if(++state.bad>=3 || scale<=floor){
      state.prev=state.bad=0;state.wait=40;
      return Math.abs(fps-30)<1.6 ? Math.max(scale,.9) : scale;
    }
  }else state.bad=0;
  state.prev=fps;
  const next=Math.max(floor,scale-(fps<37 ? .15 : .08));
  if(next!==scale)state.wait=1;
  return next;
}

// How much of the match itself to thin out when the phone cannot keep up:
// 0 everything, 1 one step per picture at 30 fps and fewer cloth updates,
// 2 also no floor reflection and smaller shadows. `cpu` is the script time
// per picture in ms, `low` tells that the buffer is already at its smallest.
export function nextLevel(q,lv,fps,cpu,low,min=0){
  if(q.rest>0){q.rest--;return lv}
  const cap=Math.abs(fps-30)<1.6 && cpu<11;
  if(lv<2 && !cap && fps<52 && (cpu>11.5 || low)){
    // Going easier again was too much: wait twice as long before the next try.
    if(q.back===lv){q.span=Math.min(240,(q.span||20)*2);q.back=-1}
    q.rest=1;q.fine=0;return lv+1;
  }
  q.fine=fps>=57 && cpu<(lv===2?7:8.5) ? (q.fine||0)+1 : 0;
  if(lv>min && q.fine>=(q.span||6)){q.fine=0;q.rest=1;q.back=lv-1;return lv-1}
  return lv;
}

// Displays of 120 to 185 Hz: draw every second refresh. Computing the match
// 165 times a second only heats the phone until it throttles.
export function skipRefresh(now,last){
  return now-last<10.3;
}
