#version 300 es
precision highp float;
uniform mat3 turn;
uniform float edge;
uniform float zoom;
uniform float clock;
out float brightness;

void main() {
  vec3 p;
  vec3 normal;
  vec3 key;
  float radius;
  // Positions and normals sampled on the original sculpted mesh.
  if(gl_VertexID==0){
    p=vec3(-.729,.938,.737);
    normal=vec3(-.501,.383,.776);
    key=vec3(-.644,.397,.654);
    radius=.185;
  } else if(gl_VertexID==1){
    p=vec3(.703,1.188,.521);
    normal=vec3(.272,.916,.296);
    key=vec3(.374,.668,.643);
    radius=.089;
  }else if(gl_VertexID==2){
    p=vec3(.536,-.458,.56);
    normal=vec3(.324,-.385,.865);
    key=vec3(-.187,-.631,.753);
    radius=.114;
  }else{
    p=vec3(-.495,-.262,.718);
    normal=vec3(-.149,-.209,.967);
    key=vec3(-.588,-.309,.748);
    radius=.071;
  }
  vec3 world=turn*p;
  float shine=pow(max(0.,dot(normalize(turn*normal),normalize(key))),57.);
  brightness = shine * (.73+.27*cos(clock*2.7+float(gl_VertexID)*4.51));
  gl_Position=vec4(world.xy*zoom*3.93,-world.z,6.8-world.z);
  gl_PointSize=edge*radius;
}
