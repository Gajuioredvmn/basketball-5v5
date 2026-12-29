// Art direction per athlete, in the order of the home/away depth charts.
// Resting deltoid, biceps, triceps, then recruitment when lifting/curling.
// Lean handlers and shooters, quick tension for explosive wings, more
// resting volume (especially behind the arm) for post and rim players.
export const ARM_BUILD = {
  p1:[.26,.27,.20,.49], p3:[.32,.21,.27,.35], p5:[.69,.66,.52,.97],
  p7:[.93,.78,.90,.76], c1:[.97,.74,.98,.45], q1:[.25,.20,.23,.61],
  q3:[.76,.62,.81,.53], q5:[.64,.54,.60,.80], q7:[.51,.45,.57,.43],
  k1:[.88,.85,.93,.67],
  p2:[.29,.31,.21,.65], p4:[.81,.69,.79,.57], p6:[.73,.72,.58,.99],
  p8:[.55,.43,.53,.41], c2:[.95,.87,.96,.85], q2:[.22,.24,.17,.53],
  q4:[.36,.23,.29,.38], q6:[.60,.58,.55,.82], q8:[.83,.73,.77,.71],
  k2:[.99,.80,.94,.48],
  h1:[.24,.23,.18,.50], h2:[.33,.24,.26,.40], h3:[.70,.66,.60,.86], h4:[.58,.50,.62,.46], h5:[.98,.82,.96,.50],
  h6:[.42,.40,.34,.72], h7:[.21,.18,.19,.33], h8:[.80,.78,.66,.98], h9:[.92,.80,.88,.74], h10:[.90,.84,.93,.60],
  j1:[.34,.33,.28,.62], j2:[.38,.30,.32,.44], j3:[.84,.75,.71,.92], j4:[.86,.81,.89,.38], j5:[.97,.79,.90,.41],
  j6:[.23,.21,.16,.57], j7:[.31,.26,.25,.36], j8:[.77,.76,.68,.94], j9:[.52,.42,.55,.35], j10:[1.,.89,.98,.70],
  n1:[.28,.29,.22,.47], n2:[.62,.60,.50,.95], n3:[.39,.32,.36,.43], n4:[.48,.40,.50,.34], n5:[.96,.83,.95,.52],
  n6:[.30,.34,.24,.68], n7:[.25,.19,.24,.31], n8:[.72,.71,.64,1.], n9:[.89,.86,.85,.66], n10:[.94,.76,.97,.39],
  y1:[.47,.45,.41,.64], y2:[.27,.20,.21,.29], y3:[.75,.74,.69,.96], y4:[.91,.82,.87,.58], y5:[1.,.81,.92,.36],
  y6:[.44,.46,.37,.78], y7:[.37,.35,.33,.51], y8:[.78,.70,.77,.63], y9:[.90,.77,.91,.55], y10:[.98,.91,.99,.79],
};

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
  vec3 e=p-vec3(uJoints.x,1.414,uJoints.y);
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
  // The lateral head of the triceps runs behind the deltoid and
  // flattens as the elbow flexes. The forearm crest wraps underneath.
  float tr=outwards-.040-.15*(along+.175);
  float longHead=exp(-1410.*tr*tr-109.*(along+.16)*(along+.16))*(1.-front);
  float wrap=radial+.012+.13*fore;
  float extensor=belly*exp(-1010.*wrap*wrap)*(1.-front);
  valley=groove*(1.+.27*uArmBuild.y)+.83*line+.24*longHead;
  return .0038*shoulder*(.72+.28*lift)+.0042*ridge+.0026*back+
    (.0043+.0011*uArmBuild.z-.0015*flex)*longHead+.0031*extensor-(.0021+.0012*flex)*valley;
}`;
