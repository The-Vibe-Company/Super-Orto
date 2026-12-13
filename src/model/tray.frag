// Orthographic studio light, a thin tinted wall with a rolled luminous rim.
varying float vRim;
varying vec3 vNormal;
varying vec3 vLocal;
uniform float proximity;

float strip(vec3 r,vec3 axis,float width){
  float d=dot(r,normalize(axis));
  return exp(-d*d/(width*width));
}
float lamp(vec3 r,vec3 axis,float sharpness){
  return pow(max(0.,dot(r,normalize(axis))),sharpness);
}
void main(){
  if(vRim<0.)discard;
  vec3 n=normalize(vNormal);
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  float edge=pow(1.-abs(n.z),2.35);
  float fresnel=.042+.958*edge;
  float bead=1.-smoothstep(.15,.43,vRim);
  float sharp=1.-smoothstep(.055,.16,abs(vRim-.17));
  float tubes=strip(r,vec3(.36,.92,-.13),.082)*smoothstep(-.4,.15,r.z)
        +strip(r,vec3(.97,.28,-.35),.039)*smoothstep(-.6,.24,r.y)
        +strip(r,vec3(-.72,.38,.31),.019)*smoothstep(-.73,.14,r.y);
  float sun=lamp(r,vec3(-.65,.42,.49),13.)+.95*lamp(r,vec3(.33,.86,.27),27.)
            +.8*lamp(r,vec3(.74,-.45,.46),54.);
  float light=clamp(sun+.87*tubes,0.,1.);
  float twinkle=sin(.7*vLocal.z+1.6*vLocal.y)*.5+.5;
  float shadow=smoothstep(.22,.91,-r.y);
  vec3 deep=vec3(.07,.28,.7);
  vec3 aquamarine=vec3(.38,.83,1.);
  vec3 sky=mix(vec3(.27,.64,.98),vec3(.72,.94,1.),smoothstep(-.2,.88,r.y));
  vec3 paint=mix(sky,deep,.28+.66*shadow);
  paint=mix(paint,deep,edge*.76);
  paint=mix(paint,aquamarine,.20*twinkle);
  paint=mix(paint,vec3(.91,.995,1.),light);
  paint=mix(paint,mix(deep,vec3(.82,.99,1.),sharp),bead*.86);
  paint+=vec3(.04,.13,.31)*smoothstep(.3,.93,fresnel);
  float opacity=mix(.255,.105,proximity)+fresnel*.69+shadow*.17+bead*.49+light*.61;
  if(!gl_FrontFacing)opacity*=.72;
  gl_FragColor=vec4(paint,clamp(opacity,0.,.97));
}
