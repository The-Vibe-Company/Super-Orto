#ifdef USE_COLOR
attribute float contact;
#endif
varying float lightLevel;
varying vec3 perpendicular;
varying vec3 shade;
varying vec3 point;
void main(){
  perpendicular=normalMatrix*normal;
  #ifdef USE_COLOR
    shade=color;
    lightLevel=contact;
  #else
    shade=vec3(1.);
    lightLevel=1.;
  #endif
  point=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
