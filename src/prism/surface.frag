#version 300 es
precision highp float;
precision highp sampler3D;
in vec3 local;
in vec3 outward;
in vec3 world;
uniform mat3 turn;
uniform sampler3D volume;
uniform vec3 extent;
uniform vec3 light;
uniform int finish;
uniform float clock;
uniform int previous;
uniform float reveal;
out vec4 colour;

float sat(float v){return clamp(v,0.,1.);}
float sq(float a){return a*a;}
float fifth(float a){return a*a*a*a*a;}
float field(vec3 p) {
  return textureLod(volume,p/extent+.5,0.).x;
}
vec3 gradient(vec3 p) {
  vec2 h = vec2(.0216,0.);
  return normalize(vec3(
    field(p+h.xyy)-field(p-h.xyy),
    field(p+h.yxy)-field(p-h.yxy),
    field(p+h.yyx)-field(p-h.yyx)));
}

// A curved photographic studio. Sharp white flags, frosted strips and
// the glow of a violet cyclorama cover distinct parts of the sphere.
float box(vec2 p, vec2 dimensions, float edge) {
  vec2 d = abs(p)-dimensions;
  return 1.-smoothstep(-edge,edge,max(d.x,d.y));
}
vec3 studio(vec3 d) {
  float above = sat(d.y*.55+.5);
  vec3 c = mix(vec3(.001,.002,.006),vec3(.024,.043,.125),above);
  float h = d.y-.19*d.x;
  c+=mix(vec3(.003,.031,.58),vec3(.24,.029,.74),d.x*.5+.5)*exp(-47.*sq(h+.43));
  c+=vec3(.031,.37,.69)*exp(-54.*sq(h+.16)-5.9*sq(d.x+.69));
  c+=vec3(.282,.044,.693)*exp(-19.*sq(d.y-.27)-18.*sq(d.x-.84));
  c+=vec3(.36,.77,.94)*exp(-60.*sq(d.y-.84)-12.*sq(d.x+.48));
  vec3 r = d+light;
  vec2 a = r.xy / max(.06, -r.z);
  vec2 b = vec2(r.z, r.y) / max(.06, abs(r.x));
  vec2 t = r.xz / max(.06,r.y);
  vec2 f = r.xy / max(.06,r.z);
  a.y -= a.x*.29-.008;
  b.y += .31*b.x;
  t.y -= t.x*.45;
  f.x -= f.y*.38;
  if(r.z < 0.) {
    c+=vec3(.019,.085,.467)*box(a-vec2(.2,-.12),vec2(1.43,.094),.09);
    c+=vec3(1.14,3.16,6.)*box(a-vec2(0.,-.032),vec2(1.22,.011),.029);
    c+=vec3(.003,.017,.089)*box(a-vec2(-.12,.51),vec2(2.2,.37),.19);
    c+=vec3(1.8,4.,5.8)*box(a-vec2(-.95,.36),vec2(.10,1.45),.035);
    c+=vec3(.24,1.1,2.4)*box(a-vec2(-.71,.41),vec2(.042,.85),.03);
    c+=vec3(2.15,1.48,4.2)*box(a-vec2(1.16,.22),vec2(.25,1.61),.106);
    c+=vec3(4.,4.,5.)*box(a-vec2(.8,.22),vec2(.023,1.47),.02);
  }
  if(r.y>0.) {
    c+=vec3(5.,7.5,8.)*box(t-vec2(-.38,.25),vec2(.65,.39),.104);
    c+=vec3(.85,1.6,2.4)*box(t-vec2(-.44,-.41),vec2(.72,.083),.067);
    c+=vec3(2.,2.8,5.)*box(t-vec2(1.15,.161),vec2(.051,1.12),.037);
  }else{
    c+=vec3(.046,.145,.69)*exp(-13.*sq(d.y+.9));
    c+=vec3(.052,.13,.31)*exp(-186.*sq(d.y+.86));
    c+=vec3(.24,.26,.63)*exp(-210.*sq(d.y+.942));
  }
  if(r.z>0.) {
    c+=vec3(2.84,4.2,5.)*box(f-vec2(-.43,.51),vec2(.357,.029),.025);
    c+=vec3(.81,1.48,1.95)*box(f-vec2(-.53,.39),vec2(.21,.01),.019);
    c+=vec3(.82,.31,1.19)*box(f-vec2(.68,.16),vec2(.078,.67),.081);
  }
  c+=(r.x>0.?vec3(2.61,1.97,4.1):vec3(1.5,3.4,4.2))*box(b-vec2(.2,.41),vec2(.13,.74),.033);
  c+=vec3(.35,.76,1.91)*box(b-vec2(.48,.44),vec2(.036,.62),.041);
  c+=vec3(1.57,2.6,4.23)*box(b-vec2(-.43,-.29),vec2(.035,.67),.025);
  if (r.x<0.) {
    c += vec3(.34,2.74,4.87)*box(b-vec2(-.23,-.56),vec2(.058,.54),.041);
    c += vec3(.51,1.03,1.4)*box(b-vec2(-.07,-.63),vec2(.02,.64),.02);
  }
  if(r.z<0.) {
    vec2 k=a+vec2(.08,.27);
    k.y+=.093*sin(k.x*2.7+.13);
    c+=vec3(.013,.18,1.24)*box(k,vec2(1.32,.11),.093);
    c+=vec3(.006,.41,1.24)*box(k+vec2(0.,.08),vec2(1.3,.014),.016);
    c+=vec3(.123,1.41,1.81)*box(k+vec2(0.,.12),vec2(1.30,.004),.008);
    c+=vec3(.17,.79,1.48)*box(k+vec2(.18,.21),vec2(1.30,.001),.006);
    c+=vec3(.14,.41,1.22)*box(k+vec2(.21,.17),vec2(1.30,.001),.005);
    c+=vec3(.34,.24,.99)*box(k+vec2(.17,.148),vec2(1.30,.001),.005);
    c+=vec3(.09,.043,.76)*box(k+vec2(.03,-.05),vec2(1.8,.046),.013);
  }

    c += vec3(.6,1.45,2.4)*exp(-154.*sq(1.-dot(d,normalize(vec3(-.74,.44,-.55)))));
    c += vec3(.34,.24,.63)*exp(-108.*sq(1.-dot(d,normalize(vec3(.74,-.36,-.48)))));
    c += vec3(1.36,2.1,4.7)*exp(-96.*sq(d.y+.68*d.x-.045)-11.*sq(d.x+.319)-7.7*sq(d.z-.46));
    float l = r.y-.59*r.x-.47;
    c+=vec3(.027,.31,.77)*exp(-184.*l*l-36.*sq(d.x-.42)-3.*sq(d.z+.31));
    c+=vec3(.33,1.23,1.97)*exp(-635.*sq(l+.092)-43.*sq(d.x-.42)-9.*sq(d.z+.25));
    c+=vec3(.002,.025,.13)*exp(-4.*sq(d.x+.32)-2.*sq(d.z+.66));

  return c;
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
    float l=.019;
    float dist=0.;
    for(int i=0;i<43;i++){
      dist=-field(entry+dir*l);
      if(dist<.00075)break;
      l+=max(.001,dist*.87);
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

void main() {
  vec3 n=normalize(outward);
  vec3 gaze=normalize(world-vec3(0.,0.,6.8));
  vec3 N=turn*n;
  vec3 coat=studio(reflect(gaze,N));

  float edge = local.y-.25*local.x-(reveal*3.56-1.78);
  int style = edge<0.?finish:previous;
  vec3 rgb;
  if(style==2) rgb=scan(local,n,1.-sat(-dot(gaze,N)),N);
  else if(style==1)rgb=pearl(local,N,gaze,coat);
  else rgb=crystal(local,n,transpose(turn)*gaze,coat);
  if(reveal<1.){
    float stripe=abs(edge);
    rgb+=vec3(.27,1.03,1.62)*(3.02*exp(-115.*stripe)+.77*exp(-11.*stripe));
  }
  rgb=1.-exp(-rgb*1.12);
  colour=vec4(pow(rgb,vec3(.53)),1.);
}
