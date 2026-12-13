#version 300 es
precision highp float;
in vec2 uv;
uniform int face;
out vec4 colour;
float sq(float a){return a*a;}
float sat(float v){return clamp(v,0.,1.);}
// A curved photographic studio. Sharp white flags, frosted strips and
// the glow of a violet cyclorama cover distinct parts of the sphere.
float box(vec2 p, vec2 dimensions, float edge) {
  vec2 d = abs(p)-dimensions;
  return 1.-smoothstep(-edge,edge,max(d.x,d.y));
}
vec3 studio(vec3 d) {
  float above = sat(d.y*.55+.5);
  vec3 c = mix(vec3(.001,.002,.006),vec3(.024,.043,.125),above);
  float h = d.y-.19*d.x;
  c+=mix(vec3(.003,.031,.58),vec3(.24,.029,.74),d.x*.5+.5)*exp(-47.*sq(h+.43));
  c+=vec3(.031,.37,.69)*exp(-54.*sq(h+.16)-5.9*sq(d.x+.69));
  c+=vec3(.282,.044,.693)*exp(-19.*sq(d.y-.27)-18.*sq(d.x-.84));
  c+=vec3(.36,.77,.94)*exp(-60.*sq(d.y-.84)-12.*sq(d.x+.48));
  vec3 r = d;
  vec2 a = r.xy / max(.06, -r.z);
  vec2 b = vec2(r.z, r.y) / max(.06, abs(r.x));
  vec2 t = r.xz / max(.06,r.y);
  vec2 f = r.xy / max(.06,r.z);
  a.y -= a.x*.29-.008;
  b.y += .31*b.x;
  t.y -= t.x*.45;
  f.x -= f.y*.38;
  if(r.z < 0.) {
    c+=vec3(.019,.085,.467)*box(a-vec2(.2,-.12),vec2(1.43,.094),.09);
    c+=vec3(1.14,3.16,6.)*box(a-vec2(0.,-.032),vec2(1.22,.011),.029);
    c+=vec3(.003,.017,.089)*box(a-vec2(-.12,.51),vec2(2.2,.37),.19);
    c+=vec3(1.8,4.,5.8)*box(a-vec2(-.95,.36),vec2(.10,1.45),.035);
    c+=vec3(.24,1.1,2.4)*box(a-vec2(-.71,.41),vec2(.042,.85),.03);
    c+=vec3(2.15,1.48,4.2)*box(a-vec2(1.16,.22),vec2(.25,1.61),.106);
    c+=vec3(4.,4.,5.)*box(a-vec2(.8,.22),vec2(.023,1.47),.02);
  }
  if(r.y>0.) {
    c+=vec3(5.,7.5,8.)*box(t-vec2(-.38,.25),vec2(.65,.39),.104);
    c+=vec3(.85,1.6,2.4)*box(t-vec2(-.44,-.41),vec2(.72,.083),.067);
    c+=vec3(2.,2.8,5.)*box(t-vec2(1.15,.161),vec2(.051,1.12),.037);
  }else{
    c+=vec3(.046,.145,.69)*exp(-13.*sq(d.y+.9));
    c+=vec3(.052,.13,.31)*exp(-186.*sq(d.y+.86));
    c+=vec3(.24,.26,.63)*exp(-210.*sq(d.y+.942));
  }
  if(r.z>0.) {
    c+=vec3(2.84,4.2,5.)*box(f-vec2(-.43,.51),vec2(.357,.029),.025);
    c+=vec3(.81,1.48,1.95)*box(f-vec2(-.53,.39),vec2(.21,.01),.019);
    c+=vec3(.82,.31,1.19)*box(f-vec2(.68,.16),vec2(.078,.67),.081);
  }
  c+=(r.x>0.?vec3(2.61,1.97,4.1):vec3(1.5,3.4,4.2))*box(b-vec2(.2,.41),vec2(.13,.74),.033);
  c+=vec3(.35,.76,1.91)*box(b-vec2(.48,.44),vec2(.036,.62),.041);
  c+=vec3(1.57,2.6,4.23)*box(b-vec2(-.43,-.29),vec2(.035,.67),.025);
  if (r.x<0.) {
    c += vec3(.34,2.74,4.87)*box(b-vec2(-.23,-.56),vec2(.058,.54),.041);
    c += vec3(.51,1.03,1.4)*box(b-vec2(-.07,-.63),vec2(.02,.64),.02);
  }
  if(r.z<0.) {
    vec2 k=a+vec2(.08,.27);
    k.y+=.093*sin(k.x*2.7+.13);
    c+=vec3(.013,.18,1.24)*box(k,vec2(1.32,.11),.093);
    c+=vec3(.006,.41,1.24)*box(k+vec2(0.,.08),vec2(1.3,.014),.016);
    c+=vec3(.123,1.41,1.81)*box(k+vec2(0.,.12),vec2(1.30,.004),.008);
    c+=vec3(.17,.79,1.48)*box(k+vec2(.18,.21),vec2(1.30,.001),.006);
    c+=vec3(.14,.41,1.22)*box(k+vec2(.21,.17),vec2(1.30,.001),.005);
    c+=vec3(.34,.24,.99)*box(k+vec2(.17,.148),vec2(1.30,.001),.005);
    c+=vec3(.09,.043,.76)*box(k+vec2(.03,-.05),vec2(1.8,.046),.013);
  }

    c += vec3(.6,1.45,2.4)*exp(-154.*sq(1.-dot(d,normalize(vec3(-.74,.44,-.55)))));
    c += vec3(.34,.24,.63)*exp(-108.*sq(1.-dot(d,normalize(vec3(.74,-.36,-.48)))));
    c += vec3(1.36,2.1,4.7)*exp(-96.*sq(d.y+.68*d.x-.045)-11.*sq(d.x+.319)-7.7*sq(d.z-.46));
    float l = r.y-.59*r.x-.47;
    c+=vec3(.027,.31,.77)*exp(-184.*l*l-36.*sq(d.x-.42)-3.*sq(d.z+.31));
    c+=vec3(.33,1.23,1.97)*exp(-635.*sq(l+.092)-43.*sq(d.x-.42)-9.*sq(d.z+.25));
    c+=vec3(.002,.025,.13)*exp(-4.*sq(d.x+.32)-2.*sq(d.z+.66));

  return c;
}


void main(){
  float u=uv.x;
  float v=uv.y;
  vec3 dir = face==0?vec3( 1., -v, -u):
             face==1?vec3(-1., -v,  u):
             face==2?vec3( u,  1.,  v):
             face==3?vec3( u, -1., -v):
             face==4?vec3( u, -v,  1.):vec3(-u,-v,-1.);
  vec3 light=studio(normalize(dir));
  colour=vec4(sqrt(light)*.25,1.);
}
