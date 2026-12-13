#version 300 es
precision highp float;
in vec3 tint;
in vec2 uv;
out vec4 colour;
void main(){
 float r=dot(uv,uv);
 float a=exp(-r*5.3)*.65+exp(-r*22.)*.61;
 colour=vec4(tint*a,0.);
}
