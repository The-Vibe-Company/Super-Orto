#version 300 es
precision highp float;
in vec2 uv;
uniform vec2 size;
uniform vec3 focus;
uniform sampler2D galaxy;
uniform float clock;
uniform mat3 tint;
out vec4 colour;
float hash(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
vec3 blur(float mip){
  vec2 offset=vec2(exp2(mip)*.78)/size;
  return (textureLod(galaxy,uv+offset.xy,mip).rgb+
          textureLod(galaxy,uv-offset.xy,mip).rgb+
          textureLod(galaxy,uv+vec2(offset.x,-offset.y),mip).rgb+
          textureLod(galaxy,uv+vec2(-offset.x,offset.y),mip).rgb)*.25;
}
void main(){
  vec2 p=(uv*size-focus.xy)/focus.z;
  float d=dot(p,p);
  vec3 light=textureLod(galaxy,uv,0.).rgb;
  vec3 halo=.60*blur(2.)+.70*blur(3.9)+.92*blur(5.65);
  vec3 blue=vec3(.002,.021,.095)*exp(-d*.41);
  vec2 nebula=vec2((p.x-.45)*.34,1.25*(p.y-p.x*.21-.26*sin(p.x*1.69+clock*.24)));
  blue+=vec3(.014,.028,.095)*exp(-dot(nebula,nebula));
  vec2 cloud=vec2(.7*(p.x+1.),(p.y+.15)*.71);
  blue+=vec3(.002,.037,.042)*exp(-dot(cloud,cloud));
  vec2 farLight=vec2((p.x-1.42)*.84,(p.y-.35)*1.01);
  blue+=vec3(.051,.012,.084)*exp(-dot(farLight,farLight));
  vec3 sky=vec3(.009,.015,.05);
  vec3 highlights=light*1.28+halo;
  vec3 finalRgb=sky+tint*(highlights+blue);
  finalRgb+=vec3((hash(gl_FragCoord.xy)-.5)*.009);
  colour=vec4(finalRgb,1.);
}
