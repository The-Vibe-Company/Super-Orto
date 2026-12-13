#version 300 es
precision highp float;
uniform vec2 origin, extent;
out vec2 at;
void main(){
  vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  gl_Position=vec4(p,.98,1.);
  at=p*extent-origin;
}
