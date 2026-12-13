varying vec3 light;
varying float edge;
varying float sharp;
void main(){
#ifdef STARDUST
 vec2 p=abs(gl_PointCoord*2.-1.);
 float q=dot(p,p);
 float value=exp(-q*6.);
 float crosshair=exp(-min(p.x,p.y)*25.)*exp(-q*3.);
 value+=sharp*(crosshair+.47*exp(-q*3.));
#else
 float q=edge*edge;
 float value=.093*exp(-q*4.7)+.77*exp(-q*172.);
#endif
 vec3 rgb=light*value;
 gl_FragColor=vec4(rgb,dot(rgb,vec3(.09,.24,.14)));
}
