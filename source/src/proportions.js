// 只在讀取球員模型時修改靜止姿勢。蒙皮、四肢 IK、碰撞與陰影共用同一套位置。
import { B, XP, clamp, lerp, smooth, qrot } from './skel.js';
import faces from './faces.json';

export function fitAthlete(name, height, positions, joints, offsets, inverse, indices, weights, skin) {
  const chin = faces[name].f[22], crown = height - chin;
  const base = joints.slice(), hip = base[B.Hips*3+1];
  const shoulderY = (base[B.LArm*3+1] + base[B.RArm*3+1])*.5;
  const width = base[B.LArm*3] - base[B.RArm*3];
  // 保留髮型和各自的輪廓差異。頭頂及鞋底固定，騰出的高度放回胸椎。
  const headScale = clamp(lerp(1,height/(7.85*crown),.82), .85, 1);
  const rise = crown*(1-headScale) + clamp((chin-shoulderY-height*.064)*.65, -.006, .019);
  const widen = clamp((height*.222-width)*.35,0,.014);
  const arms = [];
  for (const j of [B.LArm, B.RArm]) {
    const s=j*3, e=s+3, w=e+3;
    const len = k => Math.hypot(offsets[k],offsets[k+1],offsets[k+2]);
    const length = len(e)+len(w);
    // 腕部以下只做平移，不改變指骨、掌心與籃球的相對尺寸。
    const scale = clamp(lerp(1,height*.311/length,.82),1.01,1.095);
    arms.push({s,e,w,scale});
  }
  function fit(v,i,limb=0,palm=0) {
    const x=v[i], y=v[i+1], z=v[i+2];
    if (y<hip-.55) return;
    const side=x>0?1:-1, {s,e,w,scale}=arms[x>0?0:1];
    const lateral=Math.abs(x);
    const head=smooth(shoulderY+.005,chin-.012,y);
    const neck=smooth(shoulderY-.039,chin-.018,y)*(1-head);
    const torso=clamp((y-hip)/(shoulderY-hip));
    const shoulder=smooth(.04,Math.abs(base[s]),lateral);
    // 沿上臂和前臂的軸伸長，從腋下往軀幹逐漸減弱，避免拉扯球衣。
    const u=clamp((base[s+1]-y)/(base[s+1]-base[e+1]));
    const t=lerp(clamp((base[e+1]-y)/(base[e+1]-base[w+1])),1,palm);
    const axis=k=>base[s+k]+u*(base[e+k]-base[s+k])+t*(base[w+k]-base[e+k]);
    const ax=axis(0), ay=axis(1), az=axis(2);
    const shoulderBlend=smooth(.123,.214,lateral)*smooth(.18,.102,Math.hypot(x-ax,z-az));
    const arm=lerp(shoulderBlend,limb,smooth(.04,.18,base[s+1]-y));
    const mass=.06*arm*(1-palm)*smooth(-.048,.07,base[s+1]-y)*smooth(.025,.16,y-base[w+1]);
    const lift=lerp(torso,1,arm)*rise;
    const widthShift=widen*side*shoulder*lerp(torso,1,arm);
    const extra=arm*(scale-1);
    v[i]=lerp(x+widthShift+(ax-base[s])*extra+(x-ax)*mass,base[B.Head*3]+(x-base[B.Head*3])*headScale,head);
    v[i+1]=lerp(y+lift+(ay-base[s+1])*extra,height-(height-y)*headScale,head);
    v[i+2]=lerp(z+(az-base[s+2])*extra+(z-az)*mass,base[B.Head*3+2]+(z-base[B.Head*3+2])*headScale,head);
    v[i]-=(x-base[B.Neck*3])*neck*.055;
    v[i+2]-=(z-base[B.Neck*3+2])*neck*.04;
  }
  // 手臂垂下時可能緊貼短褲。靠原始蒙皮權重區分手和腿，指掌整體跟著手腕。
  for (let i=0;i<positions.length/3;i++) {
    let limb=0,palm=0;
    for (let j=i*4;j<i*4+4;j++) {
      const b=indices[j];
      if (b>=B.LArm && b<=B.LHand || b>=B.RArm && b<=B.RHand || b>=22) limb+=weights[j];
      if (b===B.LHand || b===B.RHand || b>=24) palm+=weights[j];
    }
    fit(positions,i*3,smooth(0,150,limb),smooth(0,100,palm));
  }
  for (let j=B.Spine;j<=B.Head;j++) fit(joints,j*3);
  for (let h=0;h<2;h++) {
    const {s,e,w,scale}=arms[h], dx=h?-widen:widen;
    joints[s-2]+=rise;
    for (const k of [s,e,w,3*(22+h)]) {
      for(let d=0;d<3;d++) joints[k+d]+=(base[k+d]-base[s+d])*(scale-1);
      joints[k]+=dx; joints[k+1]+=rise;
    }
    for(let j=24+h*10;j<34+h*10;j++)
      for(let d=0;d<3;d++) joints[3*j+d]+=joints[w+d]-base[w+d];
  }
  // 部分模型把指根或第二節標在腕骨上，彎曲時會把指尖拉成長刺。
  // 用同一人另一手的指節在手掌座標系中鏡射，兩手腕的旋轉仍各自保留。
  const rot = new Float32Array(4);
  for (let k=24;k<44;k+=2) {
    const other=k<34?k+10:k-10, hand=XP[k];
    const length=j=>Math.hypot(...offsets.subarray(j*3,j*3+3));
    if (length(k)>=.7*length(other) && length(k+1)>.012) continue;
    if (length(other)<.075 || length(other+1)<.012) continue;
    // 指骨錯位時，手背的頂點也可能跟著指尖轉。將指根之前的皮膚交回手腕控制。
    const root=.9*length(other), distal=.88*(length(other)+length(other+1));
    for (let j=0;j<skin.length;j++) {
      if (skin[j]!==k && skin[j]!==k+1) continue;
      const a=(j>>2)*3, w=hand*3;
      const r=Math.hypot(positions[a]-joints[w],positions[a+1]-joints[w+1],positions[a+2]-joints[w+2]);
      if (r<root) skin[j]=hand;
      else if (r<distal) skin[j]=k;
    }
    rot.set(inverse.subarray(hand*4,hand*4+4)); rot[3]*=-1;
    for (let t=0;t<2;t++) {
      const j=k+t, a=(other+t)*3;
      qrot(joints,j*3,rot,0,-offsets[a],offsets[a+1],offsets[a+2]);
      for (let d=0;d<3;d++) joints[j*3+d]+=joints[XP[j]*3+d];
    }
  }
  // 將關節位置差轉回父骨座標，保留原來的關節轉軸。
  const delta=new Float32Array(3);
  for(let j=1;j<XP.length;j++) {
    const p=XP[j], shift=d=>joints[j*3+d]-base[j*3+d]-joints[p*3+d]+base[p*3+d];
    qrot(delta,0,inverse,p*4,shift(0),shift(1),shift(2));
    for(let d=0;d<3;d++) offsets[j*3+d]+=delta[d];
  }
  return {headScale, base};
}
