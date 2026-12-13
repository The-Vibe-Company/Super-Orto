#version 300 es
precision highp float;
in float shine;
in float spark;
in vec3 tint;
out vec4 colour;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=dot(p,p);
  float glow=exp(-6.3*r);
  vec2 q=abs(mat2(.947,.321,-.321,.947)*p);
  float flare=exp(-4.2*sqrt(r))*(exp(-84.*q.y)+.79*exp(-83.*q.x));
  vec3 col=shine*(glow*tint+spark*(1.4*flare+exp(-174.*r)))*(1.-smoothstep(.69,1.,r));
  colour=vec4(col,max(max(col.r,col.g),col.b));
}
