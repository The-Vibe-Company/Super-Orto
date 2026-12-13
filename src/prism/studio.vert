#version 300 es
precision highp float;
out vec2 uv;
void main(){
  uv=gl_VertexID==0?vec2(-1.,-1.):gl_VertexID==1?vec2(3.,-1.):vec2(-1.,3.);
  gl_Position=vec4(uv,0.,1.);
}
