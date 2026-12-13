// Device geometry, moving screen textures and the same illustrative arch as the viewer.
// Stage coordinates are expressed in pixels on the focal plane of the camera.
import * as T from 'three'
import { illustration } from '../../src/model/arcade.ts'

const vertexShader = `
varying vec2 vUV;
varying vec3 vNormal;
varying vec3 vView;
void main(){
 vUV=uv;
 vNormal=normalMatrix*normal;
 vec4 pos=modelViewMatrix*vec4(position,1.);
 vView=-pos.xyz;
 gl_Position=projectionMatrix*pos;
}`
function roundPlate(w, h, r) {
  const s = new T.Shape()
  const x = w / 2 - r,
    y = h / 2 - r
  s.moveTo(-x, -h / 2)
  s.lineTo(x, -h / 2)
  s.absarc(x, -y, r, -Math.PI / 2, 0, false)
  s.lineTo(w / 2, y)
  s.absarc(x, y, r, 0, Math.PI / 2, false)
  s.lineTo(-x, h / 2)
  s.absarc(-x, y, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-w / 2, -y)
  s.absarc(-x, -y, r, Math.PI, 1.5 * Math.PI, false)
  s.closePath()
  return s
}
const fragmentShader = `
varying vec2 vUV;
varying vec3 vNormal;
varying vec3 vView;
uniform sampler2D screenA;
uniform sampler2D screenB;
uniform float wipe;
uniform float bright;
uniform vec2 size;
uniform float radius;
uniform vec2 cursor;
uniform float touch;
uniform float graph;
void main(){
 vec2 uv=vUV;
 vec2 p=abs((uv-.5)*size)-size*.5+radius;
 float d=length(max(p,0.))+min(max(p.x,p.y),0.)-radius;
 if(d>.15)discard;
 vec2 a=uv,b=uv;
 a.x+=wipe;
 b.x+=wipe-1.;
 if(graph>=0.&&b.x>.226&&b.x<.69&&b.y>.245&&b.y<.432){
   float grow=smoothstep(.71*b.x-.16,.52+.71*b.x,graph);
   if(uv.y>.245+.187*grow){gl_FragColor=vec4(1.,1.,1.,1.);return;}
   b.y=.245+(b.y-.245)/max(.001,grow);
 }
 vec3 image=a.x<1.? texture2D(screenA,a).rgb : texture2D(screenB,b).rgb;
 float gleam=.5+.5*dot(normalize(vView),normalize(vNormal));
 float stripe=uv.x+uv.y*.43-1.6*bright;
 image+=vec3(.86,.95,1.)*exp(-16.*stripe*stripe)*.099;
 image+=vec3(.32,.43,.80)*(.29-.29*gleam);
 float x=length((uv-cursor)*size);
 float tap=sin(touch*3.141592);
 image=mix(image,vec3(.83,.94,1.),tap*exp(-.00048*x*x)*.48);
 float ripple=abs(x-10.-touch*56.);
 image+=tap*exp(-.041*ripple*ripple)*vec3(.54,.87,1.);
 gl_FragColor=vec4(image,1.);
}`
const metalShader = `
varying vec3 vNormal;
varying vec3 vView;
varying vec2 vUV;
void main(){
 vec3 n=normalize(vNormal);
 vec3 d=reflect(-normalize(vView),n);
 float a=sin(dot(d,vec3(13.71,-4.,11.)));
 float b=cos(dot(d,vec3(-7.,9.,14.)));
 float q=clamp(.65+.13*d.y+.31*a+.29*b,.03,1.);
 vec3 col=mix(vec3(.047,.096,.21),vec3(.85,.92,1.),q*q)+.045;
 col+=pow(max(0.,dot(d,normalize(vec3(.2,.8,.55)))),16.)*vec3(.77,.85,1.);
 col+=pow(max(0.,dot(d,normalize(vec3(-.57,.14,.53)))),32.)*.67;
 gl_FragColor=vec4(col,1.);
}`
function device(w, h, r, frame) {
  const group = new T.Group()
  const metal = new T.ShaderMaterial({ vertexShader, fragmentShader: metalShader })
  const black = new T.MeshBasicMaterial({ color: '#0b1021' })
  const rim = frame + 3.1
  const base = new T.Mesh(
    new T.ExtrudeGeometry(roundPlate(w + 2 * rim, h + 2 * rim, r + rim), {
      depth: 8,
      curveSegments: 26,
      steps: 1,
      bevelSegments: 14,
      bevelThickness: 4.7,
      bevelSize: 5,
    }),
    metal,
  )
  base.position.z = -14
  const glass = new T.Mesh(
    new T.ExtrudeGeometry(roundPlate(w + 2 * frame, h + 2 * frame, r + frame), {
      depth: 1.75,
      curveSegments: 26,
      steps: 1,
      bevelSegments: 3,
      bevelThickness: 0.45,
      bevelSize: 0.6,
    }),
    black,
  )
  glass.position.z = -2.64
  const uniforms = {
    screenA: { value: null },
    screenB: { value: null },
    wipe: { value: 0 },
    bright: { value: 2 },
    size: { value: new T.Vector2(w, h) },
    radius: { value: r },
    cursor: { value: new T.Vector2(0.5, 0.5) },
    touch: { value: 0 },
    graph: { value: -1 },
  }
  const screen = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms }),
  )
  group.add(base, glass, screen)
  return { group, uniforms, span: w + 2 * (rim + 5) }
}
function model() {
  const group = new T.Group()
  const arch = illustration()
  const wire = arch.clone()
  const fillPlane = new T.Plane(new T.Vector3(-1, 0, 0), 0)
  const ghostPlane = new T.Plane(new T.Vector3(1, 0, 0), 0)
  for (const tooth of arch.children) {
    tooth.material.clippingPlanes = [fillPlane]
    if (!tooth.userData.tooth) {
      tooth.material.vertexColors = false
      tooth.material.color.set('#dab59a')
    }
  }
  for (const tooth of wire.children) {
    tooth.material = new T.MeshBasicMaterial({
      color: tooth.userData.tooth ? '#9ae8ff' : '#3477f7',
      wireframe: true,
      transparent: true,
      opacity: 0.65,
      clippingPlanes: [ghostPlane],
    })
  }
  const mesh = new T.Group()
  mesh.add(arch, wire)
  mesh.scale.set(1, -1, 1)
  mesh.position.y = 1
  group.add(mesh)
  return { group, fillPlane, ghostPlane, wire, arch }
}
export function cameraKit(width, height, ratio, images) {
  const distance = 2750
  const camera = new T.PerspectiveCamera(
    (2 * Math.atan(height / (2 * distance)) * 180) / Math.PI,
    width / height,
    10,
    7500,
  )
  camera.position.z = distance
  const render = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  render.setClearColor(0, 0)
  render.setPixelRatio(ratio)
  render.setSize(width, height, false)
  render.localClippingEnabled = true
  const textures = new Map()
  function texture(id) {
    if (!textures.has(id)) {
      const tex = new T.Texture(images.get(id))
      tex.anisotropy = Math.min(4, render.capabilities.getMaxAnisotropy())
      tex.needsUpdate = true
      textures.set(id, tex)
    }
    return textures.get(id)
  }
  const scene = new T.Scene()
  const tablet = device(1440, 960, 39, 20),
    phone = device(393, 852, 49, 10)
  const dentistry = model()
  const sun = new T.DirectionalLight('#fff8eb', 2.03)
  const edge = new T.DirectionalLight('#c2ebff', 2.5)
  const fill = new T.DirectionalLight('#ffe9da', 1.25)
  sun.position.set(-5, -6, 9)
  edge.position.set(6, -6, -6)
  fill.position.set(5, 9, 7)
  scene.add(
    tablet.group,
    phone.group,
    dentistry.group,
    new T.HemisphereLight('#f0f7ff', '#b3bfdc', 1.44),
    sun,
    edge,
    fill,
  )
  function place(group, { x, y, scale, ax, ay, az, z = 0 }) {
    group.visible = true
    const depth = 1 - z / distance
    group.position.set((x - width / 2) * depth, (height / 2 - y) * depth, z)
    group.rotation.set(ax, ay, az, 'ZXY')
    group.scale.setScalar(scale * depth)
  }
  function start() {
    for (const obj of [tablet, phone, dentistry]) obj.group.visible = false
  }
  return {
    device({
      id,
      other = id,
      swap = 0,
      shine = 2,
      cursor = [0, 0],
      touch = 0,
      graph = -1,
      w,
      mobile = false,
      ...pose
    }) {
      const machine = mobile ? phone : tablet
      const u = machine.uniforms
      u.screenA.value = texture(id)
      u.screenB.value = texture(other)
      u.wipe.value = swap
      u.bright.value = shine
      u.cursor.value.set(cursor[0], 1 - cursor[1])
      u.touch.value = touch
      u.graph.value = graph
      place(machine.group, { ...pose, scale: w / machine.span })
    },
    arch({ w, scan, ...pose }) {
      const boundary = pose.x - width / 2 + w * (scan - 0.5) * 1.58
      const { group, fillPlane, ghostPlane, arch, wire } = dentistry
      fillPlane.constant = boundary
      ghostPlane.constant = -boundary
      arch.visible = scan > 0
      wire.visible = scan < 1
      place(group, { ...pose, scale: w / 63 })
    },
    paint(ctx) {
      render.render(scene, camera)
      ctx.drawImage(render.domElement, 0, 0, width, height)
      start()
    },
    start,
  }
}
