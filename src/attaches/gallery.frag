varying vec3 inward;
varying vec3 tint;
uniform sampler2D finish;
uniform vec3 diffuse;
uniform vec3 emissive;
void main(){
  vec3 n=normalize(inward);
  if(n.z<0.) n=-n;
  vec2 texel=1./vec2(textureSize(finish,0));
  vec4 light=texture2D(finish,.5+.5*n.xy*(1.-texel))*2.;
  vec3 energy=light.rgb*tint*diffuse+light.a+emissive;
  vec3 compressed=1.-.29*exp((.71-energy)/.29);
  vec3 colour=mix(energy,compressed,step(vec3(.71),energy));
  gl_FragColor=vec4(colour,1.);
  #include <colorspace_fragment>
}
