#version 300 es
precision highp float;
in vec3 light;
in float wide;
in float flare;
out vec4 colour;
void main(){
 vec2 uv=gl_PointCoord*2.-1.;
 float r2=dot(uv,uv);
 float s=min(1.,wide);
 float spot=(.14*exp(-5.4*r2)+.81*exp(-r2*(30.+33.*s)));
 float ray=0.;
 if(flare>0.){
   vec2 axis=abs(mat2(.9801,.1987,-.1987,.9801)*uv);
   ray=exp(-min(axis.x,axis.y)*111.-3.85*length(uv))*flare;
 }
 colour=vec4(light*(spot+ray*1.35),0.);
}
