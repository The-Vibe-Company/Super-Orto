varying vec3 inward;
varying vec3 tint;
void main(){
  inward=normalMatrix*normal;
  #ifdef USE_COLOR
  tint=color;
  #else
  tint=vec3(1.);
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
