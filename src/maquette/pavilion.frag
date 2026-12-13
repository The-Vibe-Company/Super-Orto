#version 300 es
precision highp float;
in vec3 world,normal,base;
in float openness;
flat in int surface;

uniform float timeOfDay;
uniform vec3 look;
out vec4 colour;
float hash(vec2 p){
 vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 t+=dot(t,t.yzx+33.33);
 return fract((t.x+t.y)*t.z);
}
float noise(vec2 p){
 vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
float band(float x,float at,float r){float v=(x-at)/r;return exp(-v*v);}
float hull(vec2 w){
 // A white triangular sail, its smaller jib and the shadow on the water.
 float v=(1.-smoothstep(.0,.015,abs(w.y+.024)-.012))*(1.-smoothstep(.09,.145,abs(w.x)));
 float rig=(1.-smoothstep(-.004,.003,w.x))*smoothstep(-.006,.002,w.x+.094-w.y*.43);
 rig+=smoothstep(.004,.012,w.x)*(1.-smoothstep(-.01,.003,w.x-.076+w.y*.49));
 return max(v,rig*smoothstep(-.006,.006,w.y));
}
vec3 coast(){
 float alt=world.y+.072*(abs(world.x+1.)+abs(world.z+1.));
 float az=world.x-world.z+look.x*.3;
 float h=alt-1.865;
 float shore=clamp(-h*1.65,0.,1.);
 float ripples=noise(vec2(az*14.,h*232.))*.73+noise(vec2(az*5.,h*166.))*.27;
 float sunX=2.917+look.x*.09;
 vec3 gold=vec3(1.,.51,.21);
 vec3 reflection=gold*band(az,sunX,.077+shore*.41)*smoothstep(.343,.716,ripples);
 vec3 water=mix(vec3(.028,.39,.69),vec3(.032,.548,.731),shore);
 vec3 night=mix(vec3(.189,.111,.276),vec3(.016,.052,.177),shore)+reflection;
 water=mix(water,night,timeOfDay);
 water+=(.023+.61*pow(ripples,5.))*vec3(.44,.8,.93)*(1.-.72*timeOfDay);
 vec3 horizon=mix(vec3(1.,.948,.791),vec3(1.52,.46,.212),timeOfDay);
 vec3 sky=mix(vec3(.05,.4,1.04),vec3(.033,.047,.206),timeOfDay);
 vec3 air=mix(horizon,sky,smoothstep(-.05,1.387,h));
 vec2 delta=vec2(az-sunX,h-.218);
 air+=timeOfDay*(vec3(.52,.177,.053)*exp(-dot(delta,delta)*6.)
      +vec3(1.3,1.23,.787)*(1.-smoothstep(.093,.104,length(delta))));
 float mountain=.176*noise(vec2(az*1.47,.73))+.061*sin(az*2.83)+.013;
 float ridge=.068*noise(vec2(az*4.6,.24))+.052*sin(az*2.14)+.006;
 float far=smoothstep(-.001,.008,h)*smoothstep(-.009,.006,mountain-h);
 float near=smoothstep(-.016,.005,h)*smoothstep(-.009,.006,ridge-h);
 vec3 c=mix(water,air,smoothstep(-.01,.01,h));
 c=mix(c,mix(vec3(.226,.495,.697),vec3(.29,.169,.301),timeOfDay),far);
 c=mix(c,mix(vec3(.078,.337,.465),vec3(.077,.086,.2),timeOfDay),near);
 c+=near*band(h,.027,.014)*smoothstep(.53,.782,noise(vec2(az*132.,0.)))*gold*timeOfDay;
 float sail=hull(vec2(az-2.851,h+.326));
 return mix(c,mix(vec3(.98,.982,.973),vec3(1.,.74,.56),timeOfDay),sail);
}
vec3 environment(vec3 dir){
 vec3 l=normalize(vec3(.46,.79,-.49));
 float gloss=pow(max(0.,dot(dir,l)),12.);
 float stripe=band(dir.x-.17*dir.z,.49,.055)+band(dir.z,.32,.073);
 vec3 sky=mix(vec3(.1,.18,.31),vec3(.68,.88,1.13),smoothstep(-.2,.8,dir.y));
 return (sky+gloss*2.7+stripe*.92)*mix(vec3(1),vec3(.23,.41,.92),timeOfDay)
        +timeOfDay*vec3(1.15,.62,.22)*band(dir.x,-.4,.115);
}
vec3 tonemap(vec3 x){
 x=max(vec3(.0005),x);
 return pow(x/(1.+max(vec3(0),x-.72)*.89),vec3(.455));
}
void main(){
 vec3 n=normalize(normal);
 float nv=abs(dot(look,n));
 float fresnel=pow(1.-clamp(nv,0.,1.),4.);
 vec3 r=reflect(-look,n);
 vec3 c=base;
 float alpha=1.;
 if(surface==9){c=coast();}
 else if(surface==18){
    c=vec3(1.38,.262,.011)+environment(r)*vec3(.19,.109,.068);
    alpha=.6+fresnel*.39+.13*band(world.x+world.z-.52*world.y,-1.23,.16);
 }
 else if(surface==8){
   c=mix(vec3(.23,.68,.99),vec3(.18,.37,.87),timeOfDay)+environment(r)*.39;
   alpha=.134+fresnel*.63+.225*band(world.x+world.z-.48*world.y,2.52,.29);
 }else if(surface==2||surface==5){
   vec3 e=environment(r);
   vec3 tint=surface==2?vec3(.77,.85,1.02):vec3(1.,.55,.18);
   c=c*.27+tint*e*(.55+.38*fresnel)*(.3+.7*openness);
 }else if(surface==0||surface==1||surface==15||surface==11||surface==17){
   c+=environment(r)*(.004+fresnel*.085+float(surface==1)*.025)*openness;
 }else if(surface==6||surface==14||surface==7){
   vec2 axis=abs(n.x)>.7?world.zy:abs(n.y)>.7?world.xz:world.xy;
   if(surface==6){
     float wood=noise(axis*vec2(57.,1.4)+noise(axis*3.)*1.1);
     float grain=noise(axis*vec2(205.,2.8)+wood*6.);
     c*=.948+.066*wood+.038*grain;
   } else if(surface==14){
     c*=.981+.038*noise(axis*134.);
   } else{
     c*=.906+.18*hash(floor(axis*360.));
     c+=vec3(.13,.185,.27)*fresnel*openness;
   }
 }else if(surface==13){
   c+=base*.67*max(0.,dot(look,-n));
 }
 float grain=(hash(gl_FragCoord.xy)-.5)/256.;
 colour=vec4(tonemap(c)+grain,alpha);
}
