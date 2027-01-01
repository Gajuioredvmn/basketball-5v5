import {PALETTE} from './const.js';

// Two strips that look alike from the broadcast seats (same hue, or both dark): the visitors change
// into their light set, as in the league. Lettering and piping keep the club
// colour, and the scoreboard, bench and floor are not touched.
const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
export function kitGap(a,b){
  const [r,g,u]=rgb(PALETTE[a].color),[R,G,U]=rgb(PALETTE[b].color),m=(r+R)/512;
  return Math.sqrt((2+m)*(r-R)**2+4*(g-G)**2+(3-m)*(u-U)**2);
}
export function kitOf(colors,team){
  const c=PALETTE[colors[team]];
  if(team===0 || kitGap(colors[0],colors[1])>=215)return c;
  return {...c,color:'#e6e8ec',num:c.color,trim:c.color,light:true};
}
