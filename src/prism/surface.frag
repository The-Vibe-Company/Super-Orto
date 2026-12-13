#version 300 es
precision highp float;
precision highp sampler3D;
in vec3 local;
in vec3 outward;
in vec3 world;
#ifdef LAMELLES
flat in mat3 turn;
flat in vec4 slice;
uniform float stepSize;
#else
uniform mat3 turn;
#endif
uniform sampler3D volume;
uniform vec3 extent;
uniform vec3 light;
uniform int finish;
uniform bool economy;
uniform float clock;
uniform int previous;
uniform float reveal;
out vec4 colour;

float sat(float v){return clamp(v,0.,1.);}
float sq(float a){return a*a;}
float fifth(float a){return a*a*a*a*a;}
float whole(vec3 p) {
  return textureLod(volume,p/extent+.5,0.).x;
}
float field(vec3 p) {
#ifdef LAMELLES
  // The cut faces become new interfaces for internal reflection.
  float extentY=(p.y<slice.x?slice.z:slice.w);
  if(extentY<.001)return whole(p);
  return max(whole(p),abs(p.y-slice.x)-.5*stepSize);
#else
  return whole(p);
#endif
}
vec3 gradient(vec3 p) {
  vec2 h = vec2(.0216,0.);
  return normalize(vec3(
    field(p+h.xyy)-field(p-h.xyy),
    field(p+h.yxy)-field(p-h.yxy),
    field(p+h.yyx)-field(p-h.yyx)));
}

uniform samplerCube room;
vec3 studio(vec3 d) {
  vec3 l=4.*textureLod(room,d+light,0.).rgb;
  return l*l;
}

float fresnel(float incidence){
  return .049+.951*fifth(1.-sat(incidence));
}

vec3 crystal(vec3 p, vec3 N, vec3 view, vec3 coat) {
  const float ior=1.462;
  vec3 colourIn = vec3(.0005,.001,.004);
  vec3 dir = refract(view,N,1./ior);
  vec3 entry = p;
  float f = fresnel(-dot(view,N));
  vec3 energy=vec3(1.-f);
  for(int bounce=0;bounce<4;bounce++){
    if(economy&&bounce>0)break;
    // On small frames trace just the first exit. Start the refracted ray
    // inside the glass and interpolate across any step that passes the exit.
    float l=economy?.095:.019;
    float dist=0.;
    float lastSafe=0.;
    float inside=0.;
    for(int i=0;i<43;i++){
      if(economy&&i==12)break;
      dist=-field(entry+dir*l);
      if(dist<.00075){
        if(economy&&dist<0.&&inside>.0002)l=mix(lastSafe,l,inside/(inside-dist));
        break;
      }
      lastSafe=l;
      inside=dist;
      l+=max(.001,dist*(economy?1.04:.87));
    }
    vec3 outAt = entry+dir*l;
    vec3 n=gradient(outAt);
    float cosI=dot(n,dir);
    outAt -= n*field(outAt);
    energy*=exp(-vec3(.51,.21,.066)*l);
    vec3 refracted=refract(dir,-n,ior);
    vec3 reflected=reflect(dir,n);
    float outside=sat(dot(n,refracted));
    float bounceF=mix(fresnel(outside),1.,step(outside,0.));
    if(outside>.0) {
      vec3 d=turn*refracted;
      vec3 ambient=studio(d);
      vec3 offset=.013*turn*(dir-cosI*n);
      vec3 dispersed=vec3(studio(normalize(d-offset)).r,ambient.g,studio(normalize(d+offset)).b);
      colourIn += energy*(1.-bounceF)*dispersed;
      colourIn += energy*vec3(.017,.113,.36)*exp(-3.9*outside);
    }
    energy*=bounceF;
    if(energy.b<.034)break;
    dir=reflected;
    entry=outAt-n*.0025;
  }
  colourIn+=energy*(studio(turn*dir)*.53+vec3(.02,.11,.52));
  float rim=1.-sat(-dot(view,N));
  vec3 base=coat*(f+.119)+colourIn*.98;
  return base + pow(rim,4.45)*vec3(.246,.93,1.95);
}

