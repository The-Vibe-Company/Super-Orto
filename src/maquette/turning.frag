#version 300 es
precision highp float;
in vec3 base;
out vec4 colour;
void main(){
 vec3 x=max(vec3(.0005),base);
 colour=vec4(pow(x/(1.+max(vec3(0),x-.72)*.89),vec3(.455)),1.);
}
