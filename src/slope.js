import { addProtocol } from '@maptiler/sdk'
import { getSlopeResolution } from './store.js'

// Slope classes for world maps are derived in the browser from the
// Mapterhorn DEM. Outdoor/Winter already use that DEM for hillshading
// and contours; Maptoolkit styles keep their own terrain sources.
const PROTOCOL = 'sotlas-slope'
const SOURCE = 'slope_classes'
const LAYER = 'slope_classes'
const TILE_SIZE = 512
const MIN_ZOOM = 11
const MAX_ZOOM = 15
const TILE_CACHE_SIZE = 64

const tileCache = new Map()
const pending = new Map()
const inflight = new Map()
let protocolReady = false
let worker = null
let nextRequestId = 1

function lruGet (cache, key) {
  if (!cache.has(key)) return undefined
  const value = cache.get(key)
  cache.delete(key)
  cache.set(key, value)
  return value
}

function lruSet (cache, key, value, max) {
  if (cache.has(key)) cache.delete(key)
  cache.set(key, value)
  while (cache.size > max) {
    cache.delete(cache.keys().next().value)
  }
}

function slopeTileUrl (resolution) {
  return PROTOCOL + '://{z}/{x}/{y}?res=' + resolution
}

function parseTileUrl (url) {
  const match = String(url).match(/(\d+)\/(\d+)\/(\d+)/)
  if (!match) {
    throw new Error('Invalid slope tile URL')
  }
  const resolutionMatch = String(url).match(/[?&]res=(\d+)/)
  return {
    z: Number(match[1]),
    x: Number(match[2]),
    y: Number(match[3]),
    resolution: resolutionMatch ? Number(resolutionMatch[1]) : getSlopeResolution()
  }
}

function getWorker () {
  if (worker) return worker
  worker = new Worker(new URL('./slope.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = (event) => {
    const request = pending.get(event.data.id)
    if (!request) return
    pending.delete(event.data.id)
    if (event.data.error) {
      request.reject(new Error(event.data.error))
    } else {
      request.resolve(event.data.buffer)
    }
  }
  worker.onerror = (event) => {
    const error = new Error(event.message || 'Slope worker failed')
    pending.forEach(request => request.reject(error))
    pending.clear()
  }
  return worker
}

function requestSlopeTile (z, x, y, resolution) {
  const key = resolution + '/' + z + '/' + x + '/' + y
  const cached = lruGet(tileCache, key)
  if (cached) return Promise.resolve(cached.slice(0))
  if (inflight.has(key)) {
    return inflight.get(key).then(buffer => buffer.slice(0))
  }

  const request = new Promise((resolve, reject) => {
    const id = nextRequestId++
    pending.set(id, {
      resolve (buffer) {
        lruSet(tileCache, key, buffer, TILE_CACHE_SIZE)
        resolve(buffer)
      },
      reject
    })
    getWorker().postMessage({ id, z, x, y, resolution })
  }).finally(() => {
    inflight.delete(key)
  })

  inflight.set(key, request)
  return request.then(buffer => buffer.slice(0))
}

async function loadSlopeTile (params) {
  const { z, x, y, resolution } = parseTileUrl(params.url)
  const data = await requestSlopeTile(z, x, y, resolution)
  return { data }
}

export function setupSlopeProtocol () {
  if (protocolReady) return
  protocolReady = true
  addProtocol(PROTOCOL, loadSlopeTile)
}

function slopeLayer () {
  return {
    id: LAYER,
    type: 'raster',
    metadata: {
      'sotlas-map-option': 'slope_classes'
    },
    source: SOURCE,
    minzoom: MIN_ZOOM,
    layout: {
      visibility: 'none'
    },
    paint: {
      'raster-opacity': 0.25,
      'raster-resampling': 'nearest'
    }
  }
}

// World styles that can host computed slope classes: MapTiler Outdoor/Winter
// (mapterhorn) and Maptoolkit Summer/Winter (rgb-tiles). Country styles keep
// their own official slope rasters and are left unchanged.
function supportsComputedSlopeClasses (style) {
  return !!(style.sources && (style.sources.mapterhorn || style.sources['rgb-tiles']))
}

export function applySlopeClassesSource (style) {
  if (!supportsComputedSlopeClasses(style)) {
    return style
  }

  setupSlopeProtocol()
  style.sources[SOURCE] = {
    type: 'raster',
    tiles: [slopeTileUrl(getSlopeResolution())],
    tileSize: TILE_SIZE,
    minzoom: MIN_ZOOM,
    maxzoom: MAX_ZOOM
  }

  if (!style.layers.some(layer => layer.id === LAYER)) {
    let hillshadeIndex = -1
    style.layers.forEach((layer, index) => {
      if (layer.id === 'Hillshade' || layer.type === 'hillshade') {
        hillshadeIndex = index
      }
    })
    const layer = slopeLayer()
    if (hillshadeIndex >= 0) {
      style.layers.splice(hillshadeIndex + 1, 0, layer)
    } else {
      style.layers.push(layer)
    }
  }

  return style
}

export function refreshSlopeClassesResolution (map) {
  const source = map && map.getSource(SOURCE)
  if (!source || typeof source.setTiles !== 'function') {
    return
  }
  // Country maps reuse the slope_classes source id for official rasters.
  // Only the computed world-map source uses the sotlas-slope protocol.
  const currentTiles = source.tiles && source.tiles[0]
  if (!currentTiles || currentTiles.indexOf(PROTOCOL + '://') !== 0) {
    return
  }
  const tiles = [slopeTileUrl(getSlopeResolution())]
  if (currentTiles === tiles[0]) {
    return
  }
  source.setTiles(tiles)
}
