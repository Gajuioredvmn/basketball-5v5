// Hand-authored upper-body phrasing, in the permanent order of response-book.
// The sampled overlay still defines the gesture, finger sequence and timing.
// Each accent is [time, spine pitch/yaw/roll in degrees, left arm, right arm].
// Arms use relative joint angles, never a world-space wrist displacement.
import {clamp,smooth,qexp,qmul} from './skel.js';

const rest=[0,0,0,0,0,0];
// clavicle lift/reach, upper arm lift, elbow flex, forearm roll, hand flex
const ease=[-2,-1,1,2,1,3], press=[-2,3,1,2,-4,6], draw=[1,-3,1,6,3,-4];
const turn=[1,1,3,3,8,-3], raise=[4,0,5,3,-2,1], show=[1,-2,4,2,6,5];
const reach=[2,4,2,1,-1,-4], shrug=[5,2,0,4,-3,4], flick=[0,1,2,1,-7,-6];
const gather=[-1,2,0,5,-1,-2], open=[2,-3,5,1,4,2], sweep=[0,3,4,2,-6,2];
const phrasing=[
  ['收肩前傾，雙手壓穩', [.20,-2, 3, 1,draw,ease], [.48, 5,-3, 0,press,press], [.78, 1, 1,-1,ease,rest]],
  ['探肩側問，翻腕回看', [.17, 2,-4, 4,shrug,rest], [.41, 4, 6,-3,turn,reach], [.68,-3, 2, 2,flick,ease]],
  ['蓄肩挺胸，右肘回扣', [.24, 6, 1,-2,gather,gather], [.43,-6,-6, 1,open,raise], [.69, 3, 4, 2,ease,draw]],
  ['側身擋開，前送定住', [.18, 1, 7,-3,draw,open], [.54, 5,-3, 2,reach,press], [.82, 2,-2, 0,press,ease]],
  ['沉肩轉胸，單臂帶回', [.26, 3, 1, 0,ease,ease], [.57,-1,-6, 2,reach,draw], [.79, 0, 2, 1,gather,rest]],
  ['左探右晃，甩腕收勢', [.19,-1, 4,-5,raise,turn], [.48, 2,-5, 4,turn,shrug], [.71,-2, 3,-2,flick,draw]],
  ['低肩斂肘，抬腕示意', [.27, 4,-2, 1,gather,ease], [.51, 1, 3,-3,turn,draw], [.75, 2, 0, 0,ease,gather]],
  ['展肩迎前，交替抬肘', [.16,-2, 1, 1,open,open], [.39, 5,-4, 3,raise,show], [.67, 3, 5,-3,show,raise]],
  ['小幅轉身，偏肩停看', [.25, 1,-5,-1,ease,draw], [.58, 3,-1, 3,rest,turn], [.82,-1, 4, 1,draw,ease]],
  ['攏臂後仰，挺身展開', [.21,-4, 2, 2,gather,draw], [.44, 5, 3,-2,open,reach], [.76,-2,-4, 0,raise,show]],
  ['斜肩挑腕，反向掃回', [.24,-3, 5, 4,flick,draw], [.47, 2,-7, 0,sweep,turn], [.65, 0, 2,-4,press,raise]],
  ['沉胸收臂，徐徐拉直', [.21, 2, 0, 1,ease,gather], [.46, 4, 2,-1,draw,gather], [.81,-3,-1, 0,ease,ease]],
  ['快探雙肩，收肘再送', [.17, 5,-3, 2,press,reach], [.37,-2, 1,-3,draw,draw], [.66, 6, 5, 0,reach,sweep]],
  ['展胸讓位，側掌引導', [.25,-2,-4, 2,open,ease], [.55, 2, 6, 3,draw,show], [.74, 3, 3,-1,gather,sweep]],
  ['雙肩頂前，闊肘後收', [.23, 6, 4, 1,reach,press], [.49,-3, 2,-3,raise,open], [.73, 1,-5, 2,draw,draw]],
  ['下沉反彈，抬肩兩拍', [.19, 5, 0, 2,gather,press], [.38,-4, 3,-2,raise,raise], [.62, 2,-4, 3,shrug,draw]],
  ['旋胸聳肩，掌心攤開', [.22, 1,-6,-2,draw,turn], [.52,-3, 4, 4,shrug,shrug], [.78, 3, 1, 0,show,show]],
  ['探身分掌，雙肘緩落', [.18, 3, 4, 2,reach,turn], [.45, 4,-4,-2,show,open], [.77, 1, 0, 0,press,press]],
  ['低頭縮肩，側轉鬆開', [.28, 5,-3,-1,shrug,gather], [.54, 3,-6, 3,gather,ease], [.80,-1, 2, 1,ease,turn]],
  ['挺胸定肩，單掌下壓', [.24,-3,-1, 0,open,draw], [.50, 2, 5,-2,ease,press], [.83, 0, 1, 1,rest,press]],
  ['輕點下巴，兩手畫圈', [.20, 1,-3, 1,turn,ease], [.45, 3, 2,-1,show,turn], [.72,-1, 1, 1,ease,show]],
  ['斜站偏頭，慢半拍甩手', [.27,-4, 6, 5,ease,flick], [.60,-2,-3, 2,rest,sweep], [.85, 1, 2,-1,ease,flick]],
  ['縮頸收腹，短促一頓', [.22, 5, 1, 0,press,draw], [.42, 1,-1, 0,draw,press], [.70, 3, 0, 0,press,ease]],
  ['聳肩晃身，憨憨攤掌', [.19, 3, 5,-5,shrug,show], [.44,-3,-5, 5,show,shrug], [.74, 2, 3,-3,open,ease]],
  ['慢慢直起，長臂垂擺', [.31, 6, 0, 1,ease,rest], [.62,-4, 2,-1,open,ease], [.86,-1, 0, 0,rest,ease]],
  ['連蹬兩下，雙肘亂揮', [.15, 4,-6, 3,raise,flick], [.34,-5, 6,-3,flick,raise], [.59, 5,-3, 2,sweep,open]],
  ['躬身縮肘，手心朝內', [.26, 4, 2, 2,gather,gather], [.53, 2, 4, 1,gather,turn], [.80, 3, 1, 0,rest,gather]],
  ['仰頭張臂，猛然下劈', [.18,-6,-2,-1,raise,raise], [.40, 7, 3, 2,press,sweep], [.63,-3,-4, 1,open,open]],
  ['穩站送肩，掌心慢推', [.25, 0, 3,-1,ease,reach], [.56, 3, 1, 1,press,reach], [.82, 1,-1, 0,ease,press]],
  ['抖肚聳肩，雙手拍打', [.17, 2, 4, 6,shrug,shrug], [.37, 4,-4,-6,press,open], [.64,-2, 3, 4,shrug,press]],
  ['微偏半身，掌刃劃線', [.23, 1, 6, 1,rest,draw], [.49, 2,-2, 0,ease,sweep], [.77, 0, 3,-1,rest,ease]],
  ['連點三拍，拉開嗓門', [.13, 5, 2, 1,press,press], [.31,-4,-3,-1,raise,raise], [.56, 6, 1, 2,open,open]],
  ['沉胯定住，沉掌橫切', [.29, 4,-1, 0,press,draw], [.52, 3, 6, 0,press,sweep], [.84, 2,-1, 0,ease,press]],
  ['拱背收手，輕輕合掌', [.24, 5, 2, 3,gather,gather], [.58, 1,-2, 2,draw,draw], [.83, 2, 0, 1,gather,ease]],
  ['紋風不動，指尖微抬', [.33, 1, 0, 0,rest,rest], [.59, 0, 1, 0,rest,flick], [.88, 1, 0, 0,rest,rest]],
  ['歪頭弓身，手腕亂轉', [.16, 3,-5, 6,flick,turn], [.36,-2, 7,-5,turn,flick], [.61, 4,-4, 4,flick,shrug]],
  ['先頓後開，袖手轉身', [.30,-1, 2,-2,ease,ease], [.63, 1, 5,-1,open,turn], [.87, 0,-1, 0,ease,rest]],
  ['蹬地前壓，雙拳齊上', [.18, 7, 0, 0,gather,gather], [.41,-6, 1, 1,raise,reach], [.67, 4,-2, 0,press,press]],
  ['碎步點頭，手指不停', [.14, 2, 4, 2,turn,flick], [.33, 3,-4, 2,flick,turn], [.57, 1, 4,-2,turn,flick]],
  ['鼓胸甩肩，拳掌相碰', [.20,-5, 3, 3,open,draw], [.46, 6,-2,-4,sweep,press], [.72, 1, 2, 3,draw,shrug]],
  ['躬身湊近，雙手托住', [.21, 4,-1, 3,gather,show], [.47, 2, 4, 2,show,ease], [.75, 1,-2, 1,ease,gather]],
  ['揚頭撥開，敞胸定格', [.26,-5,-3, 1,sweep,sweep], [.55,-7, 2,-2,open,open], [.86,-2, 1, 0,open,rest]],
  ['拍掌前撲，轉身起鬨', [.15, 6, 3,-4,raise,press], [.36,-3,-7, 4,open,raise], [.60, 4, 5,-2,press,raise]],
  ['凝神提腕，一筆一頓', [.32, 2, 1,-1,rest,gather], [.61, 3,-3, 1,rest,reach], [.89, 0,-1, 0,rest,ease]],
  ['沉肩封身，側臉一瞥', [.28, 1, 5, 0,press,rest], [.56, 0,-6, 1,rest,rest], [.85, 1, 1, 0,ease,rest]],
  ['縮脖搓指，忽然彈開', [.18, 6,-4, 5,gather,flick], [.35,-5, 2,-6,show,open], [.58, 3, 6, 3,flick,flick]],
  ['扶額微頓，指尖數點', [.27, 3,-2, 2,draw,raise], [.51, 1, 3, 0,ease,flick], [.79, 2,-1,-1,rest,press]],
  ['咬牙抬膝，雙臂交替', [.17, 7, 4, 1,press,raise], [.39, 5,-5,-1,raise,press], [.65, 6, 3, 1,draw,reach]],
  ['斜身擰肘，粗聲一甩', [.22, 3, 7, 2,draw,sweep], [.53, 4,-4,-3,press,flick], [.80, 1, 2, 1,rest,draw]],
  ['挺肚後仰，單掌招呼', [.23,-4, 1, 3,ease,open], [.50,-2,-3,-3,rest,show], [.76, 2, 2, 2,ease,open]],
  ['迎風張肩，大臂一揮', [.20,-3, 5, 2,open,raise], [.46, 2,-6,-1,show,sweep], [.71,-1, 3, 0,ease,open]],
  ['懶洋洋歪著，手腕一垂', [.34, 5, 2, 6,rest,rest], [.64, 4,-1, 7,rest,flick], [.90, 2, 1, 2,rest,ease]],
  ['鎖肩凝視，指掌一收', [.24, 2,-4, 0,gather,press], [.49, 4, 1, 0,press,gather], [.78, 1,-1,-1,draw,ease]],
  ['闊步迎上，兩掌搓揉', [.19, 4, 2,-2,reach,gather], [.44, 3,-3, 3,gather,reach], [.70, 0, 1,-2,show,ease]],
  ['縮肩低頭，手指打結', [.30, 7,-1, 3,shrug,shrug], [.57, 6, 2,-3,gather,gather], [.84, 5, 0, 1,gather,rest]],
  ['彈跳前傾，手停不住', [.12, 3,-5, 2,flick,raise], [.30,-3, 5,-3,raise,flick], [.54, 4,-2, 3,flick,sweep]],
  ['左搖右擺，掌心打拍', [.18,-2, 3, 6,show,rest], [.43,-1,-4,-6,rest,show], [.68, 1, 3, 5,show,flick]],
  ['叉腿穩住，伸臂指遠', [.27,-2, 6,-1,rest,raise], [.55, 0, 7,-2,ease,reach], [.83, 1, 2, 0,rest,reach]],
  ['摟肩輕晃，胸口一拍', [.21, 2,-3,-4,open,gather], [.48, 3, 3, 4,gather,press], [.77, 1,-1,-2,open,ease]],
  ['昂首沉氣，重拳落定', [.25,-3, 0,-1,raise,raise], [.45, 8,-1, 0,press,press], [.81, 3, 1, 0,press,rest]]
];
export const GESTURE_STYLES=phrasing.map(p=>p[0]);
export const GESTURE_CHANNELS=15;
const start=[0,0,0,0,rest,rest],end=[1,0,0,0,rest,rest];
// Maintain two-handed contact and face/jersey touches by moving the whole
// upper body as a unit. This also covers the mirrored hand of a lefty.
const linked=/^(?:h(?!Shake)|g(?:Clap|MadClap|Kong|Sleep|House|Whisper|Head|Palm|MyBad|Me|Clean|Beg|Brush)|w(?:Clasp|Chest|Head|Face)|a(?:Ears|Self|Clap))/;
// Each of the ten contexts has a distinct weight transfer. Within a context
// the ten clips use different wind-ups, followed by a counterbalanced exit.
const transfer=[[0,2,-3],[2,-2,2],[-3,0,1],[3,-3,0],[5,1,1],[-2,4,2],[-1,-3,-3],[1,3,-2],[1,-1,0],[4,0,-1]];
const lead=[[-2,2,1],[1,-3,2],[3,1,-2],[-1,-2,-1],[0,3,-2],[2,0,2],[-2,-1,3],[2,3,0],[1,-1,-3],[-3,0,0]];
const radians=Math.PI/180;

