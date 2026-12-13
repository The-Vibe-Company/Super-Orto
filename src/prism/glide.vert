#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
uniform mat3 turn;
uniform float edge;
uniform float phase;
uniform float zoom;
uniform int layer;
out vec3 tint;
out float energy;
out float across;
const float tau=6.28318530718;
float hash(int v){
  uint n=uint(v);
  n = (n^(n>>16u))*0x7feb352du;
  n = (n^(n>>15u))*0x846ca68bu;
  return float(n^(n>>16u))/4294967296.;
}
vec3 path(float u, float angle, float radius) {
  // The path follows the roots, expands at the crown and ends on the upper cusp.
  float a=mix(-2.04,7.38,u);
  vec2 rot=vec2(sin(a),cos(a));
  float waist=smoothstep(.16,.58,u);
  float tip=smoothstep(.898,1.,u);
  vec2 r=mix(vec2(1.055,.758),vec2(1.311,1.164),waist);
  r=mix(r,vec2(.97,.834),tip)+radius*cos(angle);
  float y=mix(-.925,1.198,u)-.238*sin(3.14159*u)*cos(a)+.119*sin(1.47*a)*(1.-tip)*waist +radius*sin(angle);
  return vec3(rot.x*r.x-.059*(1.-waist),y,rot.y*r.y);
}
vec4 project(vec3 p){
  vec3 world=turn*p;
  return vec4(world.xy*zoom*3.93,-world.z,6.8-world.z);
}
void main() {
  float head=clamp(phase*1.168,0.,1.);
  head=mix(head,smoothstep(0.,1.,head),.53);
  float env=smoothstep(.01,.14,phase)*(1.-smoothstep(.825,1.,phase));
  float k=float(gl_InstanceID);
  tint=vec3(.17,.95,1.);
  across=0.;
  float u=head;
  if(layer==0) {
    // A broad halo and twelve individually lit strands.
    float strand=float(gl_InstanceID);
    float tick=float(gl_VertexID/2)/160.;
    u=max(0.,head-.69*tick);
    float ang=9.6*u+.526*strand+tau*phase+2.6*tick;
    float rad=.261*(.7+.3*sin(24.*u+strand))*smoothstep(0.,.28,tick);
    if(k<1.5)rad=0.;
    vec4 p=project(path(u,ang,rad));
    vec4 b=project(path(u+.002,ang,rad));
    vec2 delta=b.xy/b.w-p.xy/p.w;
    vec2 side=vec2(-delta.y,delta.x)/max(.000001,length(delta));
    float width=k==0.? .121 : k==1.? .032 : max(.0049,1.41/edge);
    across=float(gl_VertexID&1)*2.-1.;
    p.xy += side*across*width*p.w;
    gl_Position=p;
    energy=env*(1.-smoothstep(.066,1.,tick))*smoothstep(0.,.095,u)*(k<2.? (k==0.? -.85 : -1.32) :.71);
  } else if(layer==1) {
    int index=gl_VertexID*5;
    float age=hash(index);
    float theta=tau*hash(index+1);
    float rad=(.054+.386*hash(index+2))*sqrt(age);
    u=head-.62*age;
    float size=hash(index+3);
    vec3 p=path(max(u,0.),theta+4.*age+.9*phase,rad);
    gl_Position=project(p);
    gl_PointSize=clamp((.0012+.0068*size*size*size)*edge,1.,8.);
    energy=env*smoothstep(.0,.13,u)*(.12+.59*size)*(1.-smoothstep(.02,.95,age))*(.44+.56*hash(index+4));
  } else if(layer==3) {
    // Let the individual vertices sparkle as the source passes their normals.
    vec3 dir=path(head,0.,0.)-point;
    float dist=length(dir);
    float facing=max(.0,dot(normal,dir)/max(.001,dist));
    float light=smoothstep(.15,.83,1.-dist+.16)*(.31+.69*facing);
    float star=hash(gl_VertexID*5+1);
    energy=env*light*(.34+star*star*1.35);
    gl_Position=project(point+.0025*normal);
    gl_PointSize=clamp(edge*(.0011+.0059*star*star)*sqrt(light),1.,7.);
    if(light<.01)gl_Position.x=12.;
  } else {
    gl_Position=project(path(head,0.,0.));
    gl_PointSize=.42*edge;
    energy=env*1.43;
  }
  tint=mix(vec3(.16,.82,1.),vec3(.576,.461,1.),smoothstep(.08,.82,u));
  float fade=(1.-smoothstep(.838,.996,length(gl_Position.xy)/gl_Position.w));
  energy*=fade;
}
