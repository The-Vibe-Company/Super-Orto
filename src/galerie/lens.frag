// Orthographic ray through the near interface of the glass. The miniature
// behind it has its own moving camera, depth test and transparent surfaces.
uniform sampler2D miniature;
uniform vec3 tint;
uniform vec2 parallax;
uniform float time,opacity,kind;
varying vec2 point;

float band(float x,float width){float u=x/width;return exp(-u*u);}
float spot(vec3 r,vec3 hit,float sharpness){return pow(max(0.,dot(r,normalize(hit))),sharpness);}
float noise(vec2 cell){
  vec3 v=fract(cell.xyx*vec3(.1031,.1021,.0963));
  v+=dot(v,v.yzx+33.321);
  return fract((v.x+v.z)*v.y);
}
float glint(vec2 uv,float tight){
  float radius=dot(uv,uv);
  vec2 k=abs(uv)*tight;
  float shaft=min(k.x+.09*k.y,k.y+.09*k.x);
  return exp(-radius*2100.)+.65*exp(-shaft)*exp(-radius*47.);
}
float pane(vec3 r,vec3 position,vec2 span,float turn){
  vec3 centre=normalize(position);
  vec3 u=normalize(cross(centre,vec3(0.,1.,0.)));
  vec2 local=vec2(dot(r,u),dot(r,cross(u,centre)));
  vec2 p=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*local/span;
  p*=p;
  return step(.2,dot(centre,r))*(1.-smoothstep(.24,1.58,dot(p,p)));
}
vec3 environment(vec3 r,float spin){
  vec3 sun=vec3(-.69,.67,-.032);
  float a=pane(r,sun,vec2(.71,.176),-.174);
  float b=pane(r,vec3(.65,.42,-.22),vec2(.49,.047),.16);
  float c=pane(r,vec3(.61,-.53,.1),vec2(.51,.103),-.23);
  float bar=band(r.y+.188*r.x+.56,.049)*smoothstep(-.4,.51,-r.z);
  vec3 key=vec3(.77,.95,1.)*(.46*a+.16*spot(r,sun,7.));
  key+=vec3(.77,.75,1.)*(.61*b+.102*spot(r,vec3(.75,.46,-.05),9.));
  key+=vec3(.36,.65,1.)*(.18*c+.57*bar);
  key+=vec3(.16,.42,.71)*band(r.x-.147*r.z-.69,.071)*(1.-smoothstep(-.2,.06,r.z))*.59;
  float strip=band(r.z-.18*r.x+.61,.073)*smoothstep(-.4,.42,r.y);
  key+=strip*.34*(.75+.25*cos(spin+3.*r.x))*mix(vec3(.64,.74,1.),vec3(.31,1.,1.),r.y);
  return key;
}
void main(){
  vec2 q=point;
  float d=length(q);
  float aa=clamp(fwidth(d),.0014,.037);
  float pulse=time*.533;
  vec3 ice=vec3(.28,.92,1.);
  vec3 pearl=mix(ice,vec3(.98,.49,.93),.5+.47*q.x);
  vec3 opal=mix(tint,pearl,.36);
  // A low grazing light catches the tile under each floating sphere.
  float ground=q.y+1.074+.014*sin(pulse);
  float ellipse=length(vec2(q.x*.985,ground*16.));
  float reflection=band(ground,.078)*band(q.x,.68);
  float ring=band(ellipse-.81,.044)*.57+band(ellipse-.68,.012)*.51;
  float spill=band(1.-d,.112);
  float glow=band(1.-d,.026);
  float coverage=1.-smoothstep(.998-aa,.998+aa,d);
  float hot=1.5*glint(q-vec2(-.61,.78),224.)+.82*glint(q-vec2(.856,-.492),189.);
  float halo=clamp(spill*.27+glow*.42+.45*reflection+.58*ring+hot*.85,0.,1.);
  vec3 caustic=mix(tint*1.36,vec3(.86,.95,1.),clamp(.24*glow+ring+hot,0.,1.));
  if(coverage<=.0){
    float outFade=1.-smoothstep(1.11,1.22,d);
    gl_FragColor=vec4(caustic,halo*opacity*outFade);
    return;
  }
  float z=sqrt(max(.0,1.-d*d));
  vec3 n=vec3(q,z);
  vec3 incident=normalize(vec3(parallax*.041,-1.));
  vec3 r=reflect(incident,n);
  vec3 inside=refract(incident,n,1./1.147);
  float travel=z/max(.2,-inside.z);
  vec2 p=(q+inside.xy*travel)*1.145;
  vec3 exitPoint=n-2.*dot(n,inside)*inside;
  float fresnel=.036+.964*pow(1.-z,3.8);
  vec3 reflected=environment(r,pulse);
  vec2 delta=q-parallax*.11;
  float grad=.5+.5*delta.y;
  vec3 bg=mix(vec3(.011,.026,.097),tint*.34,.24+.63*grad);
  bg+=opal*(.19*band(q.y+.47,.34)+.24*band(q.x-.55,.58)*band(q.y-.29,.46));
  bg+=tint*.165*band(q.y-.85-q.x*.28,.076);
  float under=band(length(vec2(q.x*.91,q.y*.59+.37)),.49);
  bg+=mix(ice,tint,.64)*under*.32;
  // Sparse pinpricks at the back of the capsule.
  vec2 star=exitPoint.xy*33.+parallax*.61;
  vec2 cell=floor(star);
  float seed=noise(cell);
  vec2 uv=fract(star)-.5;
  float twinkle=.55+.45*sin(seed*158.+time*1.53);
  bg+=step(.911,seed)*exp(-dot(uv,uv)*91.)*twinkle*.62*pearl;
  vec2 tc=p*.5+.5;
  vec4 obj=texture2D(miniature,tc);
  vec3 paint=obj.rgb;
  if(kind>.5&&kind<3.5)paint=pow(max(vec3(.0),paint/max(.0001,obj.a)),vec3(.476));
  if(kind>3.5){
    bg*=.33;
    bg+=paint*1.13;
    obj.a=0.;
  }
  vec3 rgb=mix(bg,paint,obj.a);
  // Dual walls. Blue and violet separate near the outline.
  vec3 rainbow=.5+.5*cos(vec3(.4,2.1,4.0)+vec3(1.,.96,.97)*(16.*z+q.y*2.+q.x*2.7+.23*pulse));
  float thin=.23*band(d-.92,.04)+.27*band(d-.973,.015);
  vec3 edge=mix(tint,rainbow,.44);
  rgb+=edge*(thin+.23*pow(d,6.));
  rgb+=reflected*(.47+.84*d)*(1.-.72*obj.a);
  float blade=band(d-.883+.072*q.x+.062*q.x*q.x,.006)*smoothstep(.42,.82,q.y);
  rgb+=pearl*blade*.40;
  float bar=band(d-.956,.003)*(1.-smoothstep(-.46,.24,q.y));
  rgb+=mix(pearl,ice,.61)*bar*.79;
  rgb+=rainbow*.4*band(r.y+.274*r.x-.92,.04)*smoothstep(.37,.95,d);
  rgb+=vec3(.51,.68,.97)*band(d-.92,.011)*smoothstep(.45,.83,q.x+.45*q.y);
  rgb+=spot(r,vec3(-.84,.49,-.05),141.)*vec3(.586,.92,1.)*.94*(1.-.72*obj.a);
  rgb+=vec3(.45,.82,1.)*pow(max(0.,q.y+.16*q.x),8.)*.35;
  rgb+=.28*vec3(.39,.91,1.)*band(d-.936,.008)*smoothstep(.25,.79,-q.y);
  rgb+=.68*pearl*band(d-.985,.008)*(1.-.6*abs(q.x));
  rgb+=pearl*.43*band(d-.998,.0027);
  rgb+=.94*hot;
  rgb=mix(rgb,pearl*.91+reflected*.47,fresnel*.87);
  rgb+=ice*.65*band(q.y+.956,.043)*band(q.x,.38);
  rgb+=(noise(gl_FragCoord.xy)-.5)/255.;
  gl_FragColor=vec4(mix(caustic,rgb,coverage),mix(halo,1.,coverage)*opacity);
}
