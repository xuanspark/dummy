import model from '../../assets/arm.js'
import { Box3 } from 'three/src/math/Box3.js'
import { Matrix4 } from 'three/src/math/Matrix4.js'
import { Vector3 } from 'three/src/math/Vector3.js'
import { fixedProjection, orbitView, fitCloseUp } from './Orbit.js'

const palette = [0xc8d9e7, 0x263e54, 0x347aab, 0x7892a8]
const radians = Math.PI / 180
const translate = (x, y, z) => new Matrix4().makeTranslation(x, y, z)

// 绕装配体坐标下的轴心逐级累乘，腕部轴心保留在网格局部坐标系中。
export function transforms([j1, j2, j3, j4, j5, j6, opening]) {
  const chain = [new Matrix4()]
  function turn(axis, degrees, x, y, z) {
    chain.push(chain.at(-1).clone().multiply(translate(x, y, z))
      .multiply(new Matrix4().makeRotationAxis(axis, degrees * radians))
      .multiply(translate(-x, -y, -z)))
  }
  const x = new Vector3(1, 0, 0)
  const y = new Vector3(0, 1, 0)
  turn(new Vector3(0, 0, 1), j1, 0, 35, 0)
  turn(x, j2, 0, 0, 110)
  // 网格从折叠位（J3=180°）预转了正 90°，先抵消预转，再按关节增量展开。
  const elbowFromRest = j3 - 180
  turn(x, elbowFromRest - 90, 0, 0, 256)
  turn(y, j4, -0.7, 0, 204)
  // 肩、肘、腕俯仰共用同向局部轴，输入已经是逻辑关节角。
  turn(x, j5, 0, 115, 204)
  turn(y, j6, -0.7, 0, 204)
  for (const side of [1, -1]) {
    chain.push(chain[6].clone().multiply(translate(0, 0, side * opening * 0.2399)))
  }
  return chain
}

function programFor(gl) {
  const program = gl.createProgram()
  function add(type, code) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  add(gl.VERTEX_SHADER, `#version 300 es
    layout(location=0) in vec3 position;
    uniform mat4 modelView;
    uniform mat4 projection;
    out vec3 point;
    void main() {
      point = (modelView * vec4(position / 50.0, 1.0)).xyz;
      gl_Position = projection * vec4(point, 1.0);
    }`)
  add(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec3 point;
    uniform vec3 tint;
    out vec4 color;
    void main() {
      vec3 n = normalize(cross(dFdx(point), dFdy(point)));
      float light = max(0.0, dot(n, normalize(vec3(-0.45, 0.85, 0.7))));
      float shine = pow(max(dot(n, normalize(vec3(-0.3, 0.5, 1.0))), 0.0), 28.0);
      color = vec4(tint * (0.62 + 0.57 * light) + 0.17 * shine, 1.0);
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  return program
}

export async function createViewer(canvas) {
  const { parts, data } = model
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  const raw = await new Response(stream).arrayBuffer()
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) throw Error('当前窗口不支持 WebGL 2')
  const program = programFor(gl)
  gl.useProgram(program)
  const modelView = gl.getUniformLocation(program, 'modelView')
  const projection = gl.getUniformLocation(program, 'projection')
  const tint = gl.getUniformLocation(program, 'tint')
  const buffer = gl.createBuffer()
  const indices = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, raw, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.enable(gl.DEPTH_TEST)
  let offset = 0
  const meshes = parts.map(([group, color, count, size]) => {
    const start = offset
    const faces = start + count * 6
    offset = faces + size * 2
    const rgb = [16, 8, 0].map(shift => ((palette[color] >> shift) & 255) / 255)
    // 只在载入时扫描顶点，运动时只需变换各部件的包围盒。
    const box = new Box3().setFromArray(new Int16Array(raw, start, count * 3))
    box.min.multiplyScalar(0.02)
    box.max.multiplyScalar(0.02)
    return { group, rgb, start, faces, size, box }
  })
  let scale = 1
  let lastFrame = 0
  function render(pose, yaw, pitch, zoom = 1, closeUp = false, locked = true) {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio))
    const width = Math.round(rect.width * ratio)
    const height = Math.round(rect.height * ratio)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
      gl.viewport(0, 0, width, height)
    }
    const view = orbitView(yaw, pitch, closeUp)
    const matrices = transforms(pose).map(m => m.premultiply(view))
    const ortho = fixedProjection(rect.width / rect.height, pitch, zoom, closeUp)
    const now = performance.now()
    const fit = closeUp && locked
      ? fitCloseUp(ortho, matrices, meshes, scale, Math.min(50, now - lastFrame))
      : { scale: 1, pending: false }
    scale = fit.scale
    lastFrame = now
    gl.uniformMatrix4fv(projection, false, ortho.elements)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    for (const mesh of meshes) {
      if (mesh.group >= 7 && pose[6] == null) continue
      gl.uniformMatrix4fv(modelView, false, matrices[mesh.group].elements)
      gl.uniform3fv(tint, mesh.rgb)
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, 0, mesh.start)
      gl.drawElements(gl.TRIANGLES, mesh.size, gl.UNSIGNED_SHORT, mesh.faces)
    }
    return fit.pending
  }
  return {
    render,
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteBuffer(indices)
      gl.deleteProgram(program)
    },
  }
}
