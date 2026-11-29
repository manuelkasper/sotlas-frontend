// SLF snow-depth overlay, rendered the same way as the White Risk snow-depth map.
// The encoded image stores snow depth in R, partial coverage in G and data
// presence in B. R is looked up in the SLF color scale, then multiplied over
// the basemap so hillshade stays visible. Partial cover gets a dot grid.

const ENCODED_URL = 'https://snow-maps-hs.slf.ch/public/hs/map/HS1D-v2/current/encoded'
const COLORSCALE_URL = 'https://snow-maps-hs.slf.ch/public/hs/map/colorscale'
const PALETTE_SIZE = 256
const EARTH_CIRCUMFERENCE = 2 * Math.PI * 6378137

const VERTEX_SHADER = `#version 300 es
uniform mat4 u_matrix;
in vec2 a_pos;
in vec2 a_texcoord;
out vec2 v_texcoord;
void main() {
    gl_Position = u_matrix * vec4(a_pos, 0.0, 1.0);
    v_texcoord = a_texcoord;
}`

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

const float dotGridScaleExponent = 7.5;
const float dotDistance = 12.0;
const float dotRadius = 4.0;
const vec4 dotColor = vec4(0.0, 0.0, 0.0, 0.2);
const float transitionLevel = 8.0;
const float transitionDuration = 1.0;
const float dataPresenceThreshold = 0.5;
const float partialCoverageMin = 0.1;
const float partialCoverageMax = 0.5;
const float partialCoverageMinValue = 1.0 / 256.0;
const float paletteTextureCoordinateOffset = 0.5 / 256.0;
const float layerOpacity = 0.8;

in vec2 v_texcoord;
uniform vec2 u_imageSize;
uniform sampler2D u_image;
uniform sampler2D u_palette;
uniform float u_zoomLevel;

out vec4 fragColor;

