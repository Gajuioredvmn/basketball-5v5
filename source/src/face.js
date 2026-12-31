// 臉部表情：依每個人臉上的特徵點（眼睛、眉毛、嘴角、下巴…，faces.json）在著色器裡推動皮膚，再畫上眼皮、口腔、牙齒與皺紋
import * as THREE from 'three';
import FACES from './faces.json';
import {FacePerformance} from './face-performance.js';
import {COURT_FACES} from './court-face.js';
import {createFaceTrack} from './reaction-face.js';
import { clamp, smooth, lerp, damp, qrot, B } from './skel.js';
// uF 固定（每張臉）：0 起算高度,尺寸,本來就露齒的高度,鼻尖z｜1 2 左右眼 中心xy,半寬,傾斜｜3 上下眼瞼高｜4 嘴 中心xy,半寬,嘴角高低｜5 上唇,下唇厚,下巴y,傾斜｜6 7 左右眉 內xy,外xy｜8 鼻翼,鼻尖y,鼻樑y｜9 臉頰xy,下顎角xy｜10 瞳孔
// uE 變動（每個人）：0 左右眼閉合,瞇眼,瞪大｜1 眉頭,眉尾,皺眉,不對稱｜2 下巴張開,−,嘴角上揚,嘴角往外（負＝嘟嘴）｜3 眼神xy,臉頰抬,鼓嘴｜4 上唇抬,下唇拉,歪嘴,皺鼻｜5 合嘴（露齒的臉）,−,−,開關
export const FACE_VERT = `
uniform vec4 uF[11]; uniform vec4 uE[6];
float fg(vec2 d, float r) { return exp(-dot(d, d) / (r * r)); }
vec3 faceMove(vec3 p) {
  if (uE[5].w < .5 || p.y < uF[0].x || p.z < -.02) return p;
  float s = uF[0].y, ff = smoothstep(-.01, .045, p.z), dx = p.x - uF[4].x, u = dx / uF[4].z, ym = uF[4].y + uF[4].w * u * u + uF[5].w * dx, S = clamp((ym - p.y) / (.0076 * s) + .5, 0., 1.), pr = sqrt(max(0., 1. - u * u)), ey = (p.y - ym) / s; vec3 o = vec3(0.);
  float neck = smoothstep(uF[5].z - .055 * s, uF[5].z - .010 * s, p.y), gp = uF[0].z, th = uE[2].x * .27, lw = S * mix(pr, 1., smoothstep(0., .030, -ey)) * neck;
  o.y -= th * max(0., p.z + .005) * lw; o.z -= th * max(0., uF[8].z - p.y) * lw * .55;                      // 下巴繞著耳朵前面張開
  if (gp > .0005) { float bd = gp * max(0., 1. - u * u), yU = uF[4].y + gp + (uF[4].w - gp) * u * u; o.y += uE[5].x * bd * clamp((yU - p.y) / (bd + 1e-5), 0., 1.) * mix(1., .30, smoothstep(0., .045, -ey)) * neck; }   // 本來露齒笑的臉：把嘴合起來
  o.y += (uE[4].x * .0062 * (1. - S) * exp(-ey * ey / .000132) - uE[4].y * .0070 * S * exp(-ey * ey / .000156)) * pr * s;   // 上唇抬、下唇拉
  o.x += uE[2].y * s * (.0100 * exp(-(u * u * .40 + ey * ey / .00060)) * ff + .0060 * lw * ff); o.y += abs(uE[2].y) * .0012 * s * exp(-(u * u * .5 + ey * ey / .0003)) * ff;   // 嘴歪一邊、下巴左右動
  { float tgx = dx / (uF[4].z * .56), tgy = (p.y - ym + .0090 * s) / (.0125 * s), tb = exp(-(tgx * tgx * tgx * tgx + tgy * tgy * 1.4)) * uE[5].y * ff; o.z += tb * .0120 * s; o.y -= tb * .0020 * s; }   // 吐舌頭
  { vec2 cd = vec2(dx / (.021 * s), (p.y - (uF[5].z + .020 * s)) / (.013 * s)); float cb = exp(-dot(cd, cd)) * uE[5].z * ff; o.y += cb * .0052 * s; o.z += cb * .0022 * s; o.y += uE[5].z * .0026 * s * S * exp(-(u * u + ey * ey / .00012)) * ff; }   // 下巴往上推（嘟嘴、不服氣）
  float out_ = max(0., uE[2].w), pk = max(0., -uE[2].w), gm = exp(-(u * u * .55 + ey * ey / .000225)); o.x -= dx * .50 * pk * gm; o.z += pk * .0100 * s * gm; o.y += (p.y - ym) * .22 * pk * gm;   // 嘟嘴
  for (int i = 0; i < 2; i++) { float g = i == 0 ? 1. : -1.; vec2 c = vec2(uF[4].x + g * uF[4].z, uF[4].y + uF[4].w + g * uF[5].w * uF[4].z); float w = fg(p.xy - c, .0175 * s) * ff, up = uE[2].z + g * uE[4].z; o.x += g * out_ * .0085 * s * w; o.y += up * .0105 * s * w; o.z -= (abs(up) + out_) * .0020 * s * w;
    float ck = uE[3].z + max(0., g * uE[4].z) * .5, wc = fg(p.xy - vec2(g * uF[9].x, uF[9].y), .024 * s) * ff; o += vec3(g * .0015, .0062, .0036) * ck * s * wc;
    float wp = fg(p.xy - vec2(uF[4].x + g * .040 * s, uF[4].y + .004 * s), .021 * s) * ff; o += vec3(g * .0125, 0., .0080) * uE[3].w * s * wp;
    vec4 b = i == 0 ? uF[6] : uF[7]; float t = (p.x - b.x) / (b.z - b.x), tc = clamp(t, 0., 1.), yb = mix(b.y, b.w, tc) + .003 * s * sin(3.14159 * tc), dy = (p.y - yb) / s, wy = exp(-dy * dy / (dy > 0. ? .00058 : .000132)), wx = smoothstep(-.40, .06, t) * (1. - smoothstep(1.02, 1.5, t)) * ff;
    o.y += (mix(uE[1].x, uE[1].y, tc) + g * uE[1].w * (.4 + .6 * tc)) * .0088 * s * wy * wx; float wi = wy * exp(-tc * tc * 5.) * smoothstep(-.55, -.05, t) * ff; o.x -= g * uE[1].z * .0046 * s * wi; o.y -= uE[1].z * .0022 * s * wi; o.z += uE[1].z * .0012 * s * wi;
    vec4 e = i == 0 ? uF[1] : uF[2]; vec2 hh = i == 0 ? uF[3].xy : uF[3].zw; float qx = (p.x - e.x) / e.z, qy = (p.y - e.y - e.w * (p.x - e.x)), wl = exp(-pow(abs(qx) * .8, 4.)), a = (qy - hh.x) / (.0045 * s), d = (qy + hh.y + .001) / (.0050 * s); o.y += (uE[0].w * .0027 * exp(-a * a) + (uE[0].z * .0024 - uE[0].w * .0013) * exp(-d * d)) * wl * s;
    // Widen each ala around its own attachment. Keep the bridge fixed.
    vec2 wing = vec2(uF[4].x + g*uF[8].x,uF[8].y);
    float flare = uE[4].w*fg(p.xy-wing,.009*s)*ff;
    o.x += g*.00165*s*flare;
    o.z += .00078*s*flare;
    float jawSet=uE[5].z*(1.-uE[2].x)*fg(p.xy-vec2(uF[4].x+g*.056*s,uF[4].y-.008*s),.019*s)*ff;
    o.x += .0019*s*g*jawSet;
    o.y += uE[4].w * .0042 * s * fg(p.xy - vec2(uF[4].x + g * uF[8].x, uF[8].y), .010 * s); }
  return p + o;
}`;
export const FACE_FRAG = `
uniform vec4 uF[11]; uniform vec4 uE[6]; uniform vec3 uLid;
float faceFalloff(vec2 q) { return exp(-dot(q,q)); }`;
// 取樣前：眼神（把眼睛裡的貼圖往看的方向推）
export const FACE_UV = `
  vec2 fUv = vMapUv; float fLid = 0., fLash = 0., fEye = 0.; bool fOn = uE[5].w > .5 && vBP.y > uF[0].x && vBP.z > .02; float fs = uF[0].y;
  { vec2 jx = dFdx(vBP.xy), jy = dFdy(vBP.xy), ux = dFdx(vMapUv), uy = dFdy(vMapUv); float dt = jx.x * jy.y - jx.y * jy.x;
    if (fOn) for (int i = 0; i < 2; i++) { vec4 e = i == 0 ? uF[1] : uF[2]; vec2 hh = i == 0 ? uF[3].xy : uF[3].zw; float u = (vBP.x - e.x) / e.z, y = vBP.y - e.y - e.w * (vBP.x - e.x); if (abs(u) > 1.12 || abs(y) > .014 * fs) continue;
      float c = pow(max(0., 1. - u * u), .55), yu = hh.x * c, yl = -hh.y * c, bl = i == 0 ? uE[0].x : uE[0].y, hp = clamp(uE[3].z * bl, 0., 1.), L = mix(yu + .0007 * fs, mix(yl * .85, yu * .22, hp), bl), Lb = yl + uE[0].z * .42 * (yu - yl);
      float ins = 1. - smoothstep(.98, 1.06, abs(u)); fEye = max(fEye, ins * step(yl, y) * step(y, yu));
      fLid = max(fLid, ins * smoothstep(.02, .10, bl) * smoothstep(L - .0003 * fs, L + .0003 * fs, y) * (1. - smoothstep(yu + .0010 * fs, yu + .0028 * fs, y))); fLid = max(fLid, ins * smoothstep(.05, .2, uE[0].z) * (1. - smoothstep(Lb - .0004 * fs, Lb + .0004 * fs, y)) * smoothstep(yl - .0022 * fs, yl - .0008 * fs, y)); fLid = max(fLid, ins * smoothstep(.3, .8, bl) * (1. - smoothstep(L - .0002 * fs, L + .0002 * fs, y)) * smoothstep(yl - .0022 * fs, yl - .0008 * fs, y));
      float q = (y - L) / (.00085 * fs * (.5 + .5 * c)); fLash = max(fLash, ins * smoothstep(.02, .12, bl) * exp(-q * q));
      vec2 gz = vec2(uE[3].x * .0040, uE[3].y * .0022) * fs; float w = pow(max(0., 1. - u * u), 1.4) * (1. - smoothstep(.55, 1.25, abs(y) / max(hh.x, hh.y))); vec2 d = -gz * w; if (abs(dt) > 1e-12) { vec2 k = vec2(d.x * jy.y - d.y * jy.x, d.y * jx.x - d.x * jx.y) / dt; fUv += ux * k.x + uy * k.y; } } }
  #ifdef ATELIER
    // Expression LOD may sleep while an athlete is still visible. Use
    // the actual projected UV footprint, independent of the eye motion.
    bool portraitSkin=vCl<.12 && vBP.y>uF[0].x && vBP.z>.02 && uInk<.5;
    vec2 atlasX=dFdx(vMapUv),atlasY=dFdy(vMapUv);
    float faceMip=portraitSkin ? .70 : 1.;
    vec4 sampledDiffuseColor=textureGrad(map,fUv,atlasX*faceMip,atlasY*faceMip);
  #else
    vec4 sampledDiffuseColor=texture2D(map,fUv);
  #endif
  diffuseColor*=sampledDiffuseColor;`;
