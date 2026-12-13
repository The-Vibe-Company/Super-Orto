uniform sampler3D spaceCloud;
// #include orbit
vec3 sky(vec3 p,vec3 n,vec3 ray,vec3 coat) {
  float incidence=sat(-dot(ray,n));
  float rim=1.-incidence;
  float f=fresnel(incidence);
  vec3 dir=refract(ray,n,.967);
  // Find the exit, including a cut plane when the layers are open.
  float limit=economy?.082:.013;
#ifdef LAMELLES
  if(economy) {
    // Limit a curved-wall estimate by the first exposed plane. Use the signed
    // distance at the predicted midpoint to shorten the ray near a root.
    float gap = dir.y > .0 ? slice.w : slice.z;
    float cap = (.5*stepSize - sign(dir.y)*(p.y - slice.x))/max(.001,abs(dir.y));
    limit = min(1.45*sat(-dot(dir,n)), gap>.001 ? max(0.,cap) : 1.56);
    float mid = whole(p+.5*dir*limit);
    limit = max(.01, limit - max(.0,mid+.025)*1.8);
  } else
#endif
  for(int j=0;j<20;j++){
    if(economy&&j>6)break;
    float q=-field(p+limit*dir);
    if(q<.001)break;
    limit+=max(.001,q*(economy?1.18:.974));
  }
  vec3 exitPoint=p+limit*dir;
  vec3 exitNormal=economy?-n:gradient(exitPoint);
  vec3 behind=studio(turn*reflect(dir,exitNormal));
  float caustic=fifth(1.-sat(dot(dir,exitNormal)));
  vec3 body=vec3(.002,.003,.021) + vec3(.023,.011,.217)*pow(rim,2.52);
  body+=vec3(.016,.052,.228)*exp(-28.*sq(p.y-.05+.22*p.x+.17*sin(4.*p.z)));
  body+=behind*(economy?.006:.008+.026*caustic);
  float comet=p.x+p.y*.26+.15*cos(3.21*p.y+.4*clock)-.29;
  float wick=exp(-134.*sq(comet));
  body+=vec3(.086,.172,.31)*wick*sat(-p.y);
  body+=vec3(.036,.16,.28)*exp(-62.*sq(p.x+.42-.12*cos(.28*clock-3.*p.y)))*sat(-p.y);
  mat3 orient=galaxyBasis(.11*clock-.25);
  vec3 zone=orient*(p-vec3(.005,.286,.018));
  vec3 d=orient*dir;
  // Restrict front-to-back integration to the thin slab containing the disk.
  float lower=(-.32-zone.z)/(abs(d.z)<.0001?.0001:d.z);
  float upper=(.32-zone.z)/(abs(d.z)<.0001?.0001:d.z);
  float start=max(0.,min(lower,upper)), stop=min(limit,max(lower,upper));
  vec3 gas=vec3(0.);
  if(stop>start){
#ifdef LAMELLES
    const int steps=5;
#else
    const int steps=7;
#endif
    float stepLen=(stop-start)/(economy?float(steps):36.);
    vec3 rate=vec3(.5,.5,1.5625);
    vec3 pos=(zone+d*(start+.5*stepLen))*rate+.5;
    float absorb=1.;
    for(int s=0;s<36;s++) {
      if(economy&&s==steps)break;
      vec4 f1=textureLod(spaceCloud,pos,0.);
      // RGB is square-root encoded. Alpha holds density in the dust lanes.
      gas+=f1.rgb*f1.rgb*absorb;
      absorb*=max(0.,1.-f1.a*(12.7*stepLen));
      pos+=d*stepLen*rate;
    }
    gas*=stepLen*31.;
  }
  vec3 tint=mix(vec3(.071,.475,2.4),vec3(2.07,.15,.604),sat(.51+.29*p.x+.67*p.y));
  vec3 hot=mix(vec3(.057,1.86,2.47),vec3(2.66,1.03,.22),sat(.07+p.y+.21*p.z));
  vec3 band=tint*pow(rim,2.19)*.73+hot*pow(rim,5.1);
  return body+(1.-f)*gas+band+
        (vec3(.63,.34,.41)*tint+vec3(.55,.66,.28))*coat*(.096+f*.62);
}
