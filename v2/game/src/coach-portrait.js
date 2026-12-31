// Both sideline rigs also serve as table staff. Bind all changes to
// the head coach material only. vBP remains in original landmark space
// so the animated lids, mouth and collar stay with the face.
export const COACH_UNIFORMS=`
uniform vec4 uCoachForm;
uniform vec4 uCoachCut;
uniform vec3 uJacket, uShirt, uSuit, uClubPin, uCoachHair, uComplexion;
`;
export const COACH_SHAPE=`
{
  float jaw=uF[5].z, eyes=uF[1].y, x=abs(vBP.x), y=vBP.y, z=vBP.z;
  float head=smoothstep(jaw-.053,jaw+.015,y)*(1.-smoothstep(.094,.139,x));
  float lower=1.-smoothstep(jaw+.018,eyes-.004,y);
  float width=mix(uCoachForm.y,uCoachForm.x,lower);
  float coat=smoothstep(.89,1.22,y)*(1.-smoothstep(.18,.31,x))*(1.-head);
  transformed.x*=1.+(width-1.)*head+(uCoachCut.x-1.)*coat;
  transformed.z+=coat*.27*(uCoachCut.x-1.)*sign(z);
  vec2 nose=vec2((vBP.x-uF[4].x)/.018,(y-uF[8].z-.015)/.034);
  float front=smoothstep(.06,.115,z);
  transformed.z+=front*(uCoachForm.z*exp(-dot(nose,nose))
    +.03*(uCoachForm.x-1.)*lower*head);
  transformed.y+=uCoachForm.w*smoothstep(eyes+.025,eyes+.143,y);
}
`;
export const COACH_PAINT=`
{
  vec3 cloth=sampledDiffuseColor.rgb;
  float x=abs(vBP.x), y=vBP.y, z=vBP.z;
  float lum=dot(cloth,vec3(.26,.66,.08));
  float polo=uCoachCut.y, chin=uF[5].z, eyes=uF[1].y;
  float pitch=max(fwidth(vBP.x),fwidth(y));
  // Preserve the original collars, rolled cuffs, lapels and band of
  // bare neck. Texture colour separates hair from the temples and
  // guards the table crew's shared atlas from a costume recolour.
  float warm=smoothstep(.032,.135,cloth.r-cloth.b);
  float neck=(1.-smoothstep(.062,.088,x))*smoothstep(chin-.155,chin-.042,y);
  float skin=warm*max(neck,smoothstep(.34,.42,x));
  float forehead=smoothstep(eyes+.021,eyes+.065,y);
  float sideburn=max(smoothstep(.051,.082,x),1.-smoothstep(-.011,.06,z));
  float tuft=max(forehead,sideburn*smoothstep(eyes-.046,eyes+.006,y));
  // The shoulder seam can be above the tip of the chin in rest
  // space. Restrict the face branch to the head and the bare neck.
  if(y>chin+.025 || (y>chin-.012 && x<.082 && z>.015)){
    float hair=tuft*(1.-smoothstep(.029,.105,cloth.r-cloth.b));
    vec3 dye=uCoachHair*(.67+.73*sqrt(max(0.,lum))+.22*smoothstep(eyes+.02,eyes+.14,y));
    float temple=smoothstep(.06,.087,x)*(1.-smoothstep(eyes,eyes+.056,y));
    vec3 strand=dye+(.32+polo*.9)*lum+.023*temple;
    diffuseColor.rgb=mix(cloth*uComplexion,strand,hair);
    mk.g=mix(mk.g,.64,hair);
    // Different density of moustache, silver at the roots, and
    // tint on the frames. Follow each side of the mouth independently.
    float mouth=uF[4].y;
    float beard=smoothstep(.034,.08,z)*(1.-smoothstep(.046,.057,x))*
        (1.-smoothstep(mouth+.017,mouth+.031,y));
    if(beard>.0){
      float corner=abs(vBP.x-uF[4].x);
      float arc=(y-mouth+.005*pow(corner/.032,2.)-.0145)/.0054;
      float moustache=exp(-arc*arc)*smoothstep(.002,.009,corner)*
        (1.-smoothstep(.028,.037,corner))*.63;
      float grey=(1.-smoothstep(.05,.13,lum))*
        max(smoothstep(.016,.03,x),1.-smoothstep(mouth-.015,mouth-.006,y));
      diffuseColor.rgb=mix(diffuseColor.rgb,uCoachHair*(.53+lum),
        beard*clamp(moustache*uCoachCut.z+grey*uCoachCut.w,0.,.74));
    }
    // Keep the eye sockets and facial features readable outside the
    // portrait distance, even when there are no per-pixel expressions.
    if(z>.045 && y<eyes+.041 && y>chin && pitch<.019){
      vec2 e=(vBP.xy-(vBP.x>uF[4].x?uF[1].xy:uF[2].xy))/fs;
      float brow=(e.y-.018-sign(vBP.x)*.075*e.x)/.0047;
      float arc=exp(-brow*brow-e.x*e.x/.00046);
      float fill=(1.-smoothstep(.008,.019,pitch))*smoothstep(.042,.09,z);
      diffuseColor.rgb*=1.-.22*arc*fill;
    }
  }else{
    float seam=mix(.848,.931,polo);
    float upper=max(smoothstep(seam-.019,seam+.017,y),smoothstep(.233,.31,x));
    float facing=smoothstep(.038,.104,z);
    float shirt=smoothstep(.205,.61,lum)*(1.-warm*.78);
    float weave=(.73+.36*smoothstep(.0,mix(.013,.09,polo),lum));
    vec3 fabric=mix(uSuit,uJacket,upper)*weave;
    // A narrow inset on the quarter zip, metal on an open lapel.
    float fin=1.-smoothstep(.0016,.003+pitch,x);
    float bib=smoothstep(1.164,1.291,y)*(1.-smoothstep(1.355,1.405,y));
    float zip=fin*facing*bib*polo*(1.-smoothstep(.006,.014,pitch));
    fabric=mix(fabric,.32*fabric+vec3(.026,.029,.031),zip);
    vec3 tailored=mix(fabric,uShirt*min(1.12,.51+.54*lum),shirt);
    // Keep the narrow collar edge on a dark shirt too.
    tailored+=uShirt*shirt*(1.-shirt)*.14;
    float shoes=smoothstep(.094,.152,y);
    diffuseColor.rgb=mix(diffuseColor.rgb,tailored,shoes*(1.-skin));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*uComplexion,skin);
    mk.g=mix(mk.g,.84,(1.-skin)*shoes);
    // A fabric badge centred above the left pocket, with a tiny
    // light chevron over team enamel. Filter it before it shimmers.
    vec2 q=vBP.xy-vec2(.109,mix(1.338,1.304,polo));
    float span=max(.00038,pitch*.55);
    float badge=max(abs(q.x),abs(q.y-.001)-.001)+.36*abs(q.x);
    float pin=facing*(1.-smoothstep(.008,.024,pitch))*
      (1.-smoothstep(.014-span,.014+span,badge));
    float mark=1.-smoothstep(.0014-span,.0014+span,abs(q.y+.003-.59*abs(q.x)));
    vec3 emblem=mix(uClubPin,vec3(.87,.77,.52),max(mark,smoothstep(.011,.014,badge)));
    diffuseColor.rgb=mix(diffuseColor.rgb,emblem,pin);
    mk.g=mix(mk.g,.41,pin);
  }
}
`;
