// In the athlete's bind space, metres at 2.14 m. Interpolate a volume
// instead of projecting a repeating pattern onto both sides of the arm.
// The scales are filtered by the rest-space pixel footprint at the caller.
export const SKIN_LIGHT = `
float skinVariation(vec3 q){
  vec3 cell=floor(q), t=fract(q);
  t=t*t*(3.-2.*t);
  vec4 a=fract(dot(cell,vec3(.173,.367,.419))+vec4(0.,.173,.367,.540));
  vec4 b=fract(a+.419);
  a=fract((a+19.19)*a*73.13);
  b=fract((b+19.19)*b*73.13);
  a=mix(a,b,t.z);
  vec2 strip=mix(a.xz,a.yw,t.x);
  return 2.*mix(strip.x,strip.y,t.y)-1.;
}

// Anatomical planes follow the two different bind axes on each side
// of the elbow. Signed heights only change the lighting, not the rig,
// cloth contact, silhouettes or the grip on the ball.
float armPlanes(vec3 p,float flex,float lift,out float valley){
  vec3 e=p-vec3(.356,1.414,-.067);
  float along=dot(e,vec3(.35,-.935,-.05));
  float outwards=dot(e.xy,vec2(.936,.35));
  float front=smoothstep(-.023,.045,e.z+.05*along);
  float outer=smoothstep(-.029,.046,outwards);
  float cuff=along+.216-.39*outwards;
  float shoulder=exp(-198.*cuff*cuff)*outer;
  float seam=outwards-.027+.12*along;
  float groove=exp(-2380.*seam*seam-142.*(along+.128)*(along+.128))*front;
  // Brachioradialis runs diagonally from the lateral elbow to the thumb.
  float fore=dot(e,vec3(.547,-.827,.131));
  float radial=dot(e.xy,vec2(.834,.551))-.026+.093*fore;
  float belly=exp(-125.*(fore-.107)*(fore-.107))*smoothstep(-.026,.053,fore);
  float ridge=belly*exp(-1030.*radial*radial)*(.55+.45*front);
  float line=belly*exp(-3020.*(radial+.035)*(radial+.035))*front;
  float back=exp(-720.*along*along)*(1.-front);
  valley=groove+.72*line;
  return .0036*shoulder*(.72+.28*lift)+.0032*ridge+.0019*back-
    (.0016+.0011*flex)*valley;
}`;
