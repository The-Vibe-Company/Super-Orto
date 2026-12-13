#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 face;
layout(location=2) in float kind;
uniform mat4 model;
uniform vec3 camera;
out vec3 local,normal,eye;
flat out int surface;

void main() {
  vec3 p = (model*vec4(point,1.)).xyz;
  local=point;
  normal=mat3(model)*face;
  eye=vec3(0.,0.,camera.z)-p;
  surface=int(kind+.5);
  // Match CSS perspective exactly, including its downward Y axis.
  gl_Position=vec4(2.*p.x/camera.x,-2.*p.y/camera.y,-p.z/540.,1.-p.z/camera.z);
}
