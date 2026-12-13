#version 300 es
precision highp float;
in vec2 at;
uniform float slope, energy, turn;
uniform vec3 tint;
out vec4 colour;

float shine(float x,float w){float d=x/w;return exp(-d*d);}
void main(){
  vec2 uv=vec2(at.x,at.y/slope);
  float r=length(uv);
  float wall=length(uv+vec2(0.,.068/slope));
  float width=clamp(.65*fwidth(r),.001,.05);
  float inner=1.-smoothstep(1.229-width,1.229+width,r);
  float body=max(inner,1.-smoothstep(1.212-width,1.212+width,wall));
  float t=atan(uv.y,uv.x)+turn;
  float edge=shine(r-1.177,.018+width*.62);
  float far=shine(r-1.225,width);
  float shineA=pow(max(.0,cos(t*3.-.51)),13.);
  float shineB=pow(max(.0,cos(t*4.+.298)),27.);
  float side=shine(wall-1.199,width+.025)*(1.-step(.0,at.y));
  vec3 electric=mix(vec3(.125,.45,1.),tint,energy);
  vec3 base=vec3(.026,.11,.343)+electric*(.029+.27*energy);
  vec3 reflection=base*(.63+.31*smoothstep(-1.,1.,uv.y)) + vec3(.23,.31,.56)*(.42+.47*shineB);
  vec3 fill=mix(base*.56,reflection,.23+.24*r/1.26);
  fill+=electric*shine(r-1.114,.14)*(.21+.36*energy);
  // Contact shadows under the hydraulic base and a thin band of reflected light.
  vec2 local=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*uv;
  float contact=length(max(abs(local)-vec2(.34,.59),vec2(0.)));
  fill*=1.-.75*exp(-contact*6.);
  vec3 rim=mix(electric,vec3(1.,.98,1.),.45*(shineA+shineB));
  vec3 colourWall=electric*(.22+.61*shineA+.18*shineB)+side*rim*(.45+.84*energy);
  fill=mix(colourWall,fill,inner);
  fill+=far*rim*(.4+.49*shineA)+edge*(rim+vec3(.38))*energy;
  fill+=shine(r-1.,width)*electric*.35*energy;
  float halo=shine(r-1.18,.236)*(.21+.48*energy);
  float floorLight=shine(wall-1.09,.21)*energy*.61;
  vec3 rgb=mix(electric*1.35,fill,body);
  colour=vec4(rgb,clamp(body+halo+floorLight,0.,1.)*(1.-smoothstep(1.43,1.617,r)));
}