// 上色後：眼皮、睫毛、口腔、牙齒、舌頭、皺紋
export const FACE_PAINT = `
  #if defined(ATELIER) || defined(PRESENTER)
  // Use the undeformed landmarks for both the studio and the court. Fade out
  // the smallest forms before an arena camera can resolve individual texels.
  float skinDepth=0.,poreDepth=0.;
  vec2 du=dFdx(fUv), dv=dFdy(fUv);
  #ifdef ATELIER
    // Projected pixel pitch stays continuous across the bridge and cheek.
    // A rest-position derivative alone jumps at every change of slope.
    float pitch=abs(dFdx(vViewPosition.x*gl_FragCoord.w))/max(gl_FragCoord.w,.00001);
    float mm=clamp(max(footprint.x,footprint.y),pitch,1.35*pitch)/fs;
    float faceMask=portraitSkin ? 1.-vJoin : 0.;
    // Recover detail from each player's own atlas. Compare luminance at
    // two scales, not individual colour channels. Fade at the neck seam,
    // hairline and at distances where a face is only a few pixels tall.
    if(faceMask>.001 && mm<.022){
      float focus=smoothstep(.021,.065,vBP.z/fs)*faceMask*(1.-scalp)*
        (1.-smoothstep(.011,.022,mm))*(1.-fLid);
      vec3 luma=vec3(.24,.66,.10);
      float light=dot(sampledDiffuseColor.rgb,luma);
      // The cheek and the side of the nose may be separate UV islands.
      // Limit the unsharp filter here so a coarse mip cannot pull colour
      // from a neighbouring island into the fold. Keep lashes and lips sharp.
      float below=(min(uF[1].y,uF[2].y)-vBP.y)/fs;
      float cheekBand=smoothstep(.003,.012,below)*(1.-smoothstep(.037,.063,below))
                     *smoothstep(.003,.013,abs(vBP.x-uF[4].x)/fs);
      // At court distance the entire band fits in a few pixels.
      // Hand off to the broader filter to keep the nose readable.
      float gameScale=smoothstep(.0016,.0065,mm);
      cheekBand*=1.-.78*gameScale;
      float width=3.6-2.16*cheekBand;
      float soft=dot(textureGrad(map,fUv,atlasX*width,atlasY*width).rgb,luma);
      float detail=clamp((light-soft)/max(.042,soft),-.48,.37);
      faceNormal=(.42-.28*cheekBand)*focus*(1.-max(fEye,fLid))*(1.-smoothstep(.003,.012,mm));
      // A small two-scale contrast lift survives the match camera.
      // Keep deep shadows and bright highlights from clipping. Preserve
      // the original mip footprint so camera motion stays filtered.
      float mids=smoothstep(.025,.125,light)*(1.-smoothstep(.52,.86,light));
      float gain=.94+.13*fEye+.095*gameScale+mids*(.13+.25*gameScale);
      diffuseColor.rgb*=1.+focus*detail*gain*(1.-.64*cheekBand);
    }
  #else
    vec2 span=fwidth(vBP.xy);
    float mm=max(span.x,span.y)/fs;
    float faceMask=1.-clo;
  #endif
  if (fOn && faceMask>.001 && mm<.0048 && uInk<.5) {
    vec2 p=vBP.xy;
    float closeUp=(1.-smoothstep(.0012,.0048,mm))*smoothstep(.024,.069,vBP.z/fs)*faceMask*(1.-scalp);
    vec3 albedo=diffuseColor.rgb;
    #ifndef ATELIER
    vec3 coarse=textureGrad(map,fUv,du*5.0,dv*5.0).rgb;
    vec3 relief=clamp(albedo-coarse,-.28*albedo,.23*albedo);
    albedo+=.81*relief;
    #endif
    float skin=smoothstep(.055,.20,albedo.r)*(1.-fEye);
    vec2 cheek=(vec2(abs(p.x-uF[4].x),p.y)-uF[9].xy)/(fs*vec2(.024,.019));
    vec2 nose=(p-vec2(uF[4].x,uF[8].z))/(fs*vec2(.013,.023));
    float flush=exp(-dot(cheek,cheek)), tip=exp(-dot(nose,nose));
    // Stable fine pigment in skin space. No screen-space grain on moving faces.
    vec2 poreUV=(p+vec2(.32,-.23)*vBP.z)*(739./fs);
    vec2 cell=floor(poreUV);
    vec3 h=fract(cell.xyx*vec3(.1031,.11369,.13787));
    h+=dot(h,h.yzx+19.19);
    float micro=(fract((h.x+h.y)*h.z)-.5)*(1.-smoothstep(.00044,.0012,mm));
    // Small depressions have softer edges than the remaining pigment.
    // Anchor to the original surface to keep them stable through a smile.
    vec2 delta=fract(poreUV)-.5-.39*(fract(h.xy)-.5);
    float pore=(1.-smoothstep(.008,.110,dot(delta,delta)))*
      (.4+.6*fract(h.z))*(1.-smoothstep(.00052,.00127,mm));
    skinDepth=skin*closeUp*(1.-fLid)*smoothstep(uF[5].z-.003*fs,uF[5].z+.023*fs,p.y);
    poreDepth=.000047*skinDepth*pore*(.54+.35*flush+.24*tip);
    albedo*=1.+skin*(vec3(.074,-.08,-.066)*(flush+.63*tip)+.073*micro-.094*pore);
    #ifdef ATELIER
    // Broader pigment mottling remains visible just beyond pore scale.
    // It is fixed to the head through changes of pose and expression.
    vec2 grain=(p+vec2(-.23,.41)*vBP.z)/fs;
    vec2 patchUV=grain*148.;
    vec2 uv=fract(patchUV);
    uv=uv*uv*(3.-2.*uv);
    vec2 grid=mod(floor(patchUV),127.);
    vec4 noise=fract(dot(grid,vec2(.107,.371))+vec4(0.,.107,.371,.478));
    noise=fract(noise*(noise+19.19)*73.13);
    float tone=mix(mix(noise.x,noise.y,uv.x),mix(noise.z,noise.w,uv.x),uv.y)-.5;
    albedo*=1.+skin*(vec3(.122,.177,.19)*tone+vec3(.052,.094,.115)*micro);
    #endif
    float gloss=mix(mk.g,.69-.138*tip-.053*flush+.124*micro,.64*skin);
    #ifdef ATELIER
      gloss+=skin*(.062+.047*tone-.029*tip);
    #endif
    // Track the iris through the same gaze displacement as the source UVs.
    bool leftEye=p.x>.5*(uF[1].x+uF[2].x);
    vec4 eye=leftEye?uF[1]:uF[2];
    vec2 local=(p-eye.xy)/fs;
    // Soft occlusion behind the brow, at the alae and below the lip.
    // Heights stay in the bind pose, including when speaking or blinking.
    float xx=abs(p.x-uF[4].x)/fs;
    float wing=uF[8].x/fs, above=(p.y-uF[8].z)/fs;
    float socket=faceFalloff((local-vec2(0.,.005))/vec2(.021,.012));
    float ridge=faceFalloff((local-vec2(.0,.018))/vec2(.025,.006));
    float orbit=faceFalloff((local-vec2(.0,-.014))/vec2(.020,.008));
    float bridge=faceFalloff(vec2(xx/.007,(above-.021)/.027));
    float side=faceFalloff(vec2((xx-.61*wing)/.0065,(above-.022)/.022));
    float ala=faceFalloff(vec2((xx-.84*wing)/.0058,(above-.003)/.007));
    float base=faceFalloff(vec2(xx/wing,(above+.003)/.0048));
    float lipU=xx*fs/uF[4].z;
    float lipV=(p.y-uF[4].y-uF[4].w*lipU*lipU-uF[5].w*(p.x-uF[4].x))/fs;
    float lower=faceFalloff(vec2(lipU/.64,(lipV+.64*uF[5].y/fs)/.0026));
    float hollow=faceFalloff(vec2(lipU/.67,(lipV+uF[5].y/fs+.004)/.0048));
    float cupid=faceFalloff(vec2(lipU/.77,(lipV-.51*uF[5].x/fs)/.004));
    float shape=.094*ridge-.245*socket+.092*orbit+.18*bridge-.161*side
               -.198*ala-.232*base+.106*flush+.106*lower-.175*hollow-.129*cupid;
    #ifdef ATELIER
    // The overhead lights already catch the cheek, even on the shadow
    // side. Let the lower orbit roll into it without a second bright band.
    shape-=.103*orbit+.077*flush+.053*bridge;
    gloss+=skin*(.116*orbit+.068*flush+.051*bridge);
    #endif
    albedo*=1.+skin*(shape+vec3(.041,-.048,-.026)*(cupid+lower));
    gloss+=skin*(.10*pore-.123*bridge-.089*orbit-.148*lower);
    vec2 rimLip=vec2(lipU/.49,(lipV+.55*uF[5].y/fs+.0006*cos(lipU*8.))/.00115);
    albedo+=skin*vec3(.037,.021,.017)*faceFalloff(rimLip)*(1.-smoothstep(.0007,.0025,mm));
    float x=local.x*fs/eye.z;
    if (abs(x)<1.15 && abs(local.y)<.012) {
      vec2 lid=(leftEye?uF[3].xy:uF[3].zw)/fs;
      float arch=pow(max(0.,1.-x*x),.55);
      float y=local.y-eye.w*local.x;
      float w=pow(max(0.,1.-x*x),1.4)*(1.-smoothstep(.55,1.25,abs(y)/max(lid.x,lid.y)));
      vec2 iris=local-uF[10].xy/fs-uE[3].xy*vec2(.004,.0022)*w;
      float radius=clamp(uF[10].z/fs,.0048,.0065);
      float d=length(iris), aa=max(mm*.65,.00028);
      float opened=1.-smoothstep(.16,.86,leftEye?uE[0].x:uE[0].y);
      float top=lid.x*arch-y, bottom=y+lid.y*arch;
      float wet=smoothstep(-aa,aa,min(top,bottom))*opened*(1.-fLid)*arch;
      float dark=1.-smoothstep(radius-aa,radius+aa,d);
      float pupil=1.-smoothstep(.0023-aa,.0023+aa,d);
      float rim=1.-smoothstep(.0,aa+.00067,abs(d-radius+.00032));
      vec3 hue=vec3(.064,.030,.014)*(.77-.36*clamp(iris.y/radius,-1.,1.));
      vec3 cornea=mix(albedo*vec3(.96,1.07,1.12),mix(hue,vec3(.006,.004,.003),pupil),dark*.74);
      cornea*=(1.-.48*rim)*(1.-.33*exp(-max(top,0.)*580.));
      vec2 shine=(iris-vec2(.00155,.00124))/vec2(1.,.78);
      #ifdef ATELIER
      // Shade the corners under the lids and let the floor light reach
      // the lower iris. Widen the catchlight with its pixel footprint,
      // conserving its energy as it shrinks below a pixel.
      float bounce=smoothstep(.05,.84,-iris.y/radius)*(1.-pupil)*dark;
      float area=.00000123+aa*aa;
      float lamp=exp(-dot(shine,shine)/area)*(.00000123/area);
      cornea*=1.-.30*x*x;
      cornea+=vec3(.079,.044,.023)*bounce*(1.-rim);
      cornea+=vec3(.64,.75,.87)*dark*lamp;
      #else
      cornea+=vec3(.71,.77,.80)*exp(-dot(shine,shine)/(.00000080+aa*aa))*(1.-smoothstep(.0006,.002,mm));
      #endif
      albedo=mix(albedo,cornea,wet);
      albedo*=1.-.26*arch*exp(-top*top/.0000012)*opened;
      gloss=mix(gloss,.39,wet);
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,albedo,closeUp);
    mk.g=mix(mk.g,gloss,closeUp);
  }
  #ifdef ATELIER
  // At match scale the fine skin pass has faded out. Keep the broader
  // facial planes with a soft handoff, without sampling the close-up pores.
  if (faceMask>.001 && mm<.019) {
    float plane=smoothstep(.024,.069,vBP.z/fs)*faceMask*(1.-scalp)*(1.-smoothstep(.009,.019,mm));
    float skinPlane=plane*(1.-max(fEye,fLid));
    float middle=(fOn?smoothstep(.0012,.0048,mm):1.)*skinPlane;
    vec2 p=vBP.xy;
    vec4 eye=p.x>.5*(uF[1].x+uF[2].x)?uF[1]:uF[2];
    vec2 local=(p-eye.xy)/fs;
    local.y-=eye.w*local.x;
    float x=abs(p.x-uF[4].x)/fs, y=(p.y-uF[8].z)/fs;
    float socket=faceFalloff((local-vec2(0.,.004))/vec2(.026,.014));
    // The zygomatic arch slopes up towards the ear. Below it the
    // surface recedes, then turns out again over the masseter. Follow
    // each player's cheek and jaw landmarks as the head turns.
    vec2 cheekPos=(vec2(abs(p.x-uF[4].x),p.y)-uF[9].xy)/fs;
    vec2 jawPos=(vec2(abs(p.x-uF[4].x),p.y)-uF[9].zw)/fs;
    float cheek=faceFalloff(vec2(cheekPos.x/.022,
      (cheekPos.y-.014-.42*cheekPos.x)/.018));
    vec2 inset=mix(cheekPos,jawPos,.44);
    float hollow=faceFalloff(vec2((inset.x+.003)/.019,(inset.y-.56*inset.x)/.021));
    float jaw=faceFalloff(vec2((jawPos.x+.004)/.014,(jawPos.y-.018)/.025));
    float bridge=faceFalloff(vec2(x/.009,(y-.021)/.026));
    float side=faceFalloff(vec2((x-.013)/.009,(y-.009)/.024));
    float grooveY=uF[4].y-uF[5].y-.005*fs;
    float groove=faceFalloff(vec2(x/.019,(p.y-grooveY)/(.008*fs)));
    float chin=faceFalloff(vec2(x/.023,(p.y-mix(grooveY,uF[5].z,.50))/(.015*fs)));
    // Keep the crease under the nostrils and the plane of the lower
    // lip distinct from the cheek even when pupils are subpixel.
    float base=faceFalloff(vec2(x/(uF[8].x/fs),(y+.003)/.008));
    float lip=faceFalloff(vec2(x/(uF[4].z/fs),((p.y-uF[4].y)/fs+.002)/.007));
    // The face atlas is glossier than the body at this scale. Soften
    // its broad reflection before the separate film and bead lighting.
    float skin=smoothstep(.030,.135,diffuseColor.r);
    // Keep the cheekbone, nose and eye socket responsive to the arena
    // lighting even when the eyelid animation sleeps. Form a continuous
    // height field, then apply the eye mask after taking derivatives.
    float infra=faceFalloff(vec2(local.x/.021,(local.y+.012-10.*local.x*local.x)/.0067));
    float ridge=faceFalloff(vec2(local.x/.027,(local.y-.018)/.009));
    relief+=plane*(.00167*cheek-.00127*hollow+.00089*jaw+.00182*bridge-
      .00115*socket-.00058*side-.00073*groove+.00124*chin+.00103*ridge);
    // Warmth at the cheeks and a cooler lower orbit stay visible while
    // the fine pore pass fades. Preserve each player's source hue.
    diffuseColor.rgb*=1.+middle*skin*(vec3(.104,-.021,-.052)*cheek+.091*ridge)-
      skinPlane*skin*(vec3(.143,.122,.090)*infra+vec3(.124,.154,.172)*hollow+
        vec3(.055,.027,.005)*jaw);
    mk.g=mix(mk.g,.752-.089*bridge+.035*hollow,.74*skin*middle);
    diffuseColor.rgb*=1.+middle*(.177*bridge-.31*socket-.159*side-.187*groove-
      .213*base-.139*lip+.051*chin);
  }
  #endif
  #endif
  if (fOn) { vec3 P = vBP; diffuseColor.rgb = mix(diffuseColor.rgb, uLid, fLid * .94); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .011, .010), clamp(fLash, 0., 1.) * .88);
    float dx = P.x - uF[4].x, u = dx / uF[4].z, ym = uF[4].y + uF[4].w * u * u + uF[5].w * dx, sh = 1.;
    if (abs(u) < 1.03 && abs(P.y - ym) < .02 * fs) { float pr = sqrt(max(0., 1. - u * u)), H = (uE[2].x * .27 * .098 + (uE[4].x * .0062 + uE[4].y * .0070) * fs) * pr, S = (ym - P.y) / (.0076 * fs) + .5, m = (S - .5) * (.0076 * fs + H) / max(H, 1e-5);
      if (H > .0005 && abs(m) < .5 && abs(u) < 1.) { float dT = (m + .5) * H, dB = (.5 - m) * H, tw = 1. - smoothstep(.60, .84, abs(u)); vec3 c = vec3(.050, .010, .010) * (1. - .5 * smoothstep(.0, .02, H));
        float tg = smoothstep(.010 * fs, .018 * fs, H) * (1. - smoothstep(.22, .40, dB / H + u * u * .35)); c = mix(c, vec3(.40, .105, .095), tg);
        // 牙齒長在頭骨和下巴上，不會跟著嘴唇跑：上排只露出「上唇抬起來的量＋一點點」，下排只露出「下唇拉下去的量」，中間張開的地方是暗的
        float hU = (max(uE[4].x, 0.) * .0062 + .0013 - .0009 * u * u) * fs * pr, hL = (max(uE[4].y, 0.) * .0070 + .0002) * fs * pr, ea = .00045 * fs, gap_ = smoothstep(.36, .50, abs(fract(dx / (.0083 * fs)) - .5)); vec3 tc = vec3(.60, .555, .49) * (1. - .62 * u * u) * (1. - .30 * gap_);
        c = mix(c, tc * mix(.70, .42, smoothstep(.006, .018, H / fs)) * (.55 + .45 * smoothstep(0., .0016 * fs, dB)), (1. - smoothstep(hL - ea, hL + ea, dB + .0004 * fs * gap_)) * tw * smoothstep(.10, .28, uE[4].y));
        if (uF[0].z < .0005) c = mix(c, tc * (.34 + .66 * smoothstep(0., .0034 * fs, dT)) * (1. - .35 * smoothstep(hU - .0011 * fs, hU, dT)), (1. - smoothstep(hU - ea, hU + ea, dT + .0004 * fs * gap_)) * tw * smoothstep(.0006 * fs, .0018 * fs, H));
        diffuseColor.rgb = mix(diffuseColor.rgb, c, smoothstep(.5, .45, abs(m)) * smoothstep(.0005, .0020, H) * smoothstep(1., .90, abs(u))); } }
    if (uF[0].z > .0005 && abs(u) < 1.02) { float yU = uF[4].y + uF[0].z + (uF[4].w - uF[0].z) * u * u, t2 = (yU - P.y) / max(1e-4, yU - ym), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), wt = smoothstep(.17, .27, mn) * smoothstep(.39, .45, mn / max(.01, diffuseColor.r)) * smoothstep(-.10, .06, t2) * (1. - smoothstep(.95, 1.1, t2)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.45, .415, .36) * (.34 + .66 * smoothstep(.02, .46, t2)) * (1. - .55 * u * u) * (1. - .22 * smoothstep(.38, .50, abs(fract(dx / (.0083 * fs)) - .5))), wt); }   // 原本就露齒的臉：貼圖上的牙齒太白，照上唇的影子壓暗
    if (uE[5].y > .04) { float ty = (P.y - ym) / ((.0060 + .0145 * uE[5].y) * fs), hw = uF[4].z * .56; float tx = dx / hw, e = pow(abs(tx), 2.8) + pow(max(0., -ty - .10) / .90, 2.4); float a = (1. - smoothstep(.86, 1., e)) * smoothstep(.22, .06, ty) * smoothstep(.04, .25, uE[5].y); vec3 tc2 = vec3(.66, .27, .26) * (1. - .16 * exp(-tx * tx * 34.) * smoothstep(-.95, -.2, ty)) * (1. - .30 * smoothstep(.5, 1., e)) * mix(1.12, .82, smoothstep(-.5, .1, ty)); diffuseColor.rgb = mix(diffuseColor.rgb, tc2, a); }   // 舌頭
    if (uE[5].z > .05) { vec2 q = vec2(dx / (.017 * fs), (P.y - (uF[5].z + .021 * fs)) / (.0085 * fs)); float w2 = exp(-dot(q, q)); sh -= uE[5].z * .07 * w2; sh -= uE[5].z * .22 * exp(-pow((P.y - ym + .0125 * fs) / (.0018 * fs), 2.) - u * u * 1.6); }   // 下巴的皺紋與唇下的溝
    float fu = max(uE[1].z, 0.), up = max(max(uE[1].x, uE[1].y), 0.), sm = max(max(uE[2].z, uE[2].w * .8), max(uE[4].x, uE[4].w) * .9) + uE[2].x * .3;
    for (int i = 0; i < 2; i++) { float g = i == 0 ? 1. : -1.; vec4 b = i == 0 ? uF[6] : uF[7], e = i == 0 ? uF[1] : uF[2]; vec2 hh = i == 0 ? uF[3].xy : uF[3].zw;
      { float d = (P.x - (uF[8].x * 0. + (b.x * .42 + uF[4].x * .58)) - g * (P.y - b.y) * .12) / (.0013 * fs), y = (P.y - b.y) / (.0085 * fs); sh -= fu * .40 * exp(-d * d - y * y); }                      // 眉間直紋
      { vec2 A = vec2(uF[4].x + g * uF[8].x * 1.06, uF[8].y + .002 * fs), C = vec2(uF[4].x + g * (uF[4].z + .0095 * fs), uF[4].y + uF[4].w - .003 * fs), BA = C - A; float t = clamp(dot(P.xy - A, BA) / dot(BA, BA), 0., 1.); vec2 q = P.xy - A - BA * t - vec2(g * .0042 * fs * sin(3.14159 * t), 0.); float d = length(q) / (.0019 * fs); sh -= clamp(sm, 0., 1.) * .30 * exp(-d * d) * smoothstep(0., .15, t) * (1. - smoothstep(.85, 1., t)); }   // 法令紋
      { float x = (P.x - e.x) / e.z, y = P.y - e.y - e.w * (P.x - e.x), d = (y + hh.y * (1.6 - .5 * x * x) + .0022 * fs) / (.0011 * fs); sh -= clamp(uE[0].z + uE[3].z * .6, 0., 1.) * .20 * exp(-d * d) * smoothstep(1.2, .7, abs(x)); } }   // 臥蠶
    if (up > .05) { float x = (P.x - uF[4].x) / (.040 * fs), y0 = uF[10].w + .0135 * fs; for (int k = 0; k < 3; k++) { float d = (P.y - y0 - float(k) * .0088 * fs + x * x * .0040 * fs) / (.0011 * fs); sh -= up * (uF[0].z > .0005 ? .07 : .20) * exp(-d * d) * smoothstep(1.15, .5, abs(x)); } }   // 抬頭紋
    diffuseColor.rgb *= clamp(sh, .45, 1.); }`;