export function gestureTrack(card,t,out=new Float32Array(GESTURE_CHANNELS),touch=linked.test(card.clip)){
  out.fill(0);
  if(t<=0 || t>=1)return out;
  const path=phrasing[card.style??card.actor],slot=card.slot;
  const wind=lead[slot%10],body=transfer[Math.floor(slot/10)];
  const force=clamp(card.fire),calm=clamp(card.poise);
  const amp=radians*(.74+.22*force);
  // Each joint follows the preceding one. Delays taper at both ends so
  // every sample rate reaches exactly the same rest pose.
  const span=4*t*(1-t),time=t+(.055*force-.032*calm)*span;
  const prep=smooth(0,.22,time)*(1-smooth(.22,.51,time));
  const main=smooth(.16,.49,time)*(1-smooth(.54,.97,time));
  const settle=smooth(.54,.76,time)*(1-smooth(.76,1,time));
  for(let j=0;j<(touch?3:15);j++){
    const hand=j>=9,channel=(j-3)%6;
    const lag=j<3?0:(.012+.011*channel+(hand ? .017 : 0))*span;
    const u=time-lag;
    const i=u<path[1][0]?0:u<path[2][0]?1:u<path[3][0]?2:3;
    const a=i===0?start:path[i],b=i===3?end:path[i+1];
    const k=smooth(a[0],b[0],u);
    if(j<3){
      const value=a[j+1]+k*(b[j+1]-a[j+1]);
      out[j]=amp*(value+body[j]*main+wind[j]*(prep-.67*settle));
    }else{
      const arm=hand?5:4,x=a[arm][channel];
      out[j]=amp*(x+k*(b[arm][channel]-x));
    }
  }
  return out;
}

