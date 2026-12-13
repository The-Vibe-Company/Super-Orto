// Orthographic studio, two rectangular softboxes and a warm bounce.
uniform vec3 ink;
uniform int surface;
uniform float chosen;
uniform float highlight;
uniform float absent;
varying vec3 perpendicular;
varying vec3 shade;
varying vec3 point;
varying float lightLevel;
float spec(vec3 a,vec3 b,float power){return pow(max(0.,dot(a,normalize(b))),power);}
float softbox(vec3 r, vec3 centre, vec2 blur, float tilt){
  vec3 c=normalize(centre);
  vec3 x=normalize(cross(c,vec3(0.,1.,0.)));
  vec2 uv=vec2(dot(r,x),dot(r,cross(x,c)));
  float cs=cos(tilt),sn=sin(tilt);
  vec2 p=abs(mat2(cs,sn,-sn,cs)*uv)/blur;
  return (1.-smoothstep(.56,1.14,pow(pow(p.x,4.)+pow(p.y,4.),.25)))*step(.1,dot(c,r));
}
void main(){
  vec3 n=normalize(perpendicular);
  if(!gl_FrontFacing)n=-n;
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  float grazing=pow(1.-clamp(n.z,0.,1.),2.);
  float key=dot(n,normalize(vec3(-.44,.78,.62)));
  float bounce=dot(n,normalize(vec3(.24,-.80,.57)));
  float side=dot(n,normalize(vec3(.75,.10,-.31)));
  float a=softbox(r,vec3(-.6,.64,.64),vec2(.55,.21),.12);
  float b=softbox(r,vec3(.85,.22,.11),vec2(.12,.59),-.13);
  float c=softbox(r,vec3(.12,-.8,.42),vec2(.74,.08),.09);
  float d=spec(r,vec3(-.6,.72,.64),9.);
  vec3 reflection=vec3(1.,.98,.97)*(a+.42*d)+vec3(.51,.89,1.)*b+vec3(.83,.74,1.)*c;
  vec3 rgb;
  if(surface==1){
    // Blue ceramic base. Keep the two jaws visually separate in the open view.
    float soft=smoothstep(-9.,1.5,point.y);
    float ribs=clamp(shade.x,0.,1.);
    rgb=mix(vec3(.009,.058,.274),vec3(.09,.32,.94),.54*ribs+.46*soft);
    rgb*=.45+.28*key+.135*bounce+.25*max(0.,side)+.17*n.z;
    rgb+=.07*vec3(.58,.8,1.)*ribs + reflection*.12;
    rgb+=grazing*vec3(.18,.43,.89)*(1.12-.73*soft);
    rgb*=1.-.34*smoothstep(-.4,1.7,point.y);
  }else if(surface==2){
    // Hardware on manually marked positions.
    float mirror=.5+.5*sin(r.x*4.+r.y*8.-.4);
    vec3 metal=mix(vec3(.033,.077,.14),vec3(.7,.82,.99),mirror*mirror);
    metal+=spec(r,vec3(.76,.1,-.38),11.)*vec3(.41,.75,1.);
    rgb=ink*(.22+.51*max(key,0.)+.19*n.z)+metal*.44+reflection*.95+grazing*.18;
  }else{
    vec3 shadow=vec3(.18,.275,.446);
    vec3 studio=shadow+vec3(.613,.56,.47)*smoothstep(-.6,.88,key);
    studio+=vec3(.075,.106,.166)*max(0.,bounce);
    studio+=vec3(.124,.132,.122)*n.z;
    float ao=clamp(shade.g*1.35-.32,.36,1.);
    vec3 base=ink*mix(vec3(1.),shade,.52);
    rgb=base*studio*ao;
    rgb+=reflection*.23+vec3(.085,.14,.27)*max(0.,side);
    rgb*=1.-.185*grazing;
    rgb+=vec3(.19,.36,.53)*grazing;
    if(absent>.5) {
      float line=abs(fract((point.y+point.x)*.59)-.5);
      rgb=mix(vec3(.035,.07,.155),vec3(.15,.295,.51),smoothstep(.32,.43,line))*(.7+n.z*.37);
      rgb+=grazing*.23;
    }
  }
  rgb*=mix(vec3(.008,.028,.125),vec3(1.),lightLevel);
  if(chosen>.5)rgb=rgb*.23+vec3(.008,.20,.975)*(.53+.47*n.z)+reflection*.41+grazing*vec3(.2,.8,1.);
  rgb+=highlight*vec3(.13,.25,.42)*(.39+1.5*grazing);
  gl_FragColor=vec4(rgb,1.);
  #include <colorspace_fragment>
}
