// On slower displays, use an analytic exit through the parallel planes
// and a local osculating sphere on the curved walls. At rest we always
// trace the original volume and its internal reflections.
vec3 quickGlass(vec3 p,vec3 N,vec3 view,vec3 coat) {
  float c=sat(-dot(N,view));
  float edge=fresnel(c);
  vec3 ray=refract(view,N,1./1.462);
  vec3 d=transpose(turn)*ray;
  float distanceToCap=(.5*stepSize-sign(d.y)*(p.y-slice.x))/max(.001,abs(d.y));
  vec3 cap=turn[1]*sign(d.y);
  bool useCap=distanceToCap<.9 && whole(p+min(distanceToCap,.9)*d)<0.;
  vec3 exitNormal=useCap?cap:normalize(N-2.*ray*dot(N,ray));
  vec3 transmission=refract(ray,-exitNormal,1.462);
  vec3 bounce=reflect(ray,exitNormal);
  float outLight=sat(dot(exitNormal,transmission));
  vec3 scatter=outLight>0.?studio(transmission):studio(bounce)*.52+vec3(.017,.095,.48);
  scatter*=mix(vec3(.59,.78,.96),vec3(.98),1.-smoothstep(.0,.8,distanceToCap));
  return coat*(edge+.12)+scatter*(1.-edge)+
    vec3(.022,.082,.24)*exp(-4.*outLight)+pow(1.-c,4.45)*vec3(.246,.93,1.95);
}
// Polish a bevel on the contour shared by a planar face and the outer wall.
vec3 polish(vec3 normal){
  float lid=local.y-slice.x;
  vec3 plane=vec3(0.,sign(lid),0.);
  if((lid<.0?slice.z:slice.w)<.001)return normal;
  if(slice.y==0.){
    float bevel=1.-smoothstep(.0,.023,.5*stepSize-abs(lid));
    return normalize(normal+plane*bevel*.88);
  }
  float depth=-whole(local);
  if(depth>.019)return normal;
  vec2 h=vec2(.019,0.);
  vec3 slope=normalize(vec3(
    whole(local+h.xyy)-whole(local-h.xyy),
    whole(local+h.yxy)-whole(local-h.yxy),
    whole(local+h.yyx)-whole(local-h.yyx)));
  return normalize(plane+slope*(1.-smoothstep(.0,.019,depth))*.88);
}
vec3 illuminate(vec3 base,vec3 coat,vec3 N,vec3 gaze,int style){
  float alpha=smoothstep(.0,.16,local.y<slice.x?slice.z:slice.w);
  float planar=abs(slice.y);
  float dist=planar>.5 ? max(.0,-whole(local))*1.56 : max(.0,.5*stepSize-abs(local.y-slice.x));
  float incidence=sat(-dot(N,gaze));
  float t=.5+.5*local.x+.18*sin(3.*local.y-.8*clock)+.26*local.y;
  vec3 accent=mix(vec3(.019,1.48,1.86),vec3(.21,.40,2.1),smoothstep(.0,.59,t));
  accent=mix(accent,vec3(.84,.24,1.59),smoothstep(.52,1.19,t));
  if(style==1)accent=mix(accent,vec3(1.,.79,.98),.59);
  if(style==2)accent=mix(accent,vec3(.03,1.5,1.14),.52);
#ifdef NEBULA
  if(style==3)accent=mix(accent,vec3(2.4,.51,.73),.52*smoothstep(-.16,.93,local.y));
#endif
  // A travelling highlight follows each new glass edge.
  float sweep=pow(max(0.,cos(atan(local.z,local.x)+2.5*slice.x-.92*clock)),18.);
  float hot=exp(-dist*156.);
  float halo=exp(-dist*32.);
  vec3 shine=(.26+accent)*hot*(.7+3.4*sweep)+accent*halo*(.32+.94*sweep);
  if(planar>.5) {
    float depth=max(.0,-whole(local));
    float echo=exp(-sq((depth-.027)*420.))+.38*exp(-sq((depth-.039)*510.));
    float ring=pow(1.-incidence,2.);
    vec3 caustic=(.054+.40*ring)*accent+.35*coat;
    caustic+=accent*(.29+.48*sweep)*echo;
    if(style==0)base=.33*base+caustic;
    if(style==1)base=.57*base+.31*caustic;
    if(style==2)base=.6*base+.18*caustic;
  }
  return mix(base,base*(style==0?.79:style==1?.73:.94)+shine*(style==1?.74:1.),alpha);
}
