#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
uniform mat3 turn;
uniform float zoom;
out vec3 local;
out vec3 outward;
out vec3 world;

void main() {
  local = point;
  outward = normal;
  world = turn * point;
  float depth = 6.8-world.z;
  gl_Position = vec4(world.xy*zoom*3.93, -world.z, depth);
}
