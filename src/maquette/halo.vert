#version 300 es
precision highp float;
uniform vec3 rightAxis,upAxis,look,focus;
uniform float timeOfDay,cutaway;
uniform vec2 scale;
out vec3 tint;
out vec2 uv;
// Radial halos for the opals and miniature LEDs. The depth test keeps them
// behind any furniture that crosses the sight line when the viewer turns.
const vec4 sources[8]=vec4[8](
 vec4(-3.68,2.553,2.54,.56),vec4(-3.012,2.322,2.5,.733),vec4(-2.33,2.642,2.47,.5),
 vec4(-5.09,2.018,2.036,1.),vec4(-2.819,2.31,-1.858,.825),
 vec4(2.633,1.315,-3.18,.66),vec4(3.836,1.547,-3.199,.882),vec4(2.763,1.358,.542,.91)
);
void main(){
 int i=gl_InstanceID;
 vec4 light=sources[i];
 uv=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
 vec3 p=light.xyz-focus;
 vec2 center=vec2(dot(p,rightAxis),dot(p,upAxis));
 float d=i<3?light.w*.367:i==4?.128:.088;
 gl_Position=vec4((center+light.w*uv)*scale,-(dot(p,look)+d)*.042,1.);
 tint=i<3?vec3(.67,.415,.148):i==5?vec3(.49,.186,.018):vec3(.092,.236,.405);
 if(i<3||i==7)tint*=1.-smoothstep(.0,.28,cutaway);
 tint*=.023+.9*timeOfDay;
}
