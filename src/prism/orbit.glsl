// Gas and individual stars are bound to the same tilted plane in object
// space. Align the spiral with the crown in the original viewing pose.
mat3 axis(float t) {
  float s=sin(t), c=cos(t);
  return mat3(c,s,0., -s,c,0.,0.,0.,1.);
}

mat3 galaxyBasis(float spin){
  const mat3 base=mat3(.8649241,-.3861630,.3206002,.2855729,.9039328,.3183610,-.4127402,-.1838034,.8921109);
  const float h=.56;
  float v=sqrt(1.-h*h);
  mat3 tilt=mat3(1.,0.,0.,0.,h,-v,0.,v,h);
  return axis(spin)*tilt*axis(-.29)*base;
}
