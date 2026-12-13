#version 300 es
precision highp float;
in vec3 glow;
in float flare;
out vec4 colour;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=dot(p,p);
  float intensity=exp(-6.2*d)+.085*exp(-2.2*d);
  if(flare>0.){
    vec2 h=abs(mat2(.966,.259,-.259,.966)*p);
    intensity=(1.-flare*.85)*intensity+flare*(.81*exp(-83.*d)+(.85*exp(-55.*h.x)+exp(-68.*h.y))*max(0.,1.-sqrt(d)));
  }
  colour=vec4(glow*intensity,1.);
}
