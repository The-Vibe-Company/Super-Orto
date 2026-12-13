#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 norm;
layout(location=2) in vec3 properties;
layout(location=3) in vec3 day;
layout(location=4) in vec3 night;
uniform vec3 rightAxis,upAxis,look,focus;
uniform float timeOfDay,cutaway;
uniform vec2 scale;
out vec3 world,normal,base;
out float openness;
flat out int surface;

void main(){
 world=position/4096.;
 normal=norm;
 surface=int(properties.x+.5);
 int room=int(properties.y+.5);
 if(room==5)world.y-=cutaway*1.76;
 if(room==6)world.y+=cutaway*4.;
 openness=properties.z/255.;
 base=mix(day*day,night*night,timeOfDay)/(190.*190.);
#ifdef TURNING
 // The precomputed colours already contain bounce light, occlusion and local
 // lamps. During a drag, evaluate metallic highlights once per vertex.
 float nv=clamp(1.-abs(dot(look,normal)),0.,1.);
 float rim=nv*nv*nv*nv;
 if(surface==2||surface==5){
    vec3 r=reflect(-look,normal);
    vec3 env=mix(vec3(.1,.18,.31),vec3(.68,.88,1.13),smoothstep(-.2,.8,r.y));
    env+=.92*(1.-smoothstep(.0,.13,abs(r.x-.17*r.z-.49)));
    env+=.92*(1.-smoothstep(.0,.14,abs(r.z-.32)));
    env*=mix(vec3(1),vec3(.23,.41,.92),timeOfDay);
    env+=timeOfDay*vec3(1.15,.62,.22)*(1.-smoothstep(0.,.21,abs(r.x+.4)));
    vec3 tint=surface==2?vec3(.77,.85,1.02):vec3(1.,.55,.18);
    base=base*.27+tint*env*(.55+.38*rim)*(.3+.7*openness);
 }else if(surface==7){
    base+=vec3(.13,.185,.27)*rim*openness;
 }else if(surface==13){
    base+=base*.67*max(0.,dot(look,-normal));
 }else if(surface==0||surface==1||surface==15||surface==11){
    base+=mix(vec3(.45,.69,1.),vec3(.164,.247,.54),timeOfDay)*(.004+rim*.085+float(surface==1)*.025)*openness;
 }
#endif
 vec3 p=world-focus;
 gl_Position=vec4(vec2(dot(p,rightAxis),dot(p,upAxis))*scale,-dot(p,look)*.042,1.);
 if((room==5||room==6)&&cutaway>.998)gl_Position=vec4(0.,0.,2.,1.);
}
