#version 300 es
precision highp float;
in vec3 world;
in vec3 surface;
in vec2 uv;
flat in float side;
uniform mat3 turn;
uniform vec3 dye;
uniform vec3 box;
uniform sampler2D faceInk;
uniform sampler2D verso;
uniform sampler2D stamp;
uniform sampler2D jewel;
uniform int pearl;
out vec4 colour;

float sat(float v){return clamp(v,0.,1.);}
float grain(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float beam(float p,float sharp){return exp(-sharp*p*p);}
vec3 spectrum(float a){
 return .55+.45*cos(6.28318*(a+vec3(.0,.69,.35)));
}

void main(){
 vec3 eye=normalize(vec3(0.,0.,165.)-world);
 vec3 n=normalize(surface);
 vec3 r=reflect(-eye,n);
 if(side==0.){
   // Brushed rim exposed between two rolled, polished edges.
   float a=atan(r.z,r.x);
   float b=dot(r,vec3(-.22,.96,.20));
   float t=.7+.3*cos(18.*a+9.*b);
   vec3 tint=mix(vec3(.69,.78,.93),dye,.33);
   float k=.25+.52*beam(b+.21,23.)+1.6*beam(b-.48,180.)+.66*beam(sin(a+.76),20.);
   float ridge=pow(abs(dot(n,turn[2])),.68);
   colour=vec4((tint*k*t+.065)+ridge*.38+.41*beam(ridge-.7,58.),1.);
   return;
 }
 bool front=side>0.;
 vec2 px=uv*vec2(1700.,1100.);
 vec2 d=(px-box.xy)/box.z;
 vec3 paper=front?texture(faceInk,uv).rgb:texture(verso,uv).rgb;
 // No gloss, offset or halftone over the QR modules and their quiet zone.
 if(!front && px.x>951.&&px.y>215.&&px.x<1621.&&px.y<885.){colour=vec4(paper,1.);return;}

 float foil=0.;
 if(front){
   vec4 gem=texture(jewel,d*vec2(1.,-1.)+.5);
   float mask=1.-smoothstep(.48,.5,max(abs(d.x),abs(d.y)));
   paper=paper*(1.-gem.a*mask)+gem.rgb*mask;
   foil=texture(stamp,uv).r*(1.-gem.a*mask);
   // Light catches the raised type from the opposite direction at each edge.
   vec2 v=vec2(1.7/1700.,1.7/1100.);
   float ridge=texture(stamp,uv-v).r-texture(stamp,uv+v).r;
   paper+=.125*ridge*(1.-gem.a*mask)*(.61+sat(dot(eye,turn[0])+.24));
 }
 vec3 l=transpose(turn)*eye;
 float satGloss=sat(dot(n,eye));
 float a=.83*r.x+.56*r.y+.14*r.z;
 float b=-.95*r.y+.28*r.x;
 float g=beam(a-.43,9.)+.52*beam(a+.6,31.);
 vec3 softbox=vec3(.73,.88,1.)*g+vec3(1.,.79,.65)*beam(b-.33,28.);
 softbox+=.82*vec3(.58,.8,1.)*beam(a-.68,355.);
 float fire=pow(1.-satGloss,2.1);
 float satin=.075+.5*fire;
 vec3 base=paper*(.87+.13*satGloss);
 base+=(.18+.82*(1.-paper))*softbox*satin+.24*fire;
 float noise=grain(floor(px*1.35));
 base+=(noise-.5)*.021;

 // A rotating diffraction grating follows the curve of the orbit. Shallow
 // rainbow bands cross a second set of fine lines as the surface tilts.
 float radius=length(d*vec2(.93,1.2));
 float spread=1.84*l.x-1.42*l.y;
 vec3 flare=spectrum(spread+radius*.93+.27*uv.y);
 float shift=uv.x+.23*uv.y+spread-.24;
 float order=beam(shift,9.)+.45*beam(shift-.58,118.)+.44*beam(shift+.48,54.);
 float comb=.62+.38*cos(528.*radius+spread*17.)*sat(1.-45.*fwidth(radius));
 float wash=sat(foil*1.22+(front?.17:.033)*smoothstep(.53,.82,uv.x)*comb);
 vec3 metal=mix(.55*dye+.45*flare,flare,.72);
 if(pearl==1)base-=foil*order*metal.zxy*.23;
 else base+=wash*(.18+.69*order)*metal*(.38+.66*(1.-paper))+.21*foil*g;
 base+=.14*wash*pow(order*.68,2.)*comb;
 colour=vec4(base,1.);
}
