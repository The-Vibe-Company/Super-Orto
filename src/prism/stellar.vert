#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
// #include orbit
uniform float clock;
uniform float edge;
uniform float zoom;
uniform sampler3D volume;
uniform vec3 extent;
uniform mat3 turn;
uniform float spacing;
uniform mat4 frames[11];
uniform int finish;
uniform int previous;
uniform float reveal;
out vec3 light;
out float flare;
out float wide;

uint seed;
float noise1(){
 seed=seed*747796405u+2891336453u;
 uint state=((seed>>((seed>>28u)+4u))^seed)*277803737u;
 return float((state>>22u)^state)*2.3283064365386963e-10;
}
float drift(){
 return noise1()+noise1()+noise1()+noise1()-2.;
}

void main(){
  seed=uint(gl_VertexID)*123523u+5927u;
  float spectrum=noise1(), phase=noise1(), rank=noise1(), grade=noise1();
  bool spiral=noise1()<.57;
  vec3 p;
  if(spiral) {
    float r=.019+1.085*pow(noise1(),.62);
    float phi=-4.1*log(.25+r)+step(.5,noise1())*3.14159265+drift()*.59;
    vec3 spiralPoint=vec3(r*cos(phi),r*sin(phi),drift()*.064);
    p=transpose(galaxyBasis(clock*.11-.25))*spiralPoint+vec3(.005,.286,.018);
  } else {
    p=vec3(noise1(),noise1(),noise1());
    p=(p-.5)*extent*.88;
  }
  float front=p.y-.25*p.x-(reveal*3.56-1.78);
  vec3 uv=p/extent+.5;
  float depth=-textureLod(volume,uv,0.).x;
  if((front<0.?finish:previous)!=3||any(lessThan(uv,vec3(.0)))||any(greaterThan(uv,vec3(1.)))||depth<.002) {
    gl_Position=vec4(3.,3.,1.,1.);
    gl_PointSize=1.;
    return;
  }
  vec3 world=turn*p;
  float seam=1.;
  if(spacing>.0){
    int i=clamp(5+int(floor(p.y/spacing+.5)),0,10);
    // Fade a star as it leaves a moving slice and enters the next one.
    seam=smoothstep(.0,.015,spacing*.5-abs(p.y-float(i-5)*spacing));
    world=(frames[i]*vec4(p,1.)).xyz;
  }
  float distanceToEye=6.8-world.z;
  gl_Position=vec4(3.93*zoom*world.xy,-world.z,distanceToEye);
  float beats=.55+.45*sin(6.283185*phase+clock*(.97+1.33*spectrum));
  float shine=smoothstep(.961,1.,rank)*(.31+beats*.69);
  flare=smoothstep(.994,1.,rank)*(.5+beats*.5);
  float span=(spiral ? .72:1.04)+1.75*pow(grade,4.)+6.9*shine;
  float scale=edge*zoom/distanceToEye*.0099;
  wide=span*scale;
  float value=(.11+.42*pow(grade,3.8)+shine+.63*flare)*(.44+.56*beats);
  gl_PointSize=clamp((4.2*span+flare*29.)*scale,2.25,99.);
  vec3 tint=mix(vec3(.24,.51,1.22),vec3(.79,.95,1.),smoothstep(.15,.55,spectrum));
  tint=mix(tint,vec3(1.42,.51,.22),smoothstep(.67,.89,spectrum));
  if(!spiral) tint=mix(tint,vec3(1.46,.65,1.29),smoothstep(.7,1.,phase));
  light=seam*tint*value*smoothstep(.002,.063,depth)*(.86+.16*world.z)*(spiral ? .42 : 1.18);
}
