uniform vec2 centre;
uniform vec2 radius;
varying vec2 point;

void main(){
  point=position.xy*1.22;
  gl_Position=vec4(centre+point*radius,0.,1.);
}
