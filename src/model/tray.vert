attribute float rim;
varying float vRim;
varying vec3 vNormal;
varying vec3 vLocal;
void main(){
  vRim=rim;
  vLocal=position;
  vNormal=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);
}
