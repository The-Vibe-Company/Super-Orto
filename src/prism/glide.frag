#version 300 es
precision highp float;
precision highp int;
uniform int layer;
uniform float edge;
in vec3 tint;
in float energy;
in float across;
out vec4 colour;
void main(){
  vec3 c;
  if(layer==0) {
    float x=abs(across);
    float line=1.-smoothstep(.0,1.,x);
    c=tint*(energy<0.? (-energy)*exp(-4.3*x)*line : energy*line);
  } else {
    vec2 p=gl_PointCoord*2.-1.;
    float d=length(p);
    if(d>1.) discard;
    if(layer==1||layer==3)c=(tint+.285)*energy*(1.-smoothstep(.08,.98,d));
    else {
      vec2 q=abs(mat2(.97,-.243,.243,.97)*p);
      float streak=exp(-106.*q.x)+1.4*exp(-136.*q.y);
      float flare=.38*exp(-3.6*d)+.94*exp(-17.4*d)+1.24*exp(-96.*d*d);
      float core=2.8*exp(-720.*d*d);
      c=(tint*flare+vec3(core)+(tint+.46)*streak*exp(-3.7*d))*energy*(1.-smoothstep(.59,1.,d));
    }
  }
  c*=1.-smoothstep(.867,.997,length(gl_FragCoord.xy*(2./edge)-1.));
  colour=vec4(c,max(c.r,max(c.g,c.b))*.72);
}
