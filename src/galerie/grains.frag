varying vec3 glow;
void main(){
  vec2 uv=gl_PointCoord*2.-1.;
  float halo=exp(-dot(uv,uv)*2.34);
  gl_FragColor=vec4(glow,halo);
}
