#version 300 es
precision highp float;
in vec3 world,normal,base;
in float openness;
flat in int surface;
uniform vec3 look;
uniform float activeLight;
uniform vec3 tint;
out vec4 colour;

float beam(float p,float w){float v=p/w;return exp(-v*v);}
vec3 studio(vec3 r) {
  vec3 panel=mix(vec3(.016,.043,.115),vec3(.44,.67,1.3),smoothstep(-.4,.62,r.y));
  panel+=vec3(.39,.89,1.41)*beam(r.x-.17*r.z-.49,.09);
  panel+=vec3(1.,.88,.89)*beam(r.z-.38,.11);
  panel+=vec3(.6,.81,1.)*beam(r.x+.5*r.z+.46,.064);
  return panel;
}
void main() {
  vec3 n=normalize(normal);
  float fresnel=pow(1.-clamp(abs(dot(n,look)),0.,1.),3.);
  vec3 r=reflect(-look,n);
  vec3 env=studio(r);
  vec3 light=base;
  if(surface==2){
    light=light*.18+env*vec3(.75,.85,1.04)*(.64+.25*fresnel)*(.3+.7*openness);
  }else if(surface==8||surface==10||surface==3){
    light+=vec3(.29,.64,1.)*(.25+activeLight);
  }else{
    light+=env*(.018+fresnel*.14+float(surface==1)*.037)*openness;
  }
  light+=tint*(.029+.16*activeLight)*(1.-smoothstep(.0,.56,world.y))*(.4+fresnel);
  light+=mix(vec3(.12,.3,1.),tint,activeLight)*(.026+.23*fresnel)*(.5+.5*openness);
  light*=mix(vec3(.35,.47,.8),vec3(1.09,1.14,1.16),activeLight);
  vec3 rgb=pow(max(vec3(.001),light)/(1.+max(vec3(0),light-.82)*.884),vec3(.455));
  colour=vec4(rgb,1.);
}
