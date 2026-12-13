#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 colour;
uniform vec2 frame;
uniform int cut;
uniform float phase;
uniform sampler2D previousShot;
uniform sampler2D nextShot;

vec3 through(sampler2D plane,vec2 offset){
  vec3 outColour=texture(plane,uv+offset).rgb;
  outColour.r=texture(plane,uv+offset*1.05).r;
  outColour.b=texture(plane,uv+offset*.96).b;
  return outColour;
}
void main() {
  vec2 aspect=frame/min(frame.x,frame.y);
  bool tall=aspect.y>1.;
  float t=phase*phase*(3.-2.*phase);
  float veil=smoothstep(.03,.20,phase)*(1.-smoothstep(.75,.981,phase));
  vec2 start=tall?vec2(.56,.4):vec2(.73,.59);
  if(cut==3)start=tall?vec2(.72,.31):vec2(.54,.44);
  if(cut==5)start=tall?vec2(.5,.4):vec2(.57,.48);
  bool lateral=cut==2 || cut==4;
  if(lateral){
    vec2 side=tall?vec2(.3,1.):vec2(1.,-.24);
    start=vec2(.5)+(cut==2?1.:-1.)*side*1.96;
  }
  vec2 centre=lateral?start:mix(start,vec2(.5),t*.71);
  vec2 ray=(uv-centre)*aspect;
  float small=max(.0,length(max(abs(start-.5)-.5,.0)*aspect)-.154);
  // For a grazing transition the sphere centre is offscreen. Wait until
  // the rim clears the farthest corner before dropping the previous shot.
  float large=length((lateral?max(start,1.-start):vec2(.5))*aspect)+.22;
  float r=mix(small,large,t);
  float dist=length(ray);
  vec2 normal=ray/max(dist,.0001);
  // A rounded bead and the very thin trailing ring have independent normals.
  float d=dist-r;
  float x=d/.061;
  float bead=exp(-x*x);
  vec3 N=normalize(vec3(normal*1.85*x*bead,1.-bead*.4));
  vec3 transmitted=refract(vec3(0.,0.,-1.),N,.705);
  vec2 offset=transmitted.xy*veil*.135/aspect;
  float blend=smoothstep(-.046,.046,-d);
  vec3 image=mix(through(previousShot,offset),through(nextShot,offset),blend);
  vec3 tint=mix(vec3(.12,.77,1.),vec3(.69,.33,1.),.5+.5*normal.y);
  float iris=.51*exp(-abs(x)*1.77)+.25*bead;
  float thread=exp(-abs(d-.018)*640.)+.56*exp(-abs(d+.028)*483.);
  float halo=exp(-abs(d-.025)*7.4);
  vec3 reflection=reflect(vec3(0.,0.,-1.),N);
  float key=pow(max(0.,dot(reflection,normalize(vec3(-.5,.26,.88)))),38.);
  float sideLight=pow(abs(dot(normal,vec2(.822,.569))),18.);
  vec3 rgb=image*(1.-.39*bead*veil)+veil*(
    tint*(.41*iris+.122*halo)+(.34+tint*.4)*thread*.91+(.7+tint*.49)*(.86*key*bead+sideLight*iris)
  );
  colour=vec4(mix(image,rgb,veil),1.);
}
