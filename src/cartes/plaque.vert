#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float face;
uniform mat3 turn;
uniform vec4 view;
out vec3 world;
out vec3 surface;
out vec2 uv;
flat out float side;
void main(){
  world=turn*position;
  surface=turn*normal;
  uv=vec2((face<0.?-1.:1.)*position.x/85.+.5,.5-position.y/55.);
  side=face;
  float w=165.-world.z;
  gl_Position=vec4(world.xy*(330./view.xy)+(2.*view.zw-1.)*w,-world.z,w);
}
