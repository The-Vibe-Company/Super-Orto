#version 300 es
precision highp float;
layout(location=0) in vec4 edge;
uniform mat4 frames[11];
uniform float gaps[12];
uniform float size;
uniform float zoom;
uniform float clock;
out vec3 tint;
out float shine;
out float spark;
void main(){
  int i=int(edge.w)+5;
  float fraction=gaps[i+1];
  float seed=fract(float(gl_VertexID)*.61803398875);
  float nearEdge=step(.49,seed);
  vec3 low=(frames[i]*vec4(edge.xyz,1.)).xyz;
  vec3 high=(frames[i+1]*vec4(edge.xyz,1.)).xyz;
  vec3 p=mix(low,high,nearEdge);
  float phase=fract(seed*18.73+.27*clock+edge.y);
  float pop=sin(fraction*3.14159265);
  float strong=pow(max(0.,cos(edge.x*2.7+edge.y*2.25-clock*.98)),7.);
  float flicker=.63+.37*sin(3.1*clock+53.*seed+edge.y);
  spark=step(.983,fract(63.1*seed))*strong*flicker;
  if(seed<.19){
    p=mix(low,high,phase);
    p.xz+=normalize(edge.xz)*(.046+.36*pop)*sin(phase*3.14159265)*(.6+seed*3.);
  }
  float depth=6.8-p.z;
  gl_Position=vec4(p.xy*zoom*3.93,-p.z-.028,depth);
  float bead=step(seed,.19);
  float radius=mix(.023+.021*strong,.0054+.009*pop,bead)+spark*.13;
  gl_PointSize=clamp(size*zoom*radius,1.3,96.);
  float power=bead>.5?sin(phase*3.14159265)*(.32+.45*pop)*flicker:.096+.086*strong;
  shine=(power+spark*.8)*smoothstep(.0,.45,fraction);
  tint=mix(vec3(.12,.75,1.),vec3(.61,.39,1.),smoothstep(-.9,.85,edge.x+.58*edge.y));
}
