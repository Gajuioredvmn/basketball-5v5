// Use screen pixels for the court. Reflections are rendered separately.
// Bound supersampling on large desktops and high-DPI tablets.
export function courtRatio(quality,dpr,width,height){
  const native=dpr||1;
  if(quality==='low')return Math.min(native,1.1);
  const high=quality==='high',pixels=Math.max(1,width*height);
  const cap=Math.sqrt((high?3900000:2300000)/pixels);
  const target=high?Math.max(1.32,Math.min(2.60,native)):Math.min(1.6,native);
  return Math.min(target,Math.max(1,cap));
}

// One sample per 1.5 s. Require sustained headroom before increasing the
// size. A 30 fps platform cap must not permanently halve the resolution.
export function nextScale(state,quality,scale,fps){
  const high=quality==='high',floor=high ? .82 : quality==='mid' ? .76 : .60;
  const capped=Math.abs(fps-30)<1.4;
  state.locked=capped?(state.locked||0)+1:0;
  if(state.locked>=3){
    state.bad=state.prev=state.good=0;
    return 1;
  }
  if(state.wait>0){state.wait--;return scale}
  if(fps>=54){
    state.bad=state.prev=0;
    state.good=(state.good||0)+1;
    if(state.good>=2 && scale<1){
      state.good=0;state.wait=2;
      return Math.min(1,scale+.06);
    }
    return scale;
  }
  state.good=0;
  if(fps>=48 || capped)return scale;
  if(state.prev && fps<state.prev*1.05 && ++state.bad>=2){
    // No measurable gain from reducing the buffer. Retry after a cooldown
    // rather than disabling the controller for the rest of the match.
    state.prev=state.bad=0;
    state.wait=6;
    return scale;
  }
  state.prev=fps;
  const next=Math.max(floor,scale-(fps<37 ? .12 : .06));
  if(next!==scale)state.wait=1;
  return next;
}