export function faceUniforms(name) {
  const f = FACES[name]; if (!f) return null; const F = []; for (let i = 0; i < 11; i++) F.push(new THREE.Vector4(...f.f.slice(i * 4, i * 4 + 4))); return { uF: { value: F }, uE: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uLid: { value: new THREE.Color('#' + f.lid) } };
}
// ---------- 表情庫 ----------
// bi 眉頭、bo 眉尾（＋抬 −壓）、fu 皺眉、as 單邊挑眉、lid 眼皮半閉、sq 瞇、wd 瞪大、jw 張嘴、ur 上唇抬、ll 下唇拉、cu 嘴角上揚、co 嘴往外（−嘟）、sm 歪嘴、ck 臉頰抬、pf 鼓嘴、nw 皺鼻、gx gy 眼神、wk 單眼、br 喘氣幅度、tk 講話幅度
export const KEYS = ['bi', 'bo', 'fu', 'as', 'lid', 'sq', 'wd', 'jw', 'ur', 'll', 'cu', 'co', 'sm', 'ck', 'pf', 'nw', 'gx', 'gy', 'wk', 'br', 'tk', 'mx', 'tg', 'cr', 'wl'];
export const EX = {
  ...COURT_FACES,
  calm: {}, focus: { bi: -.35, bo: -.10, fu: .35, sq: .35 }, aim: { bi: .12, bo: .18, wd: .30, ur: .10, ll: .12, jw: .05 }, aim2: { bi: -.25, fu: .30, sq: .45, ll: -.35, cu: -.10 }, tongue: { bi: -.2, fu: .25, sq: .3, jw: .16, co: .15, sm: .35 },
  fierce: { bi: -.70, bo: .18, fu: .80, sq: .45, nw: .40, cu: -.28, ur: .15 }, grit: { bi: -.65, fu: .80, sq: .55, nw: .60, ur: .75, ll: .85, co: .45, cu: .10, ck: .40 }, strain: { bi: -.60, bo: -.1, fu: .85, sq: .50, lid: .35, nw: .65, ur: .80, ll: .75, co: .50, jw: .18, ck: .50 },
  roar: { bi: -.60, bo: .12, fu: .75, sq: .45, nw: .85, jw: 1, ur: .75, ll: .55, co: .25, ck: .50 }, scream: { bi: .30, bo: .60, wd: .5, jw: 1, ur: .6, ll: .5, co: .15, ck: .3 }, shout: { bi: -.25, bo: .15, fu: .35, jw: .70, ur: .35, ll: .30, co: .10, tk: .5 }, call: { bi: .40, bo: .50, jw: .55, co: -.25, wd: .25, tk: .6 },
  joy: { bi: .25, bo: .38, cu: 1, co: .70, ck: .90, sq: .40, jw: .38, ur: .55, ll: .20 }, laugh: { bo: .30, bi: .15, cu: .95, co: .65, ck: 1, lid: .85, jw: .62, ur: .60, ll: .1, br: .5 }, grin: { bo: .15, cu: .90, co: .70, ck: .80, sq: .40, ur: .60, ll: .35 }, smile: { cu: .70, co: .40, ck: .50, sq: .22, bo: .1 }, soft: { cu: .38, co: .15, ck: .25 },
  smirk: { sm: .80, cu: .22, as: .35, sq: .20, ck: .20 }, proud: { cu: .35, lid: .28, bo: .35, bi: .2, co: .10 }, cool: { lid: .36, sm: .35, bo: .12 }, wink: { wk: 1, cu: .65, sm: .40, ck: .45, co: .3 }, tease: { as: .8, sm: .6, cu: .4, jw: .1, ur: .3, ck: .4 },
  surprise: { bi: .90, bo: 1, wd: 1, jw: .42, co: -.40 }, shock: { bi: 1, bo: .9, wd: 1, jw: .85, co: -.10 }, wow: { bi: .8, bo: 1, wd: .9, jw: .6, co: -.55 }, huh: { as: .9, bi: .3, bo: .2, jw: .12, cu: -.2, sq: .15 },
  disbelief: { bi: .85, bo: .45, wd: .60, jw: .38, cu: -.35, fu: .2 }, protest: { bi: .65, bo: .35, fu: .30, wd: .35, jw: .32, ur: .25, ll: .2, co: .15, tk: .8 }, angry: { bi: -.95, bo: .35, fu: 1, sq: .35, nw: .55, cu: -.55, co: -.10, ll: .25, ur: .2 }, yell: { bi: -.8, bo: .3, fu: .95, sq: .3, nw: .7, jw: .75, ur: .6, ll: .6, co: .2, tk: .7 }, glare: { bi: -.85, bo: .1, fu: .85, sq: .50, cu: -.2 },
  frust: { lid: .95, bi: -.45, fu: .85, ur: .55, ll: .55, co: .45, nw: .45, ck: .35 }, sigh: { lid: .55, bi: .45, bo: -.1, co: -.55, pf: .55, jw: .08 }, sad: { bi: .85, bo: -.40, fu: .40, cu: -.75, lid: .30, gy: -.5 }, worry: { bi: .75, bo: -.12, fu: .45, cu: -.38, ll: .12 }, regret: { lid: .9, bi: .7, bo: -.2, fu: .3, cu: -.5, ur: .1 }, oops: { bi: .5, bo: .1, sq: .4, ur: .5, ll: .7, co: .8, cu: -.15 },
  pain: { lid: .92, bi: -.35, fu: 1, nw: .80, ur: .75, ll: .55, co: .55, jw: .22, ck: .55 }, ouch: { bi: .6, fu: .7, lid: .5, jw: .5, co: .2, ur: .4 }, tired: { lid: .42, bi: .18, bo: -.18, jw: .22, cu: -.18, br: .5 }, pant: { jw: .34, bi: .16, ur: .16, lid: .14, ll: .12, br: 1 }, run: { jw: .12, sq: .12, br: .4 },
  blow: { co: -.95, pf: .40, jw: .10, bi: .2 }, puff: { pf: 1, co: -.45, bi: .25 }, bite: { ur: .35, ll: -.8, bi: .22, cu: -.1 }, press: { ll: -.6, ur: -.6, co: .25, cu: -.12, bi: -.1 }, think: { as: .45, co: -.35, sm: .30, sq: .22, gy: .7, gx: .5 }, whistle: { co: -1, pf: .75, bi: -.3, fu: .35 }, kiss: { co: -1, lid: .6, cu: .1, ck: .2 }, stern: { bi: -.45, fu: .45, cu: -.22, sq: .18 }, nod: { cu: .25, bo: .2, lid: .15, ll: -.3 }, bored: { lid: .5, cu: -.15, bo: .1, sm: .2 }, awe: { bi: .6, bo: .7, wd: .6, jw: .25 }, cry: { lid: .8, bi: 1, bo: -.3, fu: .6, cu: -.4, co: .5, ur: .5, ll: .6, jw: .25 },
  // ---- 第二批：左右不對稱、吐舌、下巴、眼神 ----
  resolve: { bi: -.45, bo: -.1, fu: .4, sq: .3, ll: -.5, ur: -.45, cr: .8 }, pout: { cr: 1, co: -.40, cu: -.45, bi: .35 }, meh: { cu: -.55, cr: .85, lid: .35, bo: .5, bi: .15 }, doubt: { as: 1, mx: .7, co: -.2, sq: .3, cu: -.1 }, sideL: { mx: 1, co: -.2, sq: .15, sm: .2 }, sideR: { mx: -1, co: -.2, as: -.5, sm: -.2 },
  sneer: { nw: .75, sm: .55, ur: .35, bi: -.45, fu: .5, sq: .35, as: .35 }, disgust: { nw: 1.1, ur: .5, cu: -.5, sq: .6, fu: .35, bi: -.3, cr: .35 }, snarl: { nw: 1, ur: .95, ll: .2, bi: -.85, fu: .95, sq: .5, co: .2 }, rage: { bi: -1, bo: .5, fu: 1.1, nw: 1, jw: .60, ur: .9, ll: .9, co: .55, wd: .35, ck: .5 }, stare: { wd: .32, bi: -.35, bo: -.2, fu: .3, ll: -.25, ur: -.2 },
  tongueOut: { tg: 1, jw: .34, sq: .25, cu: .35, bo: .3 }, tongueBite: { tg: .55, jw: .14, mx: .45, fu: .4, sq: .45, bi: -.25 }, tongueWink: { tg: .9, jw: .30, wk: 1, cu: .5, ck: .4 }, winkL: { wl: 1, cu: .65, sm: -.45, ck: .45, co: .3 }, squint: { sq: 1, fu: .4, bi: -.3, ur: .25, cu: .1 }, beam: { lid: 1, cu: 1, co: .8, ck: 1, ur: .5, bo: .3 }, halfL: { sm: -.9, cu: .2, as: -.3, ck: .2 }, shy: { gy: -.6, gx: .55, cu: .6, co: .1, lid: .25, bi: .3 },
  smug: { lid: .48, cu: .45, sm: .4, bo: .4, cr: .3 }, evil: { bi: -.65, bo: .35, fu: .55, cu: .85, co: .5, sq: .4, ur: .3 }, gasp: { jw: .72, co: -.25, bi: .6, bo: .85, wd: .9 }, panic: { bi: 1, bo: .6, wd: 1, co: .6, jw: .3, ll: .55, fu: .3 }, awkward: { bi: .55, bo: .25, co: .95, cu: .22, ll: .45, ur: .35, sq: .3 }, relief: { lid: .65, cu: .45, co: -.35, jw: .15, pf: .3, bi: .35 }, moved: { bi: .8, cu: .6, lid: .35, cr: .5, ck: .4 }, content: { cu: .62, ck: .35, lid: .22, ll: -.3 }, cackle: { jw: .85, cu: .9, co: .4, ck: 1, lid: .55, bi: .45, ur: .5, br: .6 },
  grimace: { co: 1, ur: .6, ll: .95, sq: .5, bi: .35, fu: .4, ck: .3 }, wince: { wk: .95, sq: .5, fu: .6, co: .5, ur: .4, nw: .5, bi: -.1, sm: .4 }, winceL: { wl: .95, sq: .5, fu: .6, co: .5, ur: .4, nw: .5, bi: -.1, sm: -.4 }, holdIn: { lid: .8, ll: -.9, ur: .35, fu: .7, bi: .45 }, plead: { bi: 1, bo: -.2, wd: .4, cr: .5, cu: -.3, jw: .1 }, chinUp: { bo: .5, lid: .35, jw: .10, sm: .35, cr: .6 }, hush: { co: -.55, jw: .1, bi: -.1, gx: .6 }, heaven: { gy: 1, bi: .75, bo: .6, jw: .24 }, humble: { gy: -.95, lid: .32, cu: .25 }, sideEye: { gx: 1, lid: .22, as: .4, mx: .3, cu: -.1 }, suspect: { gx: -1, sq: .55, bi: -.4, fu: .35, mx: -.3 }, holler: { jw: .9, mx: .45, sm: .35, bi: .25, bo: .35, ur: .45, ll: .3, tk: .4 },
  ooh: { co: -.9, jw: .30, bo: .95, bi: .6, wd: .5 }, hmm: { co: -.55, cr: .5, bi: -.25, fu: .3, gy: .35 }, seal: { ll: -.85, ur: -.85, co: .35, wd: .2, bo: .45 }, doze: { lid: 1, jw: .08, br: .12, cu: .05 },
  // ---- 會動的（DYN 再加上時間變化） ----
  chew: { jw: .08, lid: .1 }, lick: { jw: .08, cu: .1 }, exhale: { bi: .15 }, inhale: { bo: .25, bi: .1 }, yawn: { bi: .3 }, sniff: { bi: -.1 }, mutter: { bi: -.2, fu: .25, gy: -.35, lid: .15 }, eyeRoll: { cu: -.2, lid: .1, bo: .4 }, quiver: { bi: 1, bo: -.3, fu: .4, cr: .9, cu: -.5, lid: .3 }, giggle: { cu: .85, ck: .8, lid: .45, co: .35 }, blink2: { bo: .55, bi: .4, wd: .3, jw: .08 }, browUp: { cu: .45, sm: .3 }, gulp: { bi: .4, wd: .2, ll: -.25 }, chant: { bi: -.1, bo: .3, ur: .35, ll: .3 }, dizzy: { lid: .5, jw: .2, bi: .4 }, cold: { co: .5, ll: .4, ur: .35, bi: .55, fu: .3, sq: .2 }, tsk: { sm: .45, bi: -.2, lid: .3 },
};
const pulse = (t, a, b, c = .08) => clamp((t - a) / c) * (1 - clamp((t - b) / c)), cyc = (t, f) => Math.sin(t * f * 6.2832);
const DYN = {
  chew: t => ({ jw: .10 + .10 * cyc(t, 1.35), mx: .42 * cyc(t + .15, 1.35), pf: .10 * Math.max(0, cyc(t, .67)), cr: .2 * Math.max(0, -cyc(t, 1.35)) }), lick: t => { const u = t % 2.6; return { tg: .55 * pulse(u, .15, .55, .12), mx: .7 * (u < .7 ? u / .35 - 1 : 0) * pulse(u, .1, .6), jw: .10 * pulse(u, .1, .6) }; }, exhale: t => { const u = t % 2.4, a = pulse(u, 0, .8, .3), b = pulse(u, .95, 1.9, .2); return { nw: .25 * a, bo: .3 * a, co: -.85 * b, pf: .45 * b, jw: .12 * b, lid: .45 * b }; }, inhale: t => { const u = t % 3, a = pulse(u, 0, 1.3, .5); return { nw: .3 * a, lid: .85 * a, bo: .35 * a, jw: .05, co: -.3 * pulse(u, 1.6, 2.6, .3) }; },
  yawn: t => { const a = pulse(t, .15, 2.3, .8); return { jw: 1.0 * a, lid: .95 * a, bi: .5 * a, bo: .35 * a, co: -.15 * a, nw: .3 * a, fu: .3 * a }; }, sniff: t => { const u = t % 1.6, a = pulse(u, .1, .25, .07) + pulse(u, .45, .6, .07); return { nw: .9 * a, ur: .25 * a, mx: .35 * a }; }, mutter: t => ({ jw: .10 + .10 * Math.abs(cyc(t, 2.3) * cyc(t, .71)), co: .3 * cyc(t, 1.7), ll: .2 * Math.max(0, cyc(t, 2.9)), mx: .2 * cyc(t, .5) }), eyeRoll: t => { const u = clamp(t / 1.15), a = pulse(t, .1, 1.3, .12), th = -.5 + u * 4.1; return { gx: Math.cos(th) * a, gy: (Math.sin(th) * .6 + .75) * a, lid: .12 * a, mx: .25 * a }; },
  quiver: t => ({ ll: .22 * cyc(t, 6.3), cr: .25 * cyc(t, 7.1), jw: .05 + .04 * cyc(t, 5) }), giggle: t => ({ jw: .14 + .13 * Math.max(0, cyc(t, 4.6)), ur: .4, pf: .12 * Math.max(0, -cyc(t, 4.6)), bo: .12 * cyc(t, 2.3) }), blink2: t => { const u = t % 1.7; return { lid: pulse(u, .12, .2, .06) + pulse(u, .38, .46, .06) }; }, browUp: t => { const u = t % 1.5, a = pulse(u, .1, .28) + pulse(u, .46, .64); return { bo: 1.1 * a, bi: .9 * a, wd: .3 * a }; }, gulp: t => { const u = t % 2, a = pulse(u, .3, .55, .12); return { cr: .9 * a, ur: -.4 * a, jw: -.05 }; }, chant: t => { const u = t % 1.2, a = pulse(u, 0, .22, .1) + pulse(u, .42, .85, .1); return { jw: .62 * a, co: -.25 * a, bo: .3 * a }; }, dizzy: t => ({ gx: .7 * cyc(t, .8), gy: .5 * cyc(t + .3, .8), mx: .3 * cyc(t, .4) }), cold: t => ({ jw: .05 + .05 * cyc(t, 11), ll: .1 * cyc(t, 11), mx: .08 * cyc(t, 9) }), tsk: t => { const u = t % 1.1; return { ur: .5 * pulse(u, .1, .2, .05), mx: .5 * pulse(u, .1, .3, .08), jw: .10 * pulse(u, .12, .22, .05) }; },
};
// 注音嘴型：a o e i u v；大寫＝前面先閉唇（ㄅㄆㄇㄈ）
const VIS = { a: { jw: .52, ur: .18, ll: .22, co: .05 }, o: { jw: .34, co: -.55, ur: .1 }, e: { jw: .24, co: .30, ur: .20, ll: .25 }, i: { jw: .10, co: .50, ur: .25, ll: .38 }, u: { jw: .14, co: -.90 }, v: { jw: .10, co: -1 }, m: { jw: 0, ll: -.35, ur: -.35 } };
const T = new Float32Array(4), N = KEYS.length, IXK = Object.fromEntries(KEYS.map((k, i) => [k, i])), VEC = {}; for (const k in EX) { VEC[k] = new Float32Array(N); for (const q in EX[k]) VEC[k][IXK[q]] = EX[k][q]; }
export const faceTrack=createFaceTrack(KEYS,VEC,DYN);
export class Face {
  performance = null;
  constructor(mat, seed = 0) { this.boothSpeech = mat.userData.boothSpeech; this.E = mat.userData.u.uE && mat.userData.u.uE.value; this.teeth = this.E ? mat.userData.u.uF.value[0].z > .0005 : false; this.v = new Float32Array(N); this.t = Math.random() * 99; this.base = 'calm'; this.amt = 1; this.ev = null; this.bk = 1 + Math.random() * 3; this.bt = 9; this.sx = this.sy = 0; this.st = 0; this.on = false; this.seed = seed * 1.7 + Math.random() * 9; this.br = Math.random() * 6; this.talk = null; this.ph = 0; this.ex = 1; }
  // This part of the performance is shared by live play and the film
  // room. It must not sample random moods while recording a drill.
  actionExpression(p,holder,contested){
    const a=p.action;
    if(a==='dunk'||a==='dunkcatch')return p.dunk?.slam||p.released?'roar':'strain';
    if(a==='hang')return 'roar';
    if(a==='fall')return 'pain';
    if(a==='shoot'||a==='ftshoot')return p.released?'aim':p.fc?.[2]??'aim';
    if(a==='layup')return p.released?'aim':contested?'strain':'focus';
    if(a==='block'||a==='pickup'||a==='steal')return 'grit';
    if(a==='rebound')return holder===p?'fierce':'strain';
    if(a==='pass')return 'focus';
    if(p.post)return 'grit';
    if(p.biteT>0)return 'shock';
    return null;
  }
  // 事件表情：維持 sec 秒，之後回到平常；pri 高的蓋掉低的
  play(name, sec = 1, pri = 1, hl = .055) { if (!VEC[name]) return; const e = this.ev; if (e && e.pri > pri && e.t < e.sec) return; this.ev = { name, sec, pri, t: 0, hl }; }
  // Use the existing priority and interruption rules. A reaction is a
  // temporary overlay, so a speaking player returns to the original mouth
  // controls immediately, without leaving the last shout in the lip track.
  releaseResponse(){
    const ev=this.ev;
    if(!ev?.card || ev.release!=null)return;
    // Shortening the original duration would fast-forward the jaw and
    // brows through the second emotion in one frame. Fade at current time.
    ev.release=ev.t;
    ev.duration=ev.sec;
    ev.sec=Math.min(ev.sec,ev.t+.15);
  }
  respond(card,sec=1.6,pri=2) {
    if(!card || !Object.hasOwn(VEC,card.face) || !Object.hasOwn(VEC,card.accent) ||
       !Number.isFinite(sec) || sec<=0 || this.talk || this.boothSpeech)return false;
    const prev=this.ev;
    if(prev && prev.pri>pri && prev.t<prev.sec)return false;
    let from=null;
    if(prev?.card && this.overlay){
      from=this.previousOverlay??=new Float32Array(N);
      from.set(this.overlay);
    }
    this.ev={name:card.face,card,t:0,sec,pri,from};
    return true;
  }
  // talk：{ s 嘴型字串, t 已講幾秒, d 總長, a 音量 0–1 }
  update(dt, body, look, on, calc = on) {
    const E=this.E;
    if(!E)return;
    E[5].w=on?1:0;
    if(!calc){
      this.on=false;
      // A reaction on the bench should not restart at the next close-up.
      // Ordinary reactions (foul, pain, relief) expire too. Otherwise
      // the next camera angle can resurrect a reaction from the last play.
      if(this.ev && (this.ev.card && this.talk || (this.ev.t+=dt)>=this.ev.sec))this.ev=null;
      return;
    }
    const first=!this.on;
    this.on=true;
    this.t+=dt;
    const v=this.v,t=this.t,q=this.seed;
    let ev=this.ev,tg=VEC[this.base]||VEC.calm,amt=this.amt,hl=.16,cue=null;
    if(ev){
      ev.t+=dt;
      if(ev.t>ev.sec || (ev.card && (this.talk || this.boothSpeech)))this.ev=ev=null;
      else if(ev.card){cue=ev;ev=null}
      else {tg=VEC[ev.name];amt=1;hl=ev.hl}
    }
    const cn=ev?ev.name:this.base;
    if(cn!==this.cn){this.cn=cn;this.dt0=t}
    const r=this.reaction;
    const perform=r && !this.talk && !this.boothSpeech;
    const elapsed=ev?ev.t:t-this.dt0;
    // Attack and release are separate. A cue may last until the close-up
    // ends, but a shout, a wink or a wince should finish much earlier.
    if(r){
      const brief=cn==='roar'||cn==='scream'||cn==='shout'||cn==='yell'||
        cn==='holler'||cn==='wink'||cn==='winkL'||cn==='pain'||cn==='shock';
      if(ev){
        const f=elapsed/ev.sec;
        amt*=(1-.68*smooth(.32,.92,f))*(1-smooth(.88,1,f));
        if(brief)amt*=1-.90*smooth(.26,.77,elapsed);
      }else if(r.intro){
        amt*=(brief ? .035 : .27)+(brief ? .96 : .68)*r.accent;
        hl=.067;
      }else if(brief){
        amt*=1-.90*smooth(.28,.82,elapsed);
        hl=.062;
      }else if(r.press>.001 || r.release>.001){
        amt*=.69+.31*r.press;
        hl=.075;
      }
    }
    if(!ev && !cue && this.situation && !this.talk){
      // The eyes on a pass or a defensive call have only a few frames.
      // Keep the return to the resting face slower than the first read.
      hl=Math.min(hl,this.readTime);
    }
    const k=first?1:1-damp(hl,dt);
    for(let i=0;i<N;i++)v[i]+=(tg[i]*amt*this.ex-v[i])*k;
    const dy=DYN[cn];
    this.dw=lerp(dy?1:0,this.dw||0,damp(.05,dt));
    const dv=dy?this.dv=dy(t-this.dt0):this.dw>.02?this.dv:null;
    let dw=this.dw*(ev?1:amt),source=v;
    // Keep the automatic blink clock independent of the selected card.
    const blinkLid=v[IXK.lid]+(dv?.lid??0)*dw;
    if(cue){
      const u=clamp(cue.t/(cue.duration??cue.sec));
      const base=1-smooth(0,.16,u)*(1-smooth(.79,1,u));
      const overlap=cue.from ? 1-smooth(0,.16,u) : 0;
      source=faceTrack(cue.card,u,this.overlay??=new Float32Array(N));
      for(let i=0;i<N;i++){
        source[i]=source[i]*this.ex+base*v[i];
        if(overlap)source[i]=lerp(source[i],cue.from[i],overlap);
      }
      if(cue.release!=null){
        const fade=smooth(cue.release,cue.sec,cue.t);
        for(let i=0;i<N;i++)source[i]=lerp(source[i],v[i],fade);
        dw*=lerp(base,1,fade);
      }else dw*=base;
    }
    const g=i=>source[IXK[i]]+(dv && dv[i] ? dv[i]*dw : 0), nz = (a, b) => Math.sin(t * a + q) * .5 + Math.sin(t * b + q * 2.3) * .5; let jw = g('jw'), ur = g('ur'), ll = g('ll'), co = g('co'), bi = g('bi') + nz(.9, .37) * .07, bo = g('bo') + nz(.7, .43) * .06, cu = g('cu') + nz(.31, .83) * .04, sm = g('sm') + nz(.23, .61) * .05, pf = g('pf');
    const br = g('br'); if (br > .02) { this.br += dt * (4.2 + br * 3.4); const s = Math.sin(this.br); jw += br * (s * .13 + .04); pf += br * Math.max(0, -s) * .10; bi += br * s * .05; }
    const tk = g('tk'); if (tk > .02) { this.ph += dt * 13; jw *= 1 - tk * .55 * (.5 + .5 * Math.sin(this.ph + Math.sin(this.ph * .37) * 2)); co += tk * .22 * Math.sin(this.ph * .53); }
    // A short compression precedes push-off. The mouth releases on
    // the exhale, while the eyes remain on the target. Never layer this
    // on top of the booth phonemes or override a speaking player's lips.
    let tension=0,cheek=0;
    if(perform){
      const weight=1-.73*clamp(jw+Math.abs(cu)*.65);
      const exert=clamp(r.load+.5*(this.breath||0));
      const air=(.027+.14*exert)*r.airflow;
      const out=(air+.23*r.release)*weight;
      tension=(.11*r.focus+.21*r.press+.16*r.dip)*weight;
      bi+=.088*r.inhale-.74*tension+.085*r.release;
      bo+=.067*r.inhale-.28*tension+.104*r.release;
      jw+=out;
      ur+=.33*out-.22*tension;
      ll+=.51*out-.19*tension;
      co-=.36*out;
      cheek=.15*r.dip+.10*r.press;
    }
    const K = this.talk; if (K) { const n = K.s.length, f = clamp(K.t / K.d, 0, .9999) * n, i = Math.floor(f), u = f - i, ch = K.s[i] || 'e', M = VIS[ch.toLowerCase()] || VIS.e, nx = VIS[(K.s[i + 1] || 'm').toLowerCase()] || VIS.e, w = u > .72 ? (u - .72) / .28 * .5 : 0, P = ch !== ch.toLowerCase() && u < .24 ? VIS.m : null, a = clamp(K.a * 1.15, 0, 1.15), mk = x => P ? P[x] || 0 : lerp(M[x] || 0, nx[x] || 0, w); jw = Math.max(jw * .35, mk('jw') * (.35 + .85 * a)); ur = ur * .6 + mk('ur') * a; ll = ll * .5 + mk('ll') * a; co = co * .55 + mk('co') * (.35 + .65 * a); bo += (a - .5) * .28; bi += Math.max(0, a - .6) * .25; }
    // 眨眼：每 2–6 秒一次，累的時候更常；眼神：會飄，看到的方向跟頭有差就轉眼球
    this.bk -= dt * (1 + blinkLid); this.bt += dt; if (this.bk < 0) { this.bk = Math.random() < .14 ? .22 : 1.7 + Math.random() * 4.3; this.bt = 0; } const bt=this.bt;
    const bl=r?smooth(0,.052,bt)*(1-smooth(.078,.192,bt)):
      bt<.06?bt/.06:bt<.10?1:bt<.20?1-(bt-.10)/.10:0; this.st -= dt; if (this.st < 0) { this.st = .35 + Math.random() * 1.5; this.sx = (Math.random() - .5) * .55; this.sy = (Math.random() - .5) * .35; }
    // Retain the normal saccade schedule. Tighten fixation once the
    // player commits to an opponent, a passing lane or the rim.
    const drift=perform?1-.78*clamp(r.intent??0):1;
    let gx = this.sx * .55*drift, gy = this.sy * .5*drift; if (look && body) { const P = body.P, h = B.Head, x = look.x - P[h*3], y = look.y - P[h*3+1] - .09, z = look.z - P[h*3+2], D = body.D, o = h * 4; T[0] = -D[o]; T[1] = -D[o+1]; T[2] = -D[o+2]; T[3] = D[o+3]; const l = Math.hypot(x, y, z) || 1, R = this._r || (this._r = new Float32Array(4)); qrot(R, 0, T, 0, x / l, y / l, z / l); if (R[2] > 0) { gx = clamp(R[0] * 2.1, -1, 1) + this.sx * .25*drift; gy = clamp(R[1] * 2.0, -1, 1) + this.sy * .2*drift; } } const gk = 1 - damp(.022, dt); this.gx = lerp(this.gx || 0, clamp(gx + g('gx'), -1.1, 1.1), gk); this.gy = lerp(this.gy || 0, clamp(gy + g('gy'), -1, 1), gk);
    if (this.teeth) { const op = clamp((jw * .55 + Math.max(0, cu) * .62 + Math.max(0, ur) * .45 + Math.max(0, ll) * .15) * (1 - .65 * Math.max(0, -co)), 0, 1); E[5].x = 1 - op; jw = Math.max(0, jw - .16) * .72; cu = cu < 0 ? cu * .8 : cu * .16; co *= co < 0 ? .75 : .25; ur *= ur > 0 ? .12 : 1; ll *= ll > 0 ? .25 : 1; }   // 原本就笑開的臉：平常合起來，笑或講話才張開
    let sideways = g('mx');
    if (this.boothSpeech) {
      // Preserve the brow and eye expression. A held smirk or a sideways
      // jaw should not pull one corner up through the next syllable.
      sideways *= .045;
      sm *= K ? .018 : .052;
      cu = clamp(cu * (K ? .44 : .68) + .10 * Math.abs(g('sm')), -.31, .49);
      const round = Math.max(0, -co);
      const closure = clamp(-Math.min(ur, ll) * 2.9);
      const targets = [Math.min(.57, jw*.82)*(1-.89*closure),
        clamp(ur,-.29,.32),clamp(ll,-.29,.33),cu*(1-.65*round),clamp(co*.83,-.77,.55)];
      // Keep the corners, chin and lip opening on the same time base.
      const w = first ? 1 : 1 - Math.exp(-dt*(closure>.5 ? 56 : 33));
      const lips = this.lips || (this.lips = new Float32Array(5));
      for(let j=0;j<5;j++)lips[j]+=w*(targets[j]-lips[j]);
      [jw,ur,ll,cu,co]=lips;
    }
    const lid = clamp(g('lid') + Math.max(0, -this.gy) * .22, 0, 1), cl = Math.max(lid, bl); if (!(jw + ur + ll + co + bi + bo + cu + sm + pf + this.gx + this.gy + cl < 99)) { v.fill(0); this.gx = this.gy = 0; this.talk = null; for (const q of E) q.set(0, 0, 0, 0); return; } E[0].set(Math.max(cl, g('wl')), Math.max(cl, g('wk')), clamp(g('sq') + nz(.4, .9) * .04 + tension*.76, 0, 1), clamp(g('wd') - bl, 0, 1)); E[1].set(bi, bo, clamp(g('fu')+tension*.66, 0, 1.2), g('as')); E[2].set(clamp(jw, 0, 1.1), clamp(sideways, -1.1, 1.1), cu, co); E[5].y = clamp(g('tg'), 0, 1); E[5].z = clamp(g('cr') + nz(.27, .51) * .03, 0, 1.1); E[3].set(this.gx, this.gy, clamp(g('ck')+cheek, 0, 1.1), clamp(pf, 0, 1.1)); E[4].set(ur, ll, sm, g('nw'));
    if(perform)(this.performance??=new FacePerformance()).apply(E,r,dt,first);
    else if(this.performance)this.performance.reset();
  }
}
