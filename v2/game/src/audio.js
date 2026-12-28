import {ShoeContact,shoePan} from './court-shoes.js';
// 音效：觀眾、拍球、球鞋、喇叭是真人／真球錄音（snd.bin），籃框與刷網也有錄音，哨子等用合成的；錄音還沒載到就先用合成音頂著
let ctx = null, master = null, crowdGain = null, noiseBuf = null, crowdBus = null, runBus = null, voiceBus = null, ambGain = null, hall = null, raw = null, crowdBase = 0.09;
const RD = Math.random, SB = {}, rnd = (a, b) => a + RD() * (b - a), pick = a => a[(RD() * a.length) | 0], now = () => ctx.currentTime;   // 音效用自己的亂數，不影響比賽
let hushBus, pressureBus, rimAt=-1;
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }   // iPhone 靜音鍵切著也聽得到
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.8; const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.16; master.connect(lim); lim.connect(ctx.destination); window.__tapOut = d => lim.connect(d);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < d.length; i++) { const w = RD() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
  // The commentator, ink freeze and final-shot dip may overlap. Give
  // each a separate fader so releasing one cannot cancel the others.
  crowdBus = ctx.createGain(); runBus = ctx.createGain();
  hushBus = ctx.createGain(); pressureBus = ctx.createGain();
  crowdBus.connect(runBus); runBus.connect(hushBus);
  hushBus.connect(pressureBus); pressureBus.connect(master);
  voiceBus = ctx.createGain(); voiceBus.gain.value = 1.4; voiceBus.connect(master);
  // 體育館的短殘響：拍球、球鞋聲不會乾巴巴
  hall = ctx.createConvolver(); { const n = Math.floor(ctx.sampleRate * 0.9), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += ((RD() * 2 - 1) - l) * 0.45; x[i] = l * Math.exp(-6.2 * i / n); } } hall.buffer = b; const hg = ctx.createGain(); hg.gain.value = 0.16; hall.connect(hg); hg.connect(master); }
  // 觀眾背景聲（合成的先頂著）
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true; const lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 700; lp.Q.value = 0.6;
  crowdGain = ctx.createGain(); crowdGain.gain.value = 0.09; ambGain = ctx.createGain(); ambGain.gain.value = 0; src.connect(lp); lp.connect(crowdGain); crowdGain.connect(crowdBus); ambGain.connect(crowdBus); src.start(); decodeAll();
}
// 錄音包：先存著，等玩家點過畫面（可以出聲）才解碼
export function loadSounds(buf) { raw = buf; decodeAll(); }
// MP3 padding differs by decoder. The first leather transients in the
// current pack start up to 45 ms after zero. Locate them once on decode,
// leaving a few milliseconds of attack, so the sound lands on contact.
const attackOffset={};
function ballAttack(a){
  const samples=a.getChannelData?.(0);
  if(!samples)return 0;
  const end=Math.min(samples.length,.052*a.sampleRate);
  for(let i=0;i<end;i++)if(Math.abs(samples[i])>.045)return Math.max(0,i/a.sampleRate-.005);
  return 0;
}
function decodeAll() {
  if (!ctx || !raw) return; const b = raw, n = new DataView(b).getUint32(0, true), ix = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); raw = null;
  for (const k in ix) ctx.decodeAudioData(b.slice(4 + n + ix[k][0], 4 + n + ix[k][0] + ix[k][1]), a => { SB[k] = a; if (/^(t[1-5]|b[12]|r[1-3]|n[123d]|slam)$/.test(k)) attackOffset[k]=ballAttack(a); if (k === 'amb') startAmb(a, ix[k][2] / 1000); }, () => { });
}
function startAmb(a, len) { const s = ctx.createBufferSource(); s.buffer = a; s.loop = true; s.loopStart = 0.3; s.loopEnd = 0.3 + len - 0.6; s.connect(ambGain); s.start(0, 0.3); ambGain.gain.setTargetAtTime(crowdBase * 7, now(), 1.2); crowdGain.gain.cancelScheduledValues(now()); crowdGain.gain.setTargetAtTime(0.012, now(), 1.2); }
function play(k, vol = 1, rate = 1, bus = master, wet = false, t0 = 0) { const a = SB[k]; if (!a) return null; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = a; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(bus); if (wet) g.connect(hall); s.start(now() + t0, attackOffset[k] || 0); return { s, g }; }
function noise(dur, type, freq, q, vol, t0 = 0, bus = master, offset) {
  if (!ctx) return;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); const t = now() + t0;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t, offset ?? RD()); s.stop(t + dur + 0.05);
}
function tone(freq, dur, type, vol, t0 = 0, slide = 0, bus = master) {
  if (!ctx) return;
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
  const g = ctx.createGain(); const t = now() + t0;
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function ball(v,pos,camera) {
  if(!audible())return;
  const bus=courtBus(pos,camera);
  if(SB.b1 && play(RD()<.6?'b1':'b2',.62*v,rnd(.93,1.05),bus,bus===master)){
    tone(88,.1,'sine',.3*v,0,.6,bus);
  }else{
    tone(95,.12,'sine',.5*v,0,.6,bus);
    noise(.05,'lowpass',900,1,.25*v,0,bus);
  }
}
const catches=['t1','t2','t3','t4','t5'];
function leather(bus,v) {
  if(SB.t1 && play(pick(catches),.34*v,rnd(.92,1.1),bus,bus===master))return;
  noise(.077,'bandpass',1320,.88,.51*v,0,bus,.24);
  tone(159,.088,'sine',.17*v,.003,.62,bus);
}
// 觀眾聲：真人歡呼疊在背景上，同時最多三段
const roar = [];
function crowd(ks, vol, rate = 1) {
  const k = pick(ks.filter(x => SB[x]));
  if (!k) return false;
  const t = now();
  for(let i=roar.length-1;i>=0;i--)if(roar[i].end<=t)roar.splice(i,1);
  // Rim impact and scoring can request the same cheer within a few
  // frames. Keep the louder hit. A short gasp can still lead a roar.
  const family=k.slice(0,2);
  const same=roar.find(r=>r.family===family && t-r.start<.23);
  if(same){
    if(same.g.gain.value<vol)same.g.gain.setTargetAtTime(vol,t,.025);
    return true;
  }
  if(roar.length>=3){
    const old=roar.shift();
    old.g.gain.setTargetAtTime(0,t,.042);
    old.s.stop(t+.22);
  }
  const r=play(k,vol,rate,crowdBus);
  r.family=family; r.start=t; r.end=t+SB[k].duration/rate;
  roar.push(r);
  return true;
}
function swell(v, up, hold) { const g = ambGain.gain, t = now(); g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v * 7, t + up); g.setTargetAtTime(crowdBase * 7, t + up + hold, 0.9); }
// The raw horn stays loud for nearly four seconds. Keep its onset at
// zero on the game clock, then make room for the net and announcers.
let horn;
function periodBuzzer(){
  if(!audible())return;
  const t=now();
  if(horn && t-horn.start<.35)return;
  const bus=ctx.createGain();
  bus.connect(master);
  horn={start:t,gain:bus.gain};
  bus.gain.setValueAtTime(1,t);
  bus.gain.setTargetAtTime(.42,t+.32,.155);
  bus.gain.setTargetAtTime(0,t+.87,.13);
  const clip=play('bz',.75,1,bus);
  if(clip)clip.s.stop(t+1.7);
  else {
    tone(196,1.2,'square',.12,0,0,bus);
    tone(233,1.2,'square',.09,0,0,bus);
  }
}
function clearHorn(){
  if(!horn || now()-horn.start>1.35)return;
  const t=Math.max(now(),horn.start+.12);
  horn.gain.cancelScheduledValues(t);
  horn.gain.setTargetAtTime(0,t,.12);
}
// ---- 啦啦隊的音樂：自己編的八小節電子舞曲（120 拍，跟舞步的十秒、十六秒對得上），第一次要用時算好存起來循環播 ----
let danceBuf=null,danceSrc=null,danceGain=null,danceWant=false;
function danceLoop(){
  const OA=window.OfflineAudioContext||window.webkitOfflineAudioContext; if(!OA)return Promise.resolve(null);
  const sr=ctx.sampleRate,B=.5,len=16,o=new OA(2,len*sr,sr),out=o.createDynamicsCompressor(); out.threshold.value=-14; out.ratio.value=5; out.connect(o.destination);
  const nb=o.createBuffer(1,sr,sr),nd=nb.getChannelData(0); for(let i=0;i<nd.length;i++)nd[i]=RD()*2-1;
  const env=(t,a,d,v)=>{const g=o.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(.0008,t+a+d);return g};
  const pan=x=>{if(!o.createStereoPanner)return out;const p=o.createStereoPanner();p.pan.value=x;p.connect(out);return p};
  const hit=(t,type,f,q,d,v,x=0)=>{const s=o.createBufferSource(),b=o.createBiquadFilter(),g=env(t,.001,d,v);s.buffer=nb;b.type=type;b.frequency.value=f;b.Q.value=q;s.connect(b);b.connect(g);g.connect(pan(x));s.start(t,RD()*.5);s.stop(t+d+.05)};
  const osc=(t,type,f,d,v,cut,x=0,det=0)=>{const s=o.createOscillator(),b=o.createBiquadFilter(),g=env(t,.006,d,v);s.type=type;s.frequency.value=f;s.detune.value=det;b.type='lowpass';b.frequency.setValueAtTime(cut,t);b.frequency.exponentialRampToValueAtTime(cut*.35,t+d);b.Q.value=2;s.connect(b);b.connect(g);g.connect(pan(x));s.start(t);s.stop(t+d+.05)};
  const kick=t=>{const s=o.createOscillator(),g=env(t,.002,.24,.95);s.frequency.setValueAtTime(165,t);s.frequency.exponentialRampToValueAtTime(44,t+.11);s.connect(g);g.connect(out);s.start(t);s.stop(t+.3)};
  const hz=n=>440*2**((n-69)/12),bars=[[33,[57,60,64]],[29,[57,60,65]],[36,[55,60,64]],[31,[55,59,62]]],hook=[[0,76],[.75,74],[1.5,72],[2,74],[2.75,72],[3.5,69]],hook2=[[0,72],[.75,72],[1.5,74],[2,76],[2.75,79],[3.5,76]];
  for(let b=0;b<8;b++){const t0=b*4*B,[root,ch]=bars[b%4];
    for(let k=0;k<4;k++){kick(t0+k*B);hit(t0+(k+.5)*B,'highpass',7800,.7,.05,.20,.25);hit(t0+(k+.25)*B,'highpass',9500,.7,.025,.07,-.3);hit(t0+(k+.75)*B,'highpass',9500,.7,.025,.09,-.3);if(k%2)for(const d of [0,.012,.025])hit(t0+k*B+d,'bandpass',1500,.9,.13,.34)}
    [0,.75,1.5,2.5,3,3.5].forEach((k,i)=>osc(t0+k*B,'sawtooth',hz(root+(i===4?12:0)),.19,.34,620));
    [.5,1.5,2.25,3.5].forEach(k=>ch.forEach((n,i)=>{osc(t0+k*B,'sawtooth',hz(n),.16,.075,2600,-.35+.35*i,-7);osc(t0+k*B,'sawtooth',hz(n),.16,.075,2600,.35-.35*i,8)}));
    if(b>=2)(b%2?hook2:hook).forEach(([k,n])=>osc(t0+k*B,'square',hz(n),.17,.085,3400,.12));
    if(b===7)for(let k=0;k<8;k++)hit(t0+(2+k*.25)*B,'bandpass',1900,1.1,.07,.10+.03*k,-.2+.05*k)}
  return new Promise((ok,no)=>{o.oncomplete=e=>ok(e.renderedBuffer);const p=o.startRendering();if(p&&p.catch)p.catch(no)});
}
export const sfx = {
  dance(on){
    danceWant=on; if(!ctx)return;
    if(!on){if(danceSrc){const s=danceSrc;danceSrc=null;danceGain.gain.setTargetAtTime(0,now(),.16);s.stop(now()+.9)}return}
    const go=()=>{if(!danceWant||danceSrc||!danceBuf)return;danceGain=ctx.createGain();danceGain.gain.value=0;danceGain.gain.setTargetAtTime(.34,now(),.05);danceGain.connect(crowdBus);danceSrc=ctx.createBufferSource();danceSrc.buffer=danceBuf;danceSrc.loop=true;danceSrc.connect(danceGain);danceSrc.start()};
    danceBuf?go():danceLoop().then(b=>{danceBuf=b;go()}).catch(()=>{});
  },
  dribble(v=1,pos,camera) { ball(v,pos,camera); },
  bounce(v=1,pos,camera) { ball(.85*v,pos,camera); },
  catch(v=1) { if(audible())leather(master,v); },
  rim(v=1,pos,camera,repeat=false) {
    if(!audible() || now()-rimAt<.035)return;
    rimAt=now();
    const bus=courtBus(pos,camera);
    // A second hit while the iron is still ringing needs only its attack.
    // The previous recorded tail continues across the new contact.
    if(repeat){
      tone(610+35*v,.118,'sine',.04+.09*v,0,.97,bus);
      noise(.055,'bandpass',2250,.82,.17+.21*v,0,bus,.19);
      return;
    }
    if(SB.r1 && play(pick(['r1','r2','r3']),.12+.5*v,rnd(.95,1.05),bus,bus===master))return;
    [620,1530,2390,3400].forEach((f,i)=>tone(f,.35-i*.06,'sine',.13*v/(i+1),0,0,bus));
    noise(.06,'highpass',2000,1,.15*v,0,bus);
  },
  board(v=1,pos,camera) {
    if(!audible())return;
    const bus=courtBus(pos,camera);
    noise(.12,'lowpass',500,1,.55*v,0,bus);
    tone(150,.1,'triangle',.25*v,0,.7,bus);
    // The non-positional thump is also used for a player falling.
    if(pos)noise(.105,'bandpass',1120,3,.23*v,.004,bus,.37);
  },
  swish(k='clean',ball,camera) {
    if(!audible())return;
    clearHorn();
    const bus=courtBus(ball?.pos,camera);
    // Sample entry velocity before net drag. A ball rolling off the lip
    // pulls much less nylon than a fast, clean drop through the cylinder.
    const finish=k==='dunk'?k:ball?.shot?.finish || k;
    const speed=ball?Math.min(1,Math.max(0,-ball.vel.y/7)):.8;
    const level=finish==='dunk'?.62:finish==='clean'?.8:finish==='bank'?.71:
      finish==='graze'?.64:finish==='rattle'?.45:.54;
    const gain=level*(.61+.39*speed);
    if(SB.n1){
      const clip=finish==='dunk'?'nd':finish==='clean'?pick(['n1','n1','n2']):
        finish==='bank' || finish==='graze'?'n2':'n3';
      if(play(clip,gain,rnd(.9,.97)+.13*speed,bus,bus===master))return;
    }
    noise(.28,'bandpass',2600+700*speed,.8,.67*gain,0,bus);
    noise(.18,'bandpass',5200,1,.32*gain,.05,bus);
  },
  buzzer:periodBuzzer,
  whistle() { if (!ctx) return; const o = ctx.createOscillator(); o.frequency.value = 2700 + RD() * 450; const l = ctx.createOscillator(); l.frequency.value = 38; const lg = ctx.createGain(); lg.gain.value = 180; l.connect(lg); lg.connect(o.frequency); const g = ctx.createGain(); const t = now(); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.03); g.gain.setValueAtTime(0.18, t + 0.38); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); o.connect(g); g.connect(master); g.connect(hall); o.start(t); l.start(t); o.stop(t + 0.55); l.stop(t + 0.55); },
  cheer(level = 1) { if (!audible()) return; if (SB.ch1) { crowd(level >= 0.85 ? ['ch3', 'ch4', 'ch5'] : level >= 0.45 ? ['ch1', 'ch2', 'ch5'] : ['ch1', 'ch2'], level >= 0.85 ? 0.72 : 0.2 + 0.48 * level, rnd(0.96, 1.05)); swell(crowdBase + 0.08 * level, 0.3, 2.2); return; } const t = now(), g = crowdGain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.09 + 0.38 * level, t + 0.25); g.linearRampToValueAtTime(crowdBase, t + 2.6); },
  oh() { if (!audible()) return; if (crowd(['oo1', 'oo2', 'oo3'], 0.6, rnd(0.95, 1.06))) return; const t = now(), g = crowdGain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0.2, t + 0.2); g.linearRampToValueAtTime(crowdBase, t + 1.2); },
};
// Let the arena rise with the possession, then leave space for the
// contact itself. Never read the predicted make. Misses reopen the mix
// for the rebound and a restart, timeout or replay clears the envelope.
let pressure=1,closePlay=null,accent=false,lastStop=-1;
function clearAccent(){
  closePlay=null;
  lastStop=-1;
  if(!accent)return;
  accent=false;
  const g=runBus.gain,t=now();
  g.cancelScheduledValues(t);
  g.setTargetAtTime(1,t,.055);
}
function audience(target){
  if(pressure===target)return;
  pressure=target;
  pressureBus.gain.setTargetAtTime(target,now(),target<1?.062:target>1?.31:.095);
}
sfx.pressure=(state,ball)=>{
  if(!ctx)return;
  const live=state.phase==='live' && !state.paused && !state.replay;
  const final=live && state.quarter>=4 && state.clock<=14 &&
    Math.abs(state.score[0]-state.score[1])<=3;
  closePlay=final ? state : null;
  if(accent && !live && (state.paused || state.replay ||
     (state.phase!=='dead' && state.phase!=='inbound' && state.phase!=='ft')))
    clearAccent();
  const tight=live && state.shotClock<=5 && state.shotClock<state.clock;
  let target=1;
  if((final || tight) && !ball.missed){
    // A last possession builds into the release. Keep the audience
    // listening through a bounce on the rim, not through the rebound.
    const last=final && state.clock<=5;
    if(ball.state==='shot' && ball.shot){
      if(!ball.rimTouched)target=last?.36:final?.52:.79;
      else if(last)target=.68;
    }else if(ball.state==='held' || ball.state==='pass')target=last?1.36:final?1.23:1.12;
  }else if(live && state.trans && state.trans.team===state.poss){
    // On the break, follow the actual push upcourt. Hysteresis stops
    // a runner hovering at the speed threshold from pumping the crowd.
    const pass=ball.state==='pass', v=pass?ball.vel:ball.holder?.vel;
    if(v && (pass || ball.state==='held')){
      const forward=v.x*state.attack[state.poss];
      if(forward>(pass?5:pressure===1.16?2.3:3.4))target=1.16;
    }
  }
  audience(target);
};

