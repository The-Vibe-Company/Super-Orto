attribute vec3 smile;
attribute vec3 ns;
uniform float phase,seconds,px;
varying vec3 glow;
void main(){
  float i=float(gl_VertexID);
  float seed=fract(i*.618034);
  float f=smoothstep(.22*seed,.78+.22*seed,phase);
  float rise=sin(f*3.141592);
  vec3 p=mix(position,smile,f)*(.84-.08*f);
  vec3 n=normalMatrix*mix(normal,ns,f);
  float arc=6.283185*seed+rise*2.;
  p+=rise*vec3(.39*cos(arc),.79*sin(2.*arc+seed),.45*sin(arc));
  float edge=pow(1.-clamp(abs(n.z),0.,1.),2.);
  float twinkle=pow(max(0.,cos(i*.571+seconds*.85)),33.);
  vec3 shade=mix(vec3(.029,.31,.89),vec3(.46,.19,1.),smoothstep(-1.,1.,p.x));
  shade=mix(shade,vec3(.27,.98,1.),edge);
  glow=shade*(.081+.27*max(0.,n.z)+edge*.67)+twinkle*.102;
  float flare=step(.994,seed);
  glow+=flare*.56*twinkle;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  gl_PointSize=clamp((1.+seed*.8+flare*2.7*twinkle)*px/390.,1.,10.);
  glow*=min(1.,pow(px/430.,1.4));
}
