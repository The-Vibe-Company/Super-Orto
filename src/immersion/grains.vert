#version 300 es
precision highp float;
layout(location=0) in vec3 p0;
layout(location=1) in vec3 n0;
layout(location=2) in vec3 p1;
layout(location=3) in vec3 n1;
layout(location=4) in vec3 p2;
layout(location=5) in vec3 n2;
uniform vec2 size;
uniform vec3 focus;
uniform vec2 angle;
uniform vec3 touch;
uniform float cursor;
uniform float clock;
uniform float density;
out vec3 glow;
out float flare;
const float PI=3.141592654;

float random(float v){
  uint x=uint(v+1.);
  x=((x>>16u)^x)*0x45d9f3bu;
  x=((x>>16u)^x)*0x45d9f3bu;
  return float((x>>16u)^x)/4294967296.;
}
mat2 spin(float a){
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
vec3 world(vec3 v){
  v.xz=spin(angle.x)*v.xz;
  v.yz=spin(-angle.y)*v.yz;
  return v;
}
void main(){
  float i=float(gl_VertexID);
  float r=random(i),s=random(i+981337.),t=random(i+241731.);
  float phase=r*2.*PI;
  float stage=floor(cursor);
  float u=fract(cursor);
  vec3 from=stage<.5?p0:stage<1.5?p1:p2;
  vec3 to=stage<.5?p1:stage<1.5?p2:p0;
  vec3 source=stage<.5?n0:stage<1.5?n1:n2;
  vec3 destination=stage<.5?n1:stage<1.5?n2:n0;
  float shift=.092*sin(1.84*from.y+from.x)+.11*(r-.5);
  float f=smoothstep(0.,1.,clamp(u+shift*sin(2.*PI*u),0.,1.));
  float flight=smoothstep(.0,.48,f)*(1.-smoothstep(.52,1.,f));
  vec3 path=mix(from,to,f);
  vec3 normal=normalize(mix(source,destination,f)+vec3(0.,0.,.0001));

  // Halfway, a bundle of flowing ribbons draws a loop in three dimensions.
  // Time offsets vanish at the knot and return as the new surface settles.
  float lane=floor(s*9.)-4.;
  float wing=lane*.19;
  float turn=(random(i+519821.)*2.*PI + 3.28*f + clock*.29 + wing*.33);
  float tide=.63*sin(clock*.47+cursor*.77);
  float twist=turn*2.+tide*.64+wing;
  float width=.04+.143*pow(t,4.);
  vec3 orbit=vec3((1.65+.19*sin(twist))*cos(turn),
       .59*sin(2.*turn+.27*wing)+.21*cos(twist+wing)+wing*.33,
       1.19*sin(turn)+.22*cos(twist*1.3));
  orbit.xy=spin(.21+.108*tide)*orbit.xy;
  orbit+=width*vec3(cos(phase)*.72,sin(phase),.62*sin(phase*3.1));
  float drift=flight*.66+flight*flight*.34;
  path=mix(path,orbit,drift);
  path+=normal*flight*(1.-flight)*(.35+.54*t);
  float tail=pow(t,27.);
  float breathe=.0017*sin(phase+path.y*6.+clock*1.2);
  path+=normal*(tail*(.052+.25*r+.035*cos(clock+phase))+breathe);
  vec3 q=world(path);
  normal=world(normal);
  vec2 projected=q.xy*8./(8.-q.z);
  vec2 offset=projected-touch.xy;
  float push=touch.z*exp(-dot(offset,offset)*5.8);
  projected+=offset*(.23+.82*t)*push+vec2(cos(phase),sin(phase))*.048*push;
  vec2 xy=focus.xy+projected*focus.z;
  gl_Position=vec4(2.*xy/size-1.,-.14*q.z,1.);
  vec3 eye=normalize(vec3(0.,0.,8.)-q);
  float facing=dot(normal,eye);
  float rim=pow(1.-abs(facing),2.6);
  float shine=max(dot(normal,normalize(vec3(-.6,.72,.44))),0.);
  float flash=pow(shine,8.);
  float line=sin(24.*path.y+path.x*3.+path.z*7.-clock*.73);
  float sweep=pow(max(0.,cos(path.y*2.35-path.x*.97+clock*.73)),48.);
  float side=.5+.5*cos(.94*path.x+1.6*path.y+2.55+clock*.17);
  vec3 cobalt=vec3(.034,.17,1.);
  vec3 mint=vec3(.059,.83,1.);
  vec3 lavender=vec3(.44,.16,1.);
  vec3 ink=mix(cobalt,mint,side*.95);
  ink=mix(ink,lavender,smoothstep(.34,1.76,path.x-.32*path.y));
  ink=mix(ink,vec3(.18,.92,1.),rim*.44+flash*.33);
  float light=(.3+.67*shine+.5*rim+flash*.97+.35*sweep+.078*line);
  float cover=mix(.109,1.,smoothstep(-.45,.41,facing));
  float twinkle=.84+.16*cos(clock*(1.15+t*2.)+phase*6.);
  float core=.12+.74*r*r+.21*s*s;
  float pearl=pow(s,14.)*.65+flash*.32+tail*.36;
  ink=mix(ink,vec3(.73,.98,1.),min(.96,pearl+.27*push));
  float arc=flight*flight;
  cover=mix(cover,.54,arc);
  ink=mix(ink,mix(vec3(.065,.84,1.),vec3(.68,.24,1.),smoothstep(-1.6,1.57,path.x+wing*.5)),arc*.76);
  float crest=pow(max(0.,cos(clock*1.73+phase)),17.);
  flare=step(.9949,t)*crest*(.5+.5*r);
  float scale=focus.z/296.;
  float diameterPixels=scale*(2.45+1.47*s+.91*r+2.1*tail+18.*flare);
  gl_PointSize=clamp(diameterPixels,1.25,52.);
  float power=min(1.,pow(diameterPixels/1.25,1.7));
  glow=ink*(cover*light*twinkle*core*(1.2+push*.78)+flare*.48)*density*power;
}