// A deflection is a flat slap with the ball ringing underneath it.
// Catching a rebound already plays the leather catch sample. Supply
// only the quieter, delayed body contact, not a second full catch.
let swatAt=-1,boardAt=-1,bumpAt=-1;
const audible=()=>ctx && ctx.state==='running' && master.gain.value>0;
function courtBus(pos,camera){
  if(!ctx.createStereoPanner || !pos || !camera)return master;
  const bus=ctx.createStereoPanner();
  bus.pan.value=shoePan(pos,camera);
  bus.connect(master);bus.connect(hall);
  return bus;
}
// Start only the short finger release here. A lane interception can
// change the receiver, so the floor and catch are separate physics events.
sfx.pass=(pos,vel,camera)=>{
  if(!audible())return;
  const bus=courtBus(pos,camera);
  const speed=Math.min(1,Math.hypot(vel.x,vel.y,vel.z)/17);
  noise(.072,'bandpass',1520+840*speed,.8,.12+.24*speed,0,bus,.27);
  noise(.092,'bandpass',765,1,.08+.17*speed,.009,bus,.36);
};
// A poke is an exposed slap on the outside of the ball. There is no
// catch sound until one of the ten players actually secures the ball.
sfx.poke=(pos,camera)=>{
  if(!audible())return;
  const bus=courtBus(pos,camera);
  noise(.052,'bandpass',2940,.78,.63,0,bus,.22);
  tone(185,.091,'sine',.18,.004,.59,bus);
};
sfx.receive=(ball,p,camera,how,user)=>{
  if(!audible())return;
  const bus=courtBus(ball.pos,camera), v=ball.vel;
  // Hands moving with the ball cushion a lead pass. Closing on the
  // opposite vector produces a much firmer catch at the same pass speed.
  const impact=Math.min(1,Math.hypot(v.x-p.vel.x,v.y,v.z-p.vel.z)/17);
  const steal=how==='steal', loose=how==='loose';
  const level=steal?1.25:loose?.65:how==='rebound'?1.2:
    (.39+.68*impact)*(user?1:.86);
  leather(bus,level);
  if(steal){
    noise(.085,'bandpass',2090,.84,.48,0,bus,.15);
    stopReaction(.37);
  }
  if(steal || (how==='pass' && impact>.42)){
    tone(147,.118,'sine',.19*impact,.008,.61,bus);
  }
};
sfx.block=(pos,camera)=>{
  if(!audible() || now()-swatAt<.11)return;
  swatAt=now();
  const bus=courtBus(pos,camera);
  noise(.063,'bandpass',2350,.86,.62,0,bus);
  noise(.098,'bandpass',810,1.1,.33,.008,bus,.32);
  tone(163,.124,'sine',.28,.004,.53,bus);
  audience(1);
  stopReaction(.42);
  sfx.oh();
};
sfx.rebound=(pos,camera,offensive)=>{
  if(!audible() || now()-boardAt<.14)return;
  boardAt=now();
  const bus=courtBus(pos,camera);
  const scale=offensive?1:.78;
  stopReaction(offensive?.29:.24);
  tone(131,.143,'sine',.21*scale,.012,.59,bus);
  noise(.105,'bandpass',685,.87,.42*scale,.018,bus,.41);
  noise(.144,'bandpass',1490,.66,.21*scale,.041,bus,.58);
};
sfx.bump=(strength=.35)=>{
  if(!audible() || now()-bumpAt<.16 || !(strength>0))return;
  bumpAt=now();
  const v=Math.min(.8,strength);
  tone(112,.133,'sine',.26*v,0,.54);
  noise(.117,'lowpass',525,.8,.57*v,.003,master,.14);
  noise(.145,'bandpass',1370,.81,.23*v,.015,master,.65);
};
// Keep the sample choices on the original random stream. Audible events
// below depend solely on contact and never consume another random number.
const shoeState=new WeakMap();
function sole(p){
  let c=shoeState.get(p);
  if(!c)shoeState.set(p,c=new ShoeContact(p));
  return c;
}
let colourAt=0,landAt=-1,cutAt=-1;
sfx.shoeColour=p=>{
  if(!ctx || now()-colourAt<.12)return;
  colourAt=now();
  const sample=RD(),pitch=RD();
  if(!p.onCourt || p.staff)return;
  const c=sole(p);
  c.sample=Math.floor(sample*7);c.pitch=.92+.15*pitch;
};
function playShoe(p,camera,kind,level){
  const c=sole(p), landing=kind==='land';
  const bus=courtBus(p.pos,camera);
  c.sample=(c.sample+3)%7;
  const offset=.13*c.sample;
  if(landing){
    // Short rubber slap over a low, damped floor resonance. Weight comes
    // from the same descent speed that drives the knee compression.
    tone(118-32*c.volume,.094,'sine',.19*level,0,.54,bus);
    noise(.067,'bandpass',840,1,.56*level,.004,bus,offset);
    noise(.041,'highpass',1950,.8,.19*level,0,bus,offset);
    return;
  }
  const turn=kind==='cut';
  const rate=c.pitch*(turn?1.10:.96);
  if(!play('q'+(c.sample+1),.215*level,rate,bus,bus===master)){
    tone(2520*rate,.066,'sine',.046*level,0,turn?1.25:.88,bus);
  }
  noise(turn?.055:.094,'bandpass',turn?1870:1040,1,.27*level,0,bus,offset);
}
// Pick the strongest audible landing and shoe drag independently. A
// defender planting on the same frame must not mask a dunk landing.
sfx.courtFeet=(players,dt,phase,camera,ball,ctrl)=>{
  if(!ctx || ctx.state!=='running' || !master.gain.value || !(dt>0))return;
  const cuts=phase==='live'||phase==='practice'||phase==='contest3'||phase==='contestD';
  if(!cuts && phase!=='dead' && phase!=='ft')return;
  let land,slide,kind,loud=0,scuff=0;
  for(const p of players){
    if(!p.onCourt || p.hidden || !p.A)continue;
    const contact=sole(p),event=contact.step(p,dt,cuts);
    if(!event)continue;
    const distance=Math.hypot(p.pos.x-ball.x,p.pos.z-ball.z);
    const volume=contact.volume*(p===ctrl?1:Math.max(.2,.94-.074*distance));
    if(event==='land'){
      if(volume>loud){loud=volume;land=p;}
    }else if(volume>scuff){scuff=volume;slide=p;kind=event;}
  }
  const t=now();
  if(land && t-landAt>.092){playShoe(land,camera,'land',loud);landAt=t;}
  if(slide && t-cutAt>.13){playShoe(slide,camera,kind,scuff);cutAt=t;}
};
// Shape the existing cheer/gasp and ambient crowd together. Never queue
// a second voice sample or change the horn, commentator or contact buses.
function startRise(g,t){
  if(g.cancelAndHoldAtTime)g.cancelAndHoldAtTime(t);
  else {g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);}
}
function stopReaction(rise){
  if(!closePlay || closePlay.phase!=='live' || closePlay.clock<=0)return;
  const t=now();
  // A block and its immediate recovery are one defensive play.
  if(t-lastStop<.48)return;
  lastStop=t;accent=true;
  const g=runBus.gain;
  startRise(g,t);
  g.linearRampToValueAtTime(1+rise,t+.17);
  g.linearRampToValueAtTime(1,t+.88);
}
sfx.runLift=(level,moment,state)=>{
  if(!audible() || !(level>0) || state?.paused || state?.replay)return;
  const g=runBus.gain,t=now(),peak=1+.21*Math.min(1,level);
  startRise(g,t);
  // The score has already changed here. A buzzer alone is not evidence
  // of a lead change. Include free throws, and don't key off display text.
  if(moment?.clutch && state?.quarter>=4 && state.clock<=state.qlen/4){
    const lead=state.score[moment.team]-state.score[1-moment.team];
    if(lead>=0 && lead<=moment.points){
      accent=true;
      const last=state.clock<=5;
      const lift=(lead===0?.32:lead<moment.points?.52:.41)*(last?1.23:1)*Math.min(1,level);
      g.linearRampToValueAtTime(1+lift,t+.22);
      g.linearRampToValueAtTime(1+lift*.69,t+(last?1.65:1.04));
      g.linearRampToValueAtTime(1,t+(last?3.28:2.52));
      return;
    }
  }
  accent=false;
  g.linearRampToValueAtTime(peak,t+.36);
  g.setValueAtTime(peak,t+1.2);
  g.linearRampToValueAtTime(1,t+2.8);
};
// 主場觀眾齊喊「防守！」＋兩下拍手；喊加油
sfx.slap = () => { if (!ctx) return; for (let i = 0; i < 2; i++) noise(0.035, 'bandpass', 1700 + i * 700, 0.9, 0.16, i * 0.009); };
sfx.chant = () => { if (!ctx) return; const clap = t0 => { for (let i = 0; i < 3; i++) noise(0.05, 'bandpass', 1500 + i * 500, 0.9, 0.09, t0 + i * 0.012); }; if (SB.def) { play('def', 0.5, rnd(0.98, 1.02), crowdBus); clap(0.86); clap(1.1); return; } for (const [t0, f] of [[0, 330], [0.32, 262]]) { noise(0.24, 'bandpass', f * 2.2, 1.5, 0.22, t0); noise(0.22, 'bandpass', f * 4.1, 2, 0.1, t0); tone(f, 0.22, 'sawtooth', 0.025, t0); } clap(0.62); clap(0.82); };
sfx.goTeam = () => { if (ctx) crowd(['go', 'tpe'], 0.5); };
// 完美出手的提示音：短而亮的一聲
sfx.perfect = () => { tone(1568, 0.16, 'sine', 0.13, 0); tone(2349, 0.22, 'sine', 0.1, 0.045); tone(3136, 0.12, 'triangle', 0.035, 0.045); };
// 灌籃：手拍在鐵框上、籃框彈回來抖幾下、低沉的一聲
sfx.slam=(v=1,pos,camera)=>{
  if(!audible())return;
  const bus=courtBus(pos,camera);
  if(SB.slam && play('slam',.95*v,rnd(.95,1.05),bus,bus===master))return;
  tone(60,.35,'sine',.6*v,0,.5,bus);
  noise(.18,'lowpass',300,1,.5*v,0,bus);
};
// 水墨定格：起跳前的吸氣風聲、定格那一記大鼓
sfx.whoosh = () => { if (ctx) play('whs', 0.5, rnd(0.92, 1.05), master, true); };
sfx.ink = (v = 1) => { if (ctx) play('ink', 0.95 * v, rnd(0.96, 1.03), master, true); };
sfx.hush = v => { if (hushBus) hushBus.gain.setTargetAtTime(1 - v, now(), v ? 0.02 : 0.1); };   // 定格時全場突然安靜，放開後歡呼炸開
sfx.groan = () => { if (!ctx) return; if (!crowd(['aw1'], 0.6, rnd(0.95, 1.05))) noise(0.9, 'bandpass', 420, 0.8, 0.18); };
sfx.whistle2 = () => { sfx.whistle(); setTimeout(() => sfx.whistle(), 260); };
sfx.setCrowd = (v) => { crowdBase = v; if (!ctx) return; if (SB.amb) ambGain.gain.setTargetAtTime(v * 7, now(), 0.6); else crowdGain.gain.setTargetAtTime(v, now(), 0.6); };
export function audioSleep(z) { if (ctx) (z ? ctx.suspend() : ctx.resume()).catch(() => { }); }   // 切到背景就安靜，回來再繼續
export function setMuted(m) { if (master) master.gain.value = m ? 0 : 0.8; if(m)clearAccent(); }
// ---------- 主播語音：用到才解碼，最近用過的留著 ----------
const VC = new Map(), VE = new WeakMap();
function envOf(b) { const d = b.getChannelData(0), w = Math.round(b.sampleRate / 40), n = Math.ceil(d.length / w), e = new Float32Array(n); let m = 1e-4; for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = i * w; j < Math.min(d.length, (i + 1) * w); j += 6) { s += d[j] * d[j]; c++; } e[i] = Math.sqrt(s / Math.max(1, c)); if (e[i] > m) m = e[i]; } for (let i = 0; i < n; i++) e[i] /= m; VE.set(b, e); return e; }   // 每秒 40 格的音量（給主播對嘴用）
export const voice = {
  play(id, bytes, gain = 1, pan = 0) {
    if (!ctx || !voiceBus) return null; const h = { stop: false, src: null, g: null };
    const go = buf => { if (h.stop) return; h.env = VE.get(buf) || envOf(buf); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = gain; s.connect(g); if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(voiceBus); } else g.connect(voiceBus); s.start(); h.src = s; h.g = g; };
    const c = VC.get(id); if (c) { VC.delete(id); VC.set(id, c); go(c); return h; }
    ctx.decodeAudioData(bytes(), buf => { VC.set(id, buf); if (VC.size > 90) VC.delete(VC.keys().next().value); go(buf); }, () => { }); return h;
  },
  // 好幾小段接成一句：全部解好碼，再照聲音卡的時鐘一次排好，接縫不受畫面快慢影響。L＝[{id, bytes, dur}]，J＝前後重疊幾秒
  chain(L, gain = 1, pan = 0, J = 0.05) {
    if (!ctx || !voiceBus) return null; const h = { stop: false, src: null, g: null, all: [] };
    Promise.all(L.map(({ id, bytes }) => new Promise(ok => { const c = VC.get(id); if (c) { VC.delete(id); VC.set(id, c); ok(c); return; } ctx.decodeAudioData(bytes(), b => { VC.set(id, b); if (VC.size > 90) VC.delete(VC.keys().next().value); ok(b); }, () => ok(null)); }))).then(B => {
      if (h.stop) return; const g = h.g = ctx.createGain(); g.gain.value = gain; if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(voiceBus); } else g.connect(voiceBus);
      const t0 = ctx.currentTime + 0.005; let t = 0, n = 0; for (const x of L) n += x.dur - J; const E = h.env = new Float32Array(Math.ceil((n + J + 0.2) * 40));
      B.forEach((b, i) => { if (b) { const s = ctx.createBufferSource(); s.buffer = b; s.connect(g); s.start(t0 + t); h.all.push(s); h.src = s; const e = VE.get(b) || envOf(b), o = Math.round(t * 40); for (let k = 0; k < e.length && o + k < E.length; k++) E[o + k] = Math.max(E[o + k], e[k]); } t += L[i].dur - J; });
    }); return h;
  },
  // 收口：先把聲音壓到 g 倍，at 秒後（講話的停頓點）才收掉，不會切在字中間
  fade(h, g, at, f = 0.1) { if (!h.src) { h.stop = true; return; } h.stop = true; const n = ctx.currentTime, p = h.g.gain, v = p.value, m = Math.min(0.16, at * 0.45); p.cancelScheduledValues(n); p.setValueAtTime(v, n); p.linearRampToValueAtTime(v * g, n + m); p.setValueAtTime(v * g, n + Math.max(m, at - f)); p.linearRampToValueAtTime(0, n + at); try { h.src.stop(n + at + 0.03); } catch (e) { } },
  stop(h, t = 0.07) { h.stop = true; if (!h.src) return; const n = ctx.currentTime; h.g.gain.setValueAtTime(h.g.gain.value, n); h.g.gain.linearRampToValueAtTime(0, n + t); try { h.src.stop(n + t + 0.02); } catch (e) { } },
  duck(on) { if (crowdBus) crowdBus.gain.setTargetAtTime(on ? 0.55 : 1, ctx.currentTime, on ? 0.08 : 0.35); },   // 有人講話時觀眾聲小一點
};
