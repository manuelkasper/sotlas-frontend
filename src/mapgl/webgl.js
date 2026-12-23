// MapLibre 5 still falls back to WebGL1, which draws only part of the map.
export function getWebGLSupportError () {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) {
    if (typeof WebGL2RenderingContext !== 'undefined') {
      return 'Graphic rendering with WebGL2 has been disabled or is not supported by your graphic card. The map cannot be displayed.'
    }
    return 'Your browser does not support graphic rendering with WebGL2. The map cannot be displayed.'
  }
  return null
}

export function showWebGLWarning (container, message) {
  const warning = document.createElement('div')
  warning.className = 'webgl-warning-div'
  warning.textContent = message
  container.appendChild(warning)
}
