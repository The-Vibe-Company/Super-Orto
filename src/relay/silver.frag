#version 300 es
precision highp float;
in vec3 local,normal,eye;
flat in int surface;
out vec4 colour;

float band(float x, float width, float feather) {
  return 1.-smoothstep(width-feather,width+feather,abs(x));
}
vec3 environment(vec3 r) {
  float h=r.y+.12*r.z+.15*r.x;
  vec3 sky=mix(vec3(.4,.60,.87),vec3(.99,.97,.94),smoothstep(-.8,-.1,h));
  vec3 studio=mix(sky, vec3(.16,.18,.27), smoothstep(-.10,.01,h));
  studio=mix(studio,vec3(.97,.82,.67),smoothstep(.15,.55,h));
  float v=r.x+.34*r.z-.07*h;
  studio*=1.-.78*band(v-.36,.16,.03);
  studio+=vec3(.86,1.,1.22)*band(v+.49,.18,.08);
  studio+=vec3(1.,.96,.89)*band(h+.38,.16,.08);
  studio+=vec3(1.12,1.,.95)*band(h-.135,.054,.018);
  studio+=vec3(.9,.91,1.)*band(h-.025,.014,.008);
  return studio;
}
float smile(vec2 uv, float radius) {
  return uv.y>=0. ? abs(length(uv)-radius) : length(vec2(abs(uv.x)-radius,uv.y));
}
void main() {
  vec3 n=normalize(normal),v=normalize(eye),r=reflect(-v,n);
  float edge=pow(1.-clamp(dot(n,v),0.,1.),4.);
  vec3 env=environment(r);
  float grain=fract(52.982*fract(dot(vec2(.06711056,.00583715),gl_FragCoord.xy)))-.5;
  float sun=pow(max(0.,dot(r,normalize(vec3(-.55,-.56,.74)))),80.);
  float flood=dot(n,normalize(vec3(-.4,-1.,.42)))*.5+.5;
  vec3 metal=env*.78+vec3(.16,.17,.19)*flood+.075+grain*.035+sun*.78;
  vec3 c=metal;
  if(surface==0) {
    // Thin resin inlays visible only on the straight portions of the frame.
    float joint=max(step(136.1,abs(local.x))*band(abs(local.y)-191.,2.55,.65),
                    step(268.1,abs(local.y))*band(abs(local.x)-82.,2.55,.65));
    c=mix(c,c*.5+vec3(.24,.23,.22),joint);
  } else if(surface==1) {
    c=vec3(.032,.039,.061)+env*(.038+.13*edge);
  } else if(surface==2) {
    c=vec3(.026,.034,.054)+env*(.058+edge*.55)+sun*.5;
  } else if(surface==3) {
    vec2 p=local.xy;
    float val=clamp(.61+.0017*p.y-.0013*p.x+.12*r.x+.18*r.y,0.,1.);
    c=mix(vec3(.38,.75,.98),vec3(.02,.13,.61),smoothstep(.15,.83,val));
    float flare=band(val-.22,.052,.05);
    c+=vec3(.16,.12,.08)*flare;
    c=c*(.81+flood*.17)+env*(.045+.53*edge)+sun*.19+grain*.021;
    // Cast the soft contact shadow of the two lenses onto the coloured glass.
    float d=min(length(p-vec2(88.,-213.)),length(p-vec2(40.,-162.)));
    c*=1.-(.26*(1.-smoothstep(26.,38.,d)));
    float mark=min(smile(p+vec2(0.,12.),32.),smile(p+vec2(0.,17.),16.));
    float aa=clamp(fwidth(mark),.45,3.);
    c=mix(c,metal*.51+.49,1.-smoothstep(4.5-aa,4.5+aa,mark));
  } else if(surface==4) {
    c=.3*metal+vec3(.05,.07,.17);
  } else if(surface==5) {
    vec2 p=local.xy-(local.y< -192.?vec2(86.,-217.):vec2(38.,-166.));
    vec2 q=p/23.;
    vec3 coated=environment(normalize(r+vec3(q*.84,0.)));
    c=vec3(.014,.023,.052)+coated*vec3(.046,.089,.16);
    c+=vec3(.22,.2,.4)*band(length(q)-.86,.015,.021);
    c+=vec3(.18,.67,.91)*pow(max(0.,1.-length(q+r.xy*.39-vec2(.26,-.31))),8.);
    c+=vec3(.33,.09,.46)*pow(max(0.,1.-length(q-r.xy*.3+vec2(.2,-.25))),7.);
  } else {
    c=vec3(1.,.93,.77)+.035*sin(length(local.xy-vec2(37.,-222.))*4.3);
  }
  colour=vec4(c,1.);
}
