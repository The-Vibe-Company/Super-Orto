#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 point;
uniform mat3 turn;
uniform mat4 frames[11];
uniform float pitch;
uniform vec4 size;
uniform vec4 origin;
uniform vec4 roots;
uniform vec3 screen;
uniform vec4 mask;
uniform vec4 hint;
uniform vec4 explore;
uniform float cursor;
uniform int mode;
uniform int stride;
out vec3 glow;
out float stripe;
out float spark;

float sat(float v){return clamp(v,0.,1.);}
float hash(uint x) {
  x=(x^(x>>16u))*0x7feb352du;
  x=(x^(x>>15u))*0x846ca68bu;
  return float(x^(x>>16u))/4294967296.;
}
vec3 cubic(vec3 a,vec3 b,vec3 c,vec3 d,float t){
  float s=1.-t;
  return s*s*(s*a+3.*t*b)+t*t*(3.*s*c+t*d);
}

// Two strands leave the roots, twist above the film button, sweep around
// the heading and run along the glass edge of the live calendar.
vec3 current(float u, float side){
  float w=size.x;
  float h=screen.y;
  float narrow=1.-smoothstep(.54,.65,origin.x/w);
  float unit=min(1.,w*.0009);
  float edge=min(screen.x*.75 + 18., w*mix(.091,.061,narrow));
  float flank=.5*w+side*(.5*w-edge);
  float nearEdge=min(.035*w,52.);
  float endX=.5*w+side*(.5*screen.z-27.);
  float z=unit*132.;
  vec3 a=vec3(origin.xy+(side<0.?roots.xy:roots.zw),0.);
  float bypass=side<0.?narrow:1.;
  vec3 b=mix(vec3(w*.247,.049*h,-z*.12),vec3(.5*w+side*(.5*w-nearEdge),mask.z,0.),bypass);
  vec3 c=vec3(flank,h*.468,-z*.22);
  vec3 d=vec3(endX, h-2.,0.);
  // At the controls, the tangent is horizontal on the long branch and
  // vertical where the light passes by the outside of the toolbar.
  vec3 tangent=mix(vec3(-.2*w,.116*h,-z*.06),vec3(side*.01*w, max(52.,(b.y-a.y)*.52),-.09*z),bypass);
  vec3 flankTangent=vec3(side*(.01-.047*bypass)*w,.23*h,z*.08);
  if(u<.36){
    vec3 drop=vec3(a.x+side*w*mix(.04,.113,bypass),a.y*mix(.57,.818,bypass),z*.49);
    return cubic(a,drop,b-tangent,b,sat(u/.36));
  }
  if(u<.57){
    return cubic(b,b+tangent*.65,c-flankTangent,c,(u-.36)/.21);
  }
  if(u<.8){
    return cubic(c,c+flankTangent,d+vec3(side*(34.+18.*unit),-8.,z*.48),d,(u-.57)/.23);
  }
  float finish=sat((u-.8)*5.);
  return cubic(d,d+vec3(-side*.076*w,1.,0.),
    vec3(.5*w+side*.185*w,h-1.,0.),vec3(.5*w,h-1.,0.),finish);
}