const track=new Float32Array(GESTURE_CHANNELS),temp=new Float32Array(4);
function bend(L,b,x,y,z){
  qexp(temp,0,x,y,z);
  qmul(L,b*4,L,b*4,temp,0);
}
// Called after the recorded overlay but before FK, clearance and the usual
// wrist limits. An interrupted reaction cannot displace a ball or a foot.
export function applyReactionGesture(anim,dt,speed){
  const o=anim.ov,r=anim.reaction;
  if(anim.pin || anim.bq || anim.fall || anim.air || anim.over || r?.pairReady ||
     anim.act && (!anim.act.amb || anim.act.c?.b!=null))return;
  const card=o.response,L=anim.b.L;
  const span=Math.max(1,(o.to??o.c.e-1)-o.c.s);
  let phase=(o.f-o.c.s)/span;
  if(o.lp){
    // An overlay can skip the idle loop or stay on it. Follow elapsed
    // time instead of jumping the rib cage at the loop boundary.
    const step=dt*30*(o.rate||1);
    o.phraseLength??=Math.max(1,span-(o.lp[1]-o.lp[0])+(o.hold||0)*30*(o.rate||1));
    o.phraseAge=(o.phraseAge||0)+step;
    phase=o.phraseAge/o.phraseLength;
  }
  const touch=linked.test(card.clip);
  gestureTrack(card,phase,track,touch);
  const w=smooth(0,1,o.w)*(1-.72*smooth(.9,4.2,speed))*(r?.seated ? .60 : 1);
  const side=o.mir?-w:w;
  const pitch=w*track[0],yaw=side*track[1],roll=side*track[2];
  bend(L,1,pitch*.25,yaw*.21,roll*.23);
  bend(L,2,pitch*.39,yaw*.35,roll*.37);
  bend(L,3,pitch*.36,yaw*.44,roll*.40);
  if(touch)return;
  bend(L,4,-pitch*.29,-yaw*.42,-roll*.35);
  for(let h=0;h<2;h++){
    const b=h?10:6,s=h?-1:1;
    if(o.skip?.includes(b))continue;
    const j=3+6*(o.mir?1-h:h);
    const flex=1-smooth(.64,.84,Math.abs(L[(b+2)*4+1]));
    bend(L,b,0,-s*w*track[j+1],s*w*track[j]);
    bend(L,b+1,0,0,s*w*track[j+2]);
    bend(L,b+2,s*w*track[j+4],-s*w*track[j+3]*flex,0);
    bend(L,b+3,s*w*track[j+5],0,0);
  }
}
