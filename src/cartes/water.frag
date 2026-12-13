#version 300 es
precision highp float;
in vec2 screen;
in vec2 stage;
uniform float time;
uniform mat3 turn;
uniform vec3 tint;
uniform sampler2D faceInk;
uniform sampler2D verso;
uniform sampler2D jewel;
out vec4 colour;

float grain(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float spread(float x,float s){return exp(-s*x*x);}
vec3 lightbox(vec3 r){
 vec3 cold=vec3(.18,.58,1.);
 vec3 orchid=mix(tint,vec3(.62,.27,.95),.42);
 float x=r.x+.035;
 float y=r.y;
 vec3 lamp= (tint*.47+cold*.38)*spread(x+.59,6.)+orchid*.86*spread(x-.49,7.);
 float level=.09+.11*spread(y-.26,95.);
 vec3 light=level*lamp;
 float left=x+.45*y+.56;
 float right=x-.29*y-.47;
 light+=lamp*spread(y-.175,46.)*.28;
 light+=.17*cold*spread(left,390.)*spread(y-.29,23.);
 light+=.17*orchid*spread(right,240.)*spread(y-.29,14.);
 light+=.62*vec3(.75,.95,1.)*spread(left+.084,2400.)*spread(y-.225,70.);
 light+=.37*(vec3(.6,.58,.72)+tint*.4)*spread(right+.063,2400.)*spread(y-.208,100.);
 return light;
}

vec3 mirror(vec3 p,vec3 ray, float noise){
 // Intersect the actual orientation of the card with the reflected ray.
 float denominator=dot(ray,turn[2]);
 if(abs(denominator)<.001)return vec3(0.);
 float l=-dot(p,turn[2])/denominator;
 vec3 local=transpose(turn)*(p+ray*l);
 if(l<0. || max(abs(local.x),abs(local.y))>84.)return vec3(0.);
 if(denominator>0.)local.x=-local.x;
 vec2 uv=local.xy/vec2(85.,-55.)+.5;
 uv+=(noise-.5)*vec2(.004,.045);
 vec2 d=max(abs(local.xy)-vec2(40.,25.),0.);
 float mask=1.-smoothstep(.0,6.,length(d));
 vec3 base=denominator>0.?textureLod(verso,uv,5.1).rgb:textureLod(faceInk,uv,5.).rgb;
 if(denominator<0.){
   vec4 gem=texture(jewel,(uv*vec2(1700.,1100.)-vec2(1242.,535.))*vec2(1.,-1.)/957.+.5);
   base=mix(base,gem.rgb,gem.a*.55);
 }
 return mask*(.16+1.24*base)*exp(-.019*l);
}

// Concentric ripples and two smaller swells, in the coordinates of the floor.
vec3 pool(vec3 dir,float noise){
 float dist=-37./dir.y;
 vec3 p=vec3(0.,0.,165.)+dir*dist;
 float r=length(p.xz);
 float k=r*1.03-1.6*time+.26*sin(r*.45-time*.3);
 float limit=1.-smoothstep(63.,222.,r);
 float wave=(.44*cos(k)+.18*cos(1.7*k+.5)+.12*sin(.56*k-2.))*exp(-.009*r);
 vec2 scatter=vec2(cos(.72*p.x+1.1*p.z+time*.37),sin(.38*p.x+.6*p.z-time*.48));
 vec2 tilt=limit*(p.xz/max(r,.1)*wave*.154+scatter*.005);
 vec3 up=normalize(vec3(-tilt.x,1.,-tilt.y));
 vec3 ray=reflect(dir,up);
 float shade=smoothstep(0.,65.,abs(p.x)+abs(p.z)*.59);
 vec3 radiance=lightbox(ray)*(.52+.48*shade);
 radiance+=mirror(p,ray,noise)*.88;
 vec3 hue=mix(vec3(.08,.51,.97),tint,smoothstep(-56.,51.,p.x));
 float edge=pow(.5+.5*cos(k+.47),8.);
 radiance+=hue*limit*(.038+.104*edge)*spread(r-48.,.0018);
 return radiance;
}
void main() {
 float noise=grain(gl_FragCoord.xy);
 vec3 ray=normalize(vec3(stage,-165.));
 float side=stage.x/78.;
 float height=stage.y/49.;
 float glow=spread(height+.08,1.52);
 vec3 hue=mix(vec3(.09,.36,1.),tint,smoothstep(-.85,.85,side));
 vec3 rgb=vec3(.014,.023,.071)+.087*hue*glow;
 float fog=.42*spread(side,1.3)+.26*spread(abs(side)-.79,11.);
 rgb+=hue*glow*fog;
 if(stage.y<-.01)rgb+=pool(ray,noise)*smoothstep(0.,28.,-stage.y);
 rgb+=hue*spread(height+.56,47.)*spread(side,1.16)*.32;
 rgb+=vec3(.083,.12,.19)*spread(height+.6,1781.)*spread(side*.8,1.8);
 // Diffuse source in the studio ceiling, a falloff towards the viewer.
 rgb+=mix(tint,vec3(.47,.75,1.),.56)*spread(side+.38,8.)*spread(height-.49,9.)*.14;
 rgb*=mix(.13,1.,smoothstep(.018,.19,screen.y));
 rgb*=.52+.48*spread(side,1.);
 rgb+=vec3(.008,.015,.04);
 colour=vec4(1.-exp(-rgb*1.22)+(noise-.5)*.021,1.);
}
