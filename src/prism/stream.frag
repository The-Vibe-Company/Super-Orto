#version 300 es
precision highp float;
precision highp int;
uniform int mode;
in vec3 glow;
in float stripe;
in float spark;
out vec4 colour;
void main(){
  float alpha;
  if(mode==0){
    alpha=exp(-6.9*stripe*stripe);
  }else{
    vec2 p=gl_PointCoord*2.-1.;
    float radius=dot(p,p);
    alpha=exp(-6.8*radius);
    if(spark>.5){
      vec2 s=abs(mat2(.966,.259,-.259,.966)*p);
      float star=(exp(-88.*s.x)+exp(-137.*s.y))*max(0.,1.-sqrt(radius));
      alpha=.78*star+1.1*exp(-180.*radius)+.18*exp(-10.*radius);
      if(spark>1.5)alpha=.43*star+1.6*exp(-610.*radius)+.33*exp(-30.*radius)+.073*alpha;
    }
  }
  vec3 rgb=glow*alpha;
  colour=vec4(rgb,max(rgb.x,max(rgb.y,rgb.z)));
}
