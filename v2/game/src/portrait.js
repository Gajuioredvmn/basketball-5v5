// 定格肖像。眼、眉、鼻用每位球員自己的臉部座標，嘴用張開下顎後的座標。
// 在模型表面落筆，透視、轉頭、表情變化都跟著原來的臉。
export const PORTRAIT = `
varying vec3 vJaw;
float edgeInk(float x, float aa) { return 1. - smoothstep(-aa, aa, x); }
float brush(float x, float w, float aa) { return edgeInk(abs(x)-w, aa); }
float fadeEnds(float t) { return smoothstep(0., .14, t)*(1.-smoothstep(.72, 1., t)); }
vec4 portrait(vec3 raw) {
  float s = uF[0].y;
  vec2 P = vBP.xy;
  float aa = clamp(length(fwidth(P))*.40/s, .00013, .00062);
  float light = pow(clamp(dot(raw, vec3(.33,.53,.14))*1.32, 0., 1.), .44);
  float shade = 1. - light;
  // 淡墨留出眉骨、顴骨的亮面，重墨留給眼神與口腔。
  float k = .007 + .095*smoothstep(.18,.49,shade) + .16*smoothstep(.43,.50,shade)
            + .20*smoothstep(.60,.64,shade) + .24*smoothstep(.71,.75,shade)
            + .28*smoothstep(.81,.86,shade);
  float side = P.x > uF[4].x ? 1. : -1.;
  vec4 e = side > 0. ? uF[1] : uF[2], b = side > 0. ? uF[6] : uF[7];
  vec2 pt = (P-e.xy)/s;
  float x = (P.x-e.x)/e.z, y = pt.y - e.w*pt.x;
  // 眉毛由眉頭向眉尾收尖，眉間留一筆皺褶。
  float t = (P.x-b.x)/(b.z-b.x), r = clamp(t,0.,1.);
  float brow = (P.y - mix(b.y,b.w,r))/s - .0034*sin(3.14159*r) - .0065*(r-.62);
  float arch = smoothstep(-.09,.08,t)*(1.-smoothstep(.67,1.04,t));
  float bw = (.00335+.0009*(1.-r) + .00015*sin(69.*t+side))*arch;
  k = mix(k, .97, brush(brow,bw,aa)*smoothstep(.01,.3,arch));
  for (int i=0;i<6;i++) {
    float j=float(i), t0=.075*j, tt=(t-t0)*2.35;
    float bristle=brow-bw-.0016*sin(tt*3.14)+.0011*(j-2.);
    k=max(k,.85*brush(bristle,.00038,aa)*fadeEnds(tt));
  }
  // 眉心的豎紋、眼窩與顴骨。每道筆跡的兩端各自收鋒。
  float fold=(pt.y-.006)/.024;
  k=max(k,.80*brush(pt.x*side+.022+.004*sin(3.45*fold),.0008,aa)*fadeEnds(fold));
  k=max(k,.72*brush(pt.x*side+.020+.005*sin(3.45*fold),.00045,aa)*fadeEnds(fold-.22));
  k=max(k,.40*fadeEnds(.5+x*.38)*brush(y-.0075-.0017*x*side,.002,.0027));
  float bone = pt.x*side/.038+.42;
  k=max(k,.57*brush(pt.y+.023-.015*bone-.007*bone*bone,.00048,aa)*fadeEnds(bone));
  k = max(k, .59*brush(t+.085+5.*brow,.011,aa/.05)*fadeEnds((brow+.012)/.032));
  if (abs(x)<1.5 && abs(y)<.022) {
    vec2 lid = (side > 0. ? uF[3].xy : uF[3].zw)/s;
    float shape = pow(max(0.,1.-x*x),.72);
    float top = (lid.x+.0009)*shape + .0011*x*side;
    float bot = -lid.y*shape + .0011*x*side;
    float eye = edgeInk(max(max(y-top,bot-y), (abs(x)-1.)*.016),aa);
    vec2 iris = pt - uF[10].xy/s - uE[3].xy*vec2(.0037,.0016);
    float rad = clamp(uF[10].z/s,.0048,.0064), d = length(iris);
    float shine = .96*edgeInk(length(iris-vec2(.00165,.0015))-.00117,aa);
    float pupil = .86 + .13*edgeInk(d-.003,aa) - .23*smoothstep(.003,.005,d)*step(iris.y,0.);
    float white = .028 + .17*smoothstep(.48,1.,abs(x)) + .20*smoothstep(-.002,0.,y-top);
    float value = mix(white,pupil,edgeInk(d-rad,aa));
    value = max(value,.99*brush(d-rad,.0005,aa));
    k = mix(k,value*(1.-shine),eye);
    float wing = 1.-smoothstep(.68,1.30,abs(x));
    k = max(k,.99*brush(y-top,.00093+.00095*shape,aa)*wing);
    k = max(k,.76*brush(y-bot,.00054,aa)*wing);
    k = max(k,.60*brush(y-top-.0029,.00051,aa)*fadeEnds(.5+.46*x));
    k = max(k,.44*brush(y-bot+.0045-.002*side*x,.00050,aa)*fadeEnds(.45+.42*x*side));
    k = max(k,.49*brush(y-.0025-(x*side-1.)*.005,.00055,aa)*fadeEnds((x*side-.93)*1.9));
  }
  // 鼻翼、鼻孔與鼻樑的留白。
  float mid = .5*(uF[1].x+uF[2].x), nx = abs(P.x-mid)/s, ny = (P.y-uF[8].y)/s;
  float nw = uF[8].x/s, bridge = (uF[8].w-uF[8].y)/s;
  k *= 1. - .60*brush(nx-.002,.0016,.0012)*fadeEnds(ny/bridge);
  k = max(k,.50*brush(nx-.009+.003*sin(ny*84.),.00065,aa)*fadeEnds((ny-.004)/bridge));
  vec2 nostril = vec2((nx-nw*.52)/.0055,(ny+.005-.19*(nx-nw*.52))/.00175);
  k = max(k,.95*edgeInk(length(nostril)-1.,aa/.002));
  k = max(k,.74*brush(nx-nw+.003+52.*ny*ny,.00075,aa)*fadeEnds((ny+.009)/.020));
  float cheek = (-ny+.003)/.036;
  k = max(k,.58*brush(nx-nw+.001-.017*sin(1.5*cheek),.00065,aa)*fadeEnds(cheek));
  // 用變形後的座標畫弧形齒列、唇峰、舌面，不讓三角網格把牙齒拉斷。
  float jaw = uE[2].x, width = uF[4].z*1.08;
  float u = (vJaw.x-uF[4].x)/width, a = abs(u);
  float v = (vJaw.y-uF[4].y-uF[5].w*(vJaw.x-uF[4].x))/s;
  float high = .004 + uF[0].z/s*.45, low = -.024*jaw-.003;
  float center = mix(low,high,.5) + -.0018*u*u;
  float radius = (high-low)*.5*pow(max(0.,1.-pow(a,2.18)),.66);
  float chin = center-radius, lip = center+radius;
  float dist = max((a-1.)*width,abs(v-center)-radius);
  float ma = clamp(length(fwidth(vJaw.xy))*.42/s, .00018,.0008);
  if (a<1.27 && v>low-.019 && v<high+.012) {
    float enamel = (1.-smoothstep(.53,.88,a));
    float gap = abs(fract((u+.033*u*u*u)*3.45+.50)-.5);
    float cut = .0014*edgeInk(gap-.05,.045);
    float up = lip-v, dn = v-chin;
    float teeth = edgeInk(up-.0067+cut+.002*a,ma)*enamel;
    float lower = edgeInk(dn-.0033+cut*.5,ma)*enamel;
    float tongue = .40*edgeInk(dn-.010+.013*u*u,.0018);
    float mouth = .984-tongue+.07*brush(u,.034,.018)*tongue;
    float line = .25*edgeInk(gap-.018,.045)*smoothstep(.002,.006,up);
    mouth = mix(mouth,.035+.30*a*a+line+.32*edgeInk(up-.0011,ma),teeth);
    mouth = mix(mouth,.30+.34*a*a,lower);
    float mask = edgeInk(dist,ma);
    k = mix(k,.46+.20*smoothstep(.2,.9,a),.65*edgeInk(dist-.004,.002));
    k = mix(k,mouth,mask);
    k = max(k,.97*brush(dist,.00105+.00052*a,ma));
    k = max(k,.69*brush(v-lip-.0034+.0013*exp(-u*u*58.),.0007,ma)*fadeEnds(.5+u*.5));
    k = max(k,.58*brush(v-chin+.007,.00087,ma)*fadeEnds(.5+u*.75));
    k *= 1.-.68*brush(v-chin+.0033,.00097,ma)*fadeEnds(.5+u*.8);
  }
  for (int i=0;i<3;i++) {
    float j=float(i), h=(.003-ny-.002*j)/.035;
    k=max(k,(.68-.13*j)*brush(nx-nw-.002*j-.018*sin(h*1.43),.00049,aa)*fadeEnds(h));
    float mark=(pt.x*side-.009-.004*j)/.015;
    k=max(k,.52*brush(pt.y+.010+.002*j-.004*mark,.00046,aa)*fadeEnds(mark));
  }
  float weight = smoothstep(.025,.055,vBP.z/s)*smoothstep(uF[5].z,uF[5].z+.018*s,P.y)
      *(1.-smoothstep(.038,.065,pt.y))*(1.-smoothstep(.060,.081,nx));
  return vec4(dot(raw,vec3(.32,.52,.16)),clamp(k,0.,1.),weight,.93);
}
`;