void main() {
    vec4 color = texture(u_image, v_texcoord);
    // No data: white, so the multiply blend leaves the basemap unchanged.
    fragColor = vec4(1.0);
    if (color.b < dataPresenceThreshold) {
        return;
    }
    fragColor = texture(u_palette, vec2(color.r + paletteTextureCoordinateOffset, 0.5));
    if (color.g > partialCoverageMin && color.g < partialCoverageMax && color.r > partialCoverageMinValue) {
        float scale = exp2(round(u_zoomLevel) - dotGridScaleExponent);
        vec2 cellCoords = mod(v_texcoord * u_imageSize * scale, dotDistance);
        float dist = distance(cellCoords, vec2(dotDistance * 0.5));
        float dotAlpha = smoothstep(dotRadius, dotRadius - 1.0, dist);
        float transitionAlpha = smoothstep(transitionLevel, transitionLevel + transitionDuration, u_zoomLevel);
        fragColor = mix(fragColor, vec4(dotColor.rgb, 1.0), transitionAlpha * dotAlpha * dotColor.a);
    }
    // Multiply blend: mix toward white so the tint is layerOpacity of full strength.
    fragColor = mix(vec4(1.0), fragColor, layerOpacity);
}`

// One fetch per page load, shared by the main map and the minimap.
let dataPromise = null

function snowDepthData () {
  if (!dataPromise) {
    dataPromise = Promise.all([loadEncodedImage(), loadColorScale()])
      .then(([encoded, colorScale]) => ({ ...encoded, colorScale }))
      .catch(error => {
        dataPromise = null
        throw error
      })
  }
  return dataPromise
}

async function loadEncodedImage () {
  const response = await fetch(ENCODED_URL)
  if (!response.ok) {
    throw new Error(`Snow depth image failed (${response.status})`)
  }
  const extent = JSON.parse(response.headers.get('ch.slf.snow-maps.extent') || '')
  if (!Array.isArray(extent) || extent.length !== 4 || extent.some(value => typeof value !== 'number')) {
    throw new Error('Invalid snow map extent')
  }
  const blob = await response.blob()
  const image = await decodeBlob(blob)
  return { image, extent }
}

function decodeBlob (blob) {
  const url = URL.createObjectURL(blob)
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Unable to decode snow map image'))
    }
    image.src = url
  })
}

async function loadColorScale () {
  const response = await fetch(COLORSCALE_URL)
  if (!response.ok) {
    throw new Error(`Snow depth color scale failed (${response.status})`)
  }
  const colorScale = await response.json()
  if (!colorScale || !Array.isArray(colorScale.steps) || colorScale.steps.length === 0) {
    throw new Error('Invalid snow map color scale')
  }
  return colorScale
}

// Extent is EPSG:3857 metres. MapLibre's custom-layer matrix takes mercator 0..1.
function mercator (x, y) {
  const half = EARTH_CIRCUMFERENCE / 2
  return [(x + half) / EARTH_CIRCUMFERENCE, (half - y) / EARTH_CIRCUMFERENCE]
}

function coverageQuad (extent) {
  const [minX, minY, maxX, maxY] = extent
  const [west, south] = mercator(minX, minY)
  const [east, north] = mercator(maxX, maxY)
  // Triangle strip: SE, NE, SW, NW. Texture v=0 is the north edge of the image.
  return new Float32Array([
    east, south, 1, 1,
    east, north, 1, 0,
    west, south, 0, 1,
    west, north, 0, 0
  ])
}

function paletteCanvas (colorScale) {
  const canvas = document.createElement('canvas')
  canvas.width = PALETTE_SIZE
  canvas.height = 1
  const context = canvas.getContext('2d')
  const steps = colorScale.steps
  const min = steps[0].start
  const max = steps[steps.length - 1].start
  for (const step of steps) {
    context.fillStyle = step.color
    const x = min === max ? 0 : Math.floor((step.start - min) / (max - min) * (PALETTE_SIZE - 1))
    context.fillRect(x, 0, canvas.width - x, 1)
  }
  return canvas
}

function compileShader (gl, type, source) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(log || 'Shader compile failed')
  }
  return shader
}

function linkProgram (gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
  const program = gl.createProgram()
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(log || 'Program link failed')
  }
  return program
}

function createTexture (gl, filter) {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  return texture
}

class SnowDepthLayer {
  constructor () {
    this.id = 'snowcover'
    this.type = 'custom'
    this.renderingMode = '2d'
    this.map = null
    this.removed = false
    this.data = null
    this.program = null
    this.buffer = null
    this.imageTexture = null
    this.paletteTexture = null
    this.ready = false
  }

  onAdd (map, gl) {
    this.map = map
    try {
      this.program = linkProgram(gl)
    } catch (error) {
      console.warn('Unable to compile snow depth layer', error)
      return
    }
    this.aPos = gl.getAttribLocation(this.program, 'a_pos')
    this.aTexCoord = gl.getAttribLocation(this.program, 'a_texcoord')
    this.uMatrix = gl.getUniformLocation(this.program, 'u_matrix')
    this.uImage = gl.getUniformLocation(this.program, 'u_image')
    this.uImageSize = gl.getUniformLocation(this.program, 'u_imageSize')
    this.uPalette = gl.getUniformLocation(this.program, 'u_palette')
    this.uZoomLevel = gl.getUniformLocation(this.program, 'u_zoomLevel')

    snowDepthData().then(data => {
      if (this.removed) return
      this.data = data
      this.map.triggerRepaint()
    }).catch(error => {
      console.warn('Unable to load snow depth map', error)
    })
  }

  onRemove (map, gl) {
    this.removed = true
    if (this.imageTexture) gl.deleteTexture(this.imageTexture)
    if (this.paletteTexture) gl.deleteTexture(this.paletteTexture)
    if (this.buffer) gl.deleteBuffer(this.buffer)
    if (this.program) gl.deleteProgram(this.program)
    this.imageTexture = null
    this.paletteTexture = null
    this.buffer = null
    this.program = null
    this.ready = false
  }

  upload (gl) {
    const { image, extent, colorScale } = this.data
    this.buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, coverageQuad(extent), gl.STATIC_DRAW)

    gl.activeTexture(gl.TEXTURE0)
    this.imageTexture = createTexture(gl, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.uniform2f(this.uImageSize, image.width, image.height)

    gl.activeTexture(gl.TEXTURE1)
    this.paletteTexture = createTexture(gl, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paletteCanvas(colorScale))
    this.ready = true
  }

  render (gl, options) {
    if (!this.program || !this.data) {
      return
    }
    const matrix = options.defaultProjectionData.mainMatrix
    gl.useProgram(this.program)
    if (!this.ready) {
      this.upload(gl)
    }
    gl.uniformMatrix4fv(this.uMatrix, false, matrix instanceof Float32Array ? matrix : new Float32Array(matrix))
    gl.uniform1f(this.uZoomLevel, this.map.getZoom())
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.enableVertexAttribArray(this.aPos)
    gl.vertexAttribPointer(this.aPos, 2, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(this.aTexCoord)
    gl.vertexAttribPointer(this.aTexCoord, 2, gl.FLOAT, false, 16, 8)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.imageTexture)
    gl.uniform1i(this.uImage, 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.paletteTexture)
    gl.uniform1i(this.uPalette, 1)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.DST_COLOR, gl.ZERO)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

export function createSnowDepthLayer () {
  return new SnowDepthLayer()
}