vec3 pearl(vec3 p,vec3 n,vec3 gaze,vec3 coat) {
  float rim=1.-sat(-dot(gaze,n));
  float key=sat(dot(n,normalize(vec3(-.72,.88,.62)))*.56+.51);
  float edge=sat(dot(n,normalize(vec3(.98,.46,.12))));
  float occlusion=1.-.69*exp(-7.*sq(p.x)-4.*sq(p.y+.24)-2.*sq(p.z));
  vec3 c = mix(vec3(.063,.17,.48),vec3(1.81,1.98,2.01),pow(key,3.54));
  c+=vec3(.8,.29,.72)*pow(edge,3.);

  c+=mix(vec3(.073,.017,.056),vec3(.033,.064,.11),cos(8.*rim)*.5+.5);
  return (c+vec3(.31,.43,.74)*sq(rim))*occlusion + coat*(.31+pow(rim,2.5)) + vec3(.24,.68,1.)*pow(rim,4.);
}


// A second rendering of the surface as fine contour lines.
float spot(vec2 uv) {
  vec2 cell = fract(uv+.5)-.5;
  float r = length(cell);
  float aa = clamp(fwidth(r),.001,.23);
  return 1.-smoothstep(.096-aa,.16+aa,r);
}
vec3 scan(vec3 p, vec3 n, float rim, vec3 N){
  vec3 weight = pow(abs(n)+.001,vec3(6.));
  weight/=dot(weight,vec3(1.));
  vec3 uv=p*40.;
  uv.y+=.21*cos(uv.x*.082)*sin(.105*uv.z);
  float dots=dot(weight,vec3(spot(uv.yz),spot(uv.xz),spot(uv.xy)));
  float band = abs(fract(uv.y+.5)-.5);
  float fade = 1.-smoothstep(.07,.17,fwidth(uv.y)*.32);
  float lines = (1.-smoothstep(.005,.096,band))*fade;
  float key=sat(dot(N,normalize(vec3(-.72,.88,.62)))*.5+.5);
  float pulse = abs(p.y-1.42*sin(clock*.81-.14));
  vec3 tint=mix(vec3(.047,.214,1.72),vec3(.043,1.35,1.73),sat(.5+.32*p.y+.52*p.x));
  vec3 base = tint*(.008+.077*sq(key)+.28*sq(rim)+1.4*pow(rim,5.));
  base+= tint*(dots*(.47+key*.55+rim*3.1)+lines*(.048+rim*.74+.185*key));
  base+= vec3(.43,.98,1.1)*pow(rim,6.45);
  return base + (tint+.34)*(2.06*exp(-190.*pulse)+.39*exp(-24.*pulse)+.034*exp(-8.*pulse));
}

// #include cosmos
#ifdef LAMELLES
// #include rims
#endif
void main() {
  vec3 n=normalize(outward);
  vec3 gaze=normalize(world-vec3(0.,0.,6.8));
#ifdef LAMELLES
  n=polish(n);
#endif
  vec3 N=turn*n;
  vec3 coat=studio(reflect(gaze,N));

  float edge = local.y-.25*local.x-(reveal*3.56-1.78);
  int style = edge<0.?finish:previous;
  vec3 rgb;
#ifdef NEBULA
  if(style==3)rgb=sky(local,n,transpose(turn)*gaze,coat);
  else
#endif
  if(style==2) rgb=scan(local,n,1.-sat(-dot(gaze,N)),N);
  else if(style==1)rgb=pearl(local,N,gaze,coat);
#ifdef LAMELLES
  else if(economy)rgb=quickGlass(local,N,gaze,coat);
#endif
  else rgb=crystal(local,n,transpose(turn)*gaze,coat);
#ifdef LAMELLES
  rgb=illuminate(rgb,coat,N,gaze,style);
#endif
  if(reveal<1.){
    float stripe=abs(edge);
    rgb+=vec3(.27,1.03,1.62)*(3.02*exp(-115.*stripe)+.77*exp(-11.*stripe));
  }
  rgb=1.-exp(-rgb*1.12);
  colour=vec4(pow(rgb,vec3(.53)),1.);
}
