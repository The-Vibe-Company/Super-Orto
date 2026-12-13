#version 300 es
precision highp float;
precision highp int;

uniform mat3 turn;
uniform float edge;
uniform float phase;
uniform float zoom;
uniform int layer;
out vec3 tint;
out float energy;
out float across;

const float pi=3.14159265359;
float sat(float v){return clamp(v,0.,1.);}
float hash(int v){
  uint n=uint(v);
  n = (n^(n>>16u))*0x7feb352du;
  n = (n^(n>>15u))*0x846ca68bu;
  return float(n^(n>>16u))/4294967296.;
}
// Travel from opposite tips, drawing the two arcs at the same time.
// The tangent continues beyond the rounded ends, following the cap.
vec3 path(float t, float inner, float radius, float angle) {
  float r=mix(.925,.476,inner);
  float a=mix(t,1.-t,inner);
  vec2 normal=vec2(-cos(pi*a),-sin(pi*a));
  return vec3(normal*(r+radius*cos(angle))+vec2(0.,mix(.416,.56,inner)),radius*sin(angle));
}
vec4 project(vec3 p) {
  vec3 world=turn*p;
  return vec4(world.xy*zoom*3.93,-world.z,6.8-world.z);
}
void main() {
  float inner=float(gl_InstanceID&1);
  float progress=phase*(1.+inner*.17)-inner*.12;
  float t=progress*1.52;
  float head=clamp(t,0.,1.);
  float env=smoothstep(.0,.11,progress)*(1.-smoothstep(.68,.95,progress));
  vec3 cold=vec3(.11,.88,1.);
  vec3 hot=vec3(.64,.36,1.);
  tint=mix(cold,hot,inner);
  across=0.;
  float spin=1.57+.32*sin(16.*head);
  if(layer==0){
    // Parametric filaments with a constant screen-space core.
    float strand=float(gl_InstanceID/2);
    float tick=float(gl_VertexID/2)/192.;
    float u=max(0.,head-.61*tick);
    float theta=1.57+.32*sin(16.*u)+.36*strand*sin(17.*u+strand+4.*phase)*tick;
    float rad=.149+.009*strand+.009*sin(strand+u*24.);
    vec4 p=project(path(u,inner,rad,theta));
    vec4 b=project(path(u+.002,inner,rad,theta));
    vec2 delta=b.xy/b.w-p.xy/p.w;
    vec2 side=vec2(-delta.y,delta.x)/max(.000001,length(delta));
    float width=strand==0.? .045 : .0037;
    across=float(gl_VertexID&1)*2.-1.;
    p.xy += side*across*width*p.w;
    gl_Position=p;
    energy=env*(1.-smoothstep(.04,1.,tick))*(strand==0.?1.:.64);
    if(strand==0.)energy=-energy;
  }else if(layer==1){
    // A fan of particles leaves the surface at a different angle along
    // every point of the path. Depth testing hides those behind the glass.
    int id=gl_VertexID+gl_InstanceID*18287;
    float u=hash(id*5);
    float seed=hash(id*5+1);
    float speed=hash(id*5+2);
    float angle=hash(id*5+3)*2.*pi;
    float age=(t-u)*1.66;
    float life=sat(age);
    float e=step(0.,age)*(1.-smoothstep(.02,1.,life));
    float r=.144+(.06+.80*speed*speed)*life;
    float pos=u+life*(.08*(seed-.5)-.08);
    vec3 p=path(pos,inner,r,angle+.7*life);
    p.y+=life*life*.12;
    energy=e*(.17+.94*pow(seed,4.))*(.63+.37*sin(phase*33.+15.*seed));
    tint=mix(tint,vec3(.91,.97,1.),seed*seed);
    gl_Position=project(p);
    if(e<.001)gl_Position.x=40.;
    gl_PointSize=clamp(edge*(.0014+.0032*seed*seed),1.,5.);
  }else {
    vec3 p=path(head,inner,.16,spin);
    energy=env;
    if(gl_InstanceID>1) {
      // Secondary glints where the two paths meet the polished end caps.
      float sparkle=exp(-196.*(progress-.718)*(progress-.718));
      p=path(1.,inner,.105,1.72);
      energy=sparkle;
    }
    gl_Position=project(p);
    gl_PointSize=edge*(gl_InstanceID<=1?.235:.315);
  }
}
