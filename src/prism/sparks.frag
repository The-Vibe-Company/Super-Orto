#version 300 es
precision highp float;
in float brightness;
out vec4 colour;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=length(p);
  vec2 q=abs(mat2(.9486,-.3162,.3162,.9486)*p);
  float iris=exp(-3.04*d);
  float flare=exp(-84.*q.y)+.76*exp(-92.*q.x);
  float halo=iris*iris*.27+exp(-215.*d*d);
  float bright=brightness*(1.-smoothstep(.73,1.,d));
  vec3 glint=vec3(.67,.89,1.)*halo+vec3(.88,.96,1.)*iris*flare*.94;
  colour=vec4(glint*bright,bright*max(max(glint.r,glint.g),glint.b));
}
