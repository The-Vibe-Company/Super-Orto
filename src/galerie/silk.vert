uniform vec2 viewport,tilt;
uniform float time,turn,radius;
varying vec3 light;
varying float edge;
varying float sharp;

float hash(float n){return fract(sin(n*43.3+.14)*1432.282);}
void main(){
  float track=step(1.5,position.z);
  float lane=position.z-track*4.;
  float t=position.x;
  float seed=hash(lane*13.4+track*92.);
  float phase=sin(turn+track)*.44;
  float wave=t*3.47+phase+time*.143;
  float angle=wave+lane*.924+track*2.35;
  float flare=.5+.5*cos(wave*1.72-.88);
  float breadth=radius*mix(.24,.14,track)*(.68+flare*.56);
  // A pair of light bundles twists through the depth of the stage. Both
  // the lateral spread and focal distance vary with the spin of the ring.
  float z=radius*(.21*cos(wave*1.174)+.31*sin(angle)+.12*sin(turn));
  float x=.5*viewport.x*t+z*(.09+tilt.x*.57);
  float y=radius*(-.87+t*t*.85+(.28-.57*track)*t+.086*cos(wave)+.08*tilt.y);
  y+=breadth*(lane*.51+cos(angle)) + .19*z*tilt.y;
  y+=track*radius*(.39-.68*cos(t*2.97+.19+phase));
  float scale=1./(1.-z/(radius*4.8));
  vec2 p=vec2(0.,.048)+2.*vec2(x,y)*scale/viewport;
  float arc=1.-abs(lane);
  float thread=step(.992,arc);
  float hue=clamp(.5+.32*sin(angle*1.12-.43)+.19*lane+.1*track,0.,1.);
  vec3 ice=vec3(.11,.83,1.);
  vec3 violet=vec3(.56,.27,1.);
  vec3 col=mix(ice,violet,hue);
  float wavefront=pow(.5+.5*cos(5.18*t+time*.68+turn*2.0+1.6*track),40.);
  float intensity=(.315+.7*seed)*(.45+.55*arc);
  float fall=1.-smoothstep(.698,.998,abs(p.y));
  edge=position.y;
  sharp=0.;
#ifdef STARDUST
  // Scatter fine flecks along and at a distance from the optical paths.
  float i=float(gl_VertexID);
  float a=hash(i+145.);
  float b=hash(i+231.);
  float c=hash(i+47.);
  float d=hash(i+71.);
  float twinkle=.5+.5*sin(time*(.75+2.2*b)+i*10.);
  p.y+=(a-.5)*(.16+.48*c*c);
  p.y+=.072*cos(wave+37.*c+time*.311);
  p.x+=.028*sin(angle+c*69.+time*.225);
  sharp=step(.975,d);
  float pulse=pow(twinkle,7.);
  float size=(1.68+3.26*c+sharp*17.*pulse)*clamp(radius*.0041,.75,1.52);
  light=mix(col,vec3(.8,.95,1.),.19+sharp*.74);
  light*=fall*(.04+twinkle*.32+sharp*.67)*(.26+.83*b)*(.41+.77*intensity);
  gl_PointSize=size;
#else
  float px=clamp(radius*.0045,1.05,1.62);
  float stroke=px*mix(.87,1.4,thread)*(.7+.5*seed);
  p.y+=position.y*stroke*17./viewport.y;
  float gloss=.65+.4*wavefront+.25*sin(wave*2.43+lane*1.13+time*.3);
  light=mix(col,vec3(.78,1.,1.),thread*(.31+.52*wavefront));
  light*=fall*(intensity*.39+.47*thread)*gloss*mix(1.,.61,track);
#endif
  gl_Position=vec4(p,.0,1.);
}