vec2 camera(vec3 p){
  float focal=max(800.,size.x*1.13);
  vec2 pivot=vec2(.5*size.x,0.);
  return pivot+(p.xy-pivot)*focal/(focal-p.z);
}
float protection(vec2 p){
  float centre=abs(p.x-size.x*.5);
  float header=1.-smoothstep(.275,.435,centre/size.x);
  float title=smoothstep(0.,max(25.,.15*screen.y),p.y)*(1.-smoothstep(.76*screen.y,.93*screen.y,p.y));
  float label=1.-smoothstep(18.,max(43.,mask.w*.54),abs(p.y-mask.z));
  float under=1.-smoothstep(-2.,21.,max(mask.x-p.x,p.x-mask.y));
  float row=label*mix(.06,.91,under);
  float clearHint=1.-smoothstep(0.,24.,length(max(abs(p-hint.xy)-hint.zw,vec2(0.))));
  float clearLink=1.-smoothstep(0.,24.,length(max(abs(p-explore.xy)-explore.zw,vec2(0.))));
  return (1.-.94*title*header)*(1.-row)*(1.-.9*max(clearHint,clearLink))*(1.-smoothstep(screen.y-1.,screen.y+17.,p.y));
}
vec3 light(float k, float u, float side){
  vec3 ice=vec3(.105,.85,1.28);
  vec3 orchid=vec3(.63,.332,1.37);
  float mixv=sat(.5+.32*side+.245*sin(u*6.28+k));
  return mix(ice,orchid,mixv);
}
void main(){
  float i=float(gl_VertexID);
  float head=1.26*smoothstep(.026,1.22,cursor);
  float energy=smoothstep(.046,.18,cursor)*(1.-smoothstep(.86,1.34,cursor));
  float scale=clamp(size.x/1270.,.58,1.1);
  stripe=0.;
  spark=0.;
  vec2 pixel;
  if(mode==0){
    float band=float(gl_InstanceID/2);
    float side=gl_InstanceID%2==0?-1.:1.;
    float u=float(gl_VertexID/2)/192.;
    float edge=gl_VertexID%2==0?1.:-1.;
    float wave=sin(10.*u+4.4*cursor+band*2.39+side);
    float fresh=head-u;
    float tail=exp(-2.39*max(0.,fresh));
    float ramp=smoothstep(.0,.175,u)*smoothstep(-.012,.03,fresh)*(1.-smoothstep(.95,1.,u));
    vec3 a=current(u,side);
    vec2 p=camera(a);
    vec2 t=camera(current(min(1.,u+.002),side))-camera(current(max(0.,u-.002),side));
    vec2 n=normalize(vec2(-t.y,t.x)+.0001);
    float fan=(1.-smoothstep(.55,.842,u))*(.6+.4*sin(9.*u-3.*cursor));
    float roll=band<2.?0.:(band-1.)*wave*(1.55+6.*fan);
    float width=band<.5?72.:band<1.5?11.:3.65;
    float strength=band<.5?.22:band<1.5?.75:mix(.35,.76,.5+.48*wave);
    width*=.72+.65*fan;
    pixel=p+n*(roll+edge*width)*scale;
    glow=light(band*.6,u,side)*strength*energy*ramp*tail*protection(p);
    if(band<.5)glow=mix(glow,glow*vec3(.5,.53,1.35),.76);
    stripe=edge;
    gl_PointSize=1.;
  }else if(mode==1){
    uint id=uint(gl_VertexID*stride);
    float density=sqrt(float(stride));
    float q=hash(id+18u),r=hash(id+19999u),k=hash(id+731171u);
    float side=q<.53?-1.:1.;
    vec3 world=turn*point;
    if(pitch>0.)world=(frames[int(round(point.y/pitch))+5]*vec4(point,1.)).xyz;
    float depth=6.8-world.z;
    vec2 surface=origin.xy+vec2(1.,-1.)*world.xy*origin.w*origin.z*1.965/depth;
    float flight=head-(.025+.9*r*r)*smoothstep(0.,.94,head)-.19*r-.026*world.y;
    float u=sat(flight);
    float detached=smoothstep(-.01,.185,flight);
    float spread=(6.+45.*smoothstep(.02,.3,u))*(1.-.83*smoothstep(.57,.84,u));
    float theta=q*79.+12.*u+5.*cursor+2.*point.x;
    float radius=(.055+pow(k,2.4))*spread*scale;
    vec3 line=current(u,side);
    line+=radius*vec3(cos(theta)*1.27,sin(theta),1.25*sin(theta+1.6));
    vec2 p=camera(line);
    pixel=mix(surface,p,detached);
    float twinkle=.63+.37*sin(61.*q+56.*u+5.*cursor);
    float fade=smoothstep(-.044,.022,flight)*(1.-smoothstep(.822,1.002,flight));
    float intensity=mix(.28,1.,scale)*mix(.25,1.,smoothstep(.015,.16,u));
    float weight=(.13+.48*k)*twinkle*fade*intensity*density;
    float flare=step(.994,hash(id+652091u));
    vec3 tint=mix(vec3(.86,1.,1.16),light(3.*q,u,side),smoothstep(.0,.64,detached));
    glow=tint*weight*energy*protection(pixel)*(1.+2.42*flare);
    spark=flare;
    gl_PointSize=max(1.,size.w*scale*(2.37+3.*hash(id+8004u)+flare*16.)*sqrt(density));
  }else{
    float side=i<.5?-1.:1.;
    pixel=camera(current(sat(head),side));
    glow=(light(.4,head,side)+vec3(.68))*energy*protection(pixel)*smoothstep(.08,.2,head)*(1.-smoothstep(.94,1.01,head));
    spark=1.8;
    gl_PointSize=max(48.,size.w*scale*164.);
  }
  gl_Position=vec4((vec2(pixel.x,pixel.y+size.z)/size.xy-.5)*vec2(2.,-2.),0.,1.);
}
