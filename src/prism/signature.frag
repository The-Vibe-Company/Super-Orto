#version 300 es
precision highp float;
precision highp int;
uniform int layer;
in vec3 tint;
in float energy;
in float across;
out vec4 colour;
void main(){
  vec3 c;
  if(layer==0){
    float d=abs(across);
    float halo=.44*exp(-4.2*d)+.84*exp(-24.*d);
    c=abs(energy)*(energy<0.?tint*halo:(tint+.22)*exp(-4.*d*d));
  }else{
    vec2 xy=gl_PointCoord*2.-1.;
    float d=length(xy);
    if(d>1.)discard;
    if(layer==1)c=tint*energy*(1.-smoothstep(.12,1.,d));
    else{
      vec2 p=abs(mat2(.9537,-.3007,.3007,.9537)*xy);
      float streak=exp(-108.*p.x)+1.55*exp(-105.*p.y);
      float flare=(.37*exp(-3.17*d)+.43*exp(-9.85*d)+1.08*exp(-140.*d*d));
      float core=3.*exp(-670.*d*d);
      c=(tint*flare+vec3(core)+(tint+.62)*streak*exp(-3.8*d))*energy*(1.-smoothstep(.66,1.,d));
    }
  }
  colour=vec4(c,max(c.r,max(c.g,c.b))*.73);
}
