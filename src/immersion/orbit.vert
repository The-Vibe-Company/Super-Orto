#version 300 es
precision highp float;
uniform vec2 size;
uniform vec3 focus;
uniform float clock;
uniform vec2 angle;
out vec3 glow;
out float flare;
float rand(float v){
  uint x=uint(v+1.);
  x=((x>>16u)^x)*0x45d9f3bu;
  x=((x>>16u)^x)*0x45d9f3bu;
  return float((x>>16u)^x)/4294967296.;
}
void main(){
  float i=float(gl_VertexID);
  float r=rand(i),s=rand(i+33647.),t=rand(i+219511.),k=rand(i+491234.);
  flare=0.;
  float scale=focus.z/296.;
  if(i<4200.){
    float z=t*t*t;
    vec2 shift=vec2(sin(clock*.13+k*6.)*.011,clock*.0036*(.13+.65*t));
    vec2 uv=fract(vec2(r,s)+shift+angle*.036*(z+.05)+vec2(0.,1.));
    gl_Position=vec4(uv*2.-1.,0.,1.);
    float fade=smoothstep(.0,.11,uv.y)*(1.-smoothstep(.88,1.,uv.y));
    float rare=pow(k,30.);
    float twinkle=.82+.18*cos(clock*(1.+z*1.6)+k*17.);
    gl_PointSize=clamp(scale*(1.9+z*2.7+rare*10.),1.4,26.);
    glow=mix(vec3(.16,.47,1.),vec3(.69,.7,1.),t)*(.023+.60*z)*twinkle*fade*(.3+.64*k);
  } else {
    float a=r*6.2831853+clock*.091;
    float group=floor(4.*s);
    float v=.024*group+.036*cos(a*3.+clock*.34+group*.82);
    float range=pow(t,4.);
    float scatter=(.011+range*.42);
    float place=6.2831853*k;
    vec3 q=vec3((2.26+sin(place)*scatter)*cos(a), .51*sin(a*2.+.75)+v+scatter*cos(place), 1.68*sin(a));
    q.y+=q.x*.26-.18+.109*sin(clock*.2+a-.82);
    q.y+=angle.y*.22*q.z;
    q.x+=sin(angle.x)*q.z*.22;
    float strength=pow(max(0.,cos(a-.41-clock*.19)),3.)+pow(max(0.,cos(a-3.1-clock*.19)),4.);
    vec2 projected=q.xy*9./(9.-q.z);
    gl_Position=vec4((focus.xy+projected*focus.z)*2./size-1.,0.,1.);
    float glowSize=pow(k,12.);
    gl_PointSize=clamp(scale*(1.8+1.6*range+1.9*glowSize),1.25,9.);
    vec3 tint=mix(vec3(.08,.86,1.),vec3(.69,.33,1.),smoothstep(-1.9,1.9,q.x));
    float depth=mix(.14,1.,smoothstep(.63,1.4,length(projected)));
    glow=tint*((.06+.23*glowSize+range*.25)*(.28+.86*strength)*depth);
  }
}
