#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 layer;
uniform mat4 frames[11];
uniform float gaps[12];
uniform float stepSize;
uniform float zoom;
out vec3 local;
out vec3 outward;
out vec3 world;
flat out mat3 turn;
flat out vec4 slice;
void main(){
  int i=int(layer.x)+5;
  mat4 m=frames[i];
  turn=mat3(m);
  local=point;
  outward=normal;
  slice=vec4(layer.x*stepSize,layer.y,gaps[i],gaps[i+1]);
  world=(m*vec4(point,1.)).xyz;
  gl_Position=vec4(world.xy*zoom*3.93,-world.z,6.8-world.z);
}
