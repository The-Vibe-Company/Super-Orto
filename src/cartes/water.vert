#version 300 es
precision highp float;
uniform vec4 view;
out vec2 screen;
out vec2 stage;

void main(){
 screen=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 stage=(screen-view.zw)*view.xy;
 gl_Position=vec4(2.*screen-1.,0.,1.);
}
