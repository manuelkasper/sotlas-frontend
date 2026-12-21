// Builds slope-class raster tiles from Mapterhorn Terrarium DEM tiles.
// Classes follow the swisstopo / SLF scale used on the Swiss maps:
// 30–35°, 35–40°, 40–45°, 45–50°, and over 50°.
// Where the DEM is finer than the chosen resolution, slope is computed
// on that grid so the overlay can be made coarser or more detailed.

const TILE_SIZE = 512
const GRID_SIZE = TILE_SIZE + 2
const DEM_MAXZOOM = 15
const DEM_CACHE_SIZE = 96
const SLOPE_CACHE_SIZE = 64
const EARTH_CIRCUMFERENCE = 40075016.68557849
const DEFAULT_RESOLUTION_M = 5
const MIN_RESOLUTION_M = 1
const MAX_RESOLUTION_M = 10
const METERS_PER_DEG_LAT = 111320
const DEM_URL = 'https://tiles.mapterhorn.com'

const CLASS_COLORS = [
  null,
  [242, 229, 10, 255],
  [244, 111, 36, 255],
  [222, 5, 91, 255],
  [200, 137, 187, 255],
  [75, 75, 75, 255]
]

const demCache = new Map()
const slopeCache = new Map()
const demLoads = new Map()
const slopeLoads = new Map()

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

function wrapTileX (z, x) {
  const n = 1 << z
  return ((x % n) + n) % n
}

function terrariumElevation (r, g, b) {
  return (r * 256 + g + b / 256) - 32768
}

async function decodeDemBitmap (buffer) {
  const bitmap = await createImageBitmap(new Blob([buffer], { type: 'image/webp' }))
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
  if (width !== TILE_SIZE || height !== TILE_SIZE) {
    throw new Error('Unexpected DEM tile size')
  }
  const heights = new Float32Array(TILE_SIZE * TILE_SIZE)
  for (let i = 0, p = 0; i < heights.length; i++, p += 4) {
    heights[i] = terrariumElevation(data[p], data[p + 1], data[p + 2])
  }
  return heights
}

async function fetchDemTile (z, x, y) {
  const key = z + '/' + x + '/' + y
  const cached = lruGet(demCache, key)
  if (cached !== undefined) return cached
  if (demLoads.has(key)) return demLoads.get(key)

  const load = (async () => {
    const response = await fetch(DEM_URL + '/' + z + '/' + x + '/' + y + '.webp')
    if (response.status === 404) {
      lruSet(demCache, key, null, DEM_CACHE_SIZE)
      return null
    }
    if (!response.ok) {
      throw new Error('DEM tile request failed')
    }
    const heights = await decodeDemBitmap(await response.arrayBuffer())
    lruSet(demCache, key, heights, DEM_CACHE_SIZE)
    return heights
  })().finally(() => {
    demLoads.delete(key)
  })

  demLoads.set(key, load)
  return load
}

function upsampleParent (parent, scale, childX, childY) {
  const out = new Float32Array(TILE_SIZE * TILE_SIZE)
  const srcSize = TILE_SIZE / scale
  const originX = childX * srcSize
  const originY = childY * srcSize
  for (let y = 0; y < TILE_SIZE; y++) {
    const srcY = originY + (y + 0.5) / scale - 0.5
    const y0 = Math.max(0, Math.min(TILE_SIZE - 1, Math.floor(srcY)))
    const y1 = Math.max(0, Math.min(TILE_SIZE - 1, y0 + 1))
    const fy = Math.max(0, Math.min(1, srcY - y0))
    for (let x = 0; x < TILE_SIZE; x++) {
      const srcX = originX + (x + 0.5) / scale - 0.5
      const x0 = Math.max(0, Math.min(TILE_SIZE - 1, Math.floor(srcX)))
      const x1 = Math.max(0, Math.min(TILE_SIZE - 1, x0 + 1))
      const fx = Math.max(0, Math.min(1, srcX - x0))
      const h00 = parent[y0 * TILE_SIZE + x0]
      const h10 = parent[y0 * TILE_SIZE + x1]
      const h01 = parent[y1 * TILE_SIZE + x0]
      const h11 = parent[y1 * TILE_SIZE + x1]
      out[y * TILE_SIZE + x] = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy
    }
  }
  return out
}

async function getDemHeights (z, x, y) {
  const n = 1 << z
  x = wrapTileX(z, x)
  if (y < 0 || y >= n) return null

  const direct = await fetchDemTile(z, x, y)
  if (direct) return direct

  for (let parentZ = z - 1; parentZ >= 0; parentZ--) {
    const shift = z - parentZ
    const parentX = x >> shift
    const parentY = y >> shift
    const parent = await fetchDemTile(parentZ, parentX, parentY)
    if (!parent) continue
    return upsampleParent(parent, 1 << shift, x - (parentX << shift), y - (parentY << shift))
  }
  return null
}

async function highestDemZoom (z, x, y) {
  const maxZ = Math.min(z, DEM_MAXZOOM)
  for (let zoom = maxZ; zoom >= 0; zoom--) {
    const shift = z - zoom
    const tile = await fetchDemTile(zoom, x >> shift, y >> shift)
    if (tile) return zoom
  }
  return 0
}

function pixelLatitude (z, tileY, pixelY) {
  const worldY = (tileY + (pixelY + 0.5) / TILE_SIZE) / (1 << z)
  const mercatorN = Math.PI * (1 - 2 * worldY)
  return Math.atan(Math.sinh(mercatorN))
}

function metersPerPixel (latitude, z) {
  return EARTH_CIRCUMFERENCE * Math.cos(latitude) / (TILE_SIZE * (1 << z))
}

function tileCenterLatitude (z, tileY) {
  return pixelLatitude(z, tileY, TILE_SIZE / 2)
}

function zoomForGroundResolution (latitude, resolutionM) {
  const zoom = Math.ceil(Math.log2(
    EARTH_CIRCUMFERENCE * Math.cos(latitude) / (TILE_SIZE * resolutionM)
  ))
  return Math.max(0, Math.min(DEM_MAXZOOM, zoom))
}

function latToMercatorY (latitude) {
  const latRad = latitude * Math.PI / 180
  return (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2
}

function mercatorYToLat (mercatorY) {
  return Math.atan(Math.sinh(Math.PI * (1 - 2 * mercatorY))) * 180 / Math.PI
}

function tileBounds (z, x, y) {
  const n = 1 << z
  return {
    west: x / n * 360 - 180,
    east: (x + 1) / n * 360 - 180,
    north: mercatorYToLat(y / n),
    south: mercatorYToLat((y + 1) / n)
  }
}

async function loadDemMosaic (west, south, east, north, z) {
  const n = 1 << z
  const x0 = Math.floor((west + 180) / 360 * n)
  const x1 = Math.floor((east + 180) / 360 * n)
  const y0 = Math.max(0, Math.floor(latToMercatorY(north) * n))
  const y1 = Math.min(n - 1, Math.floor(latToMercatorY(south) * n))
  const tilesX = x1 - x0 + 1
  const tilesY = y1 - y0 + 1
  const width = tilesX * TILE_SIZE
  const height = tilesY * TILE_SIZE
  const heights = new Float32Array(width * height)
  heights.fill(NaN)

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const tile = await getDemHeights(z, tx, ty)
      if (!tile) continue
      const originX = (tx - x0) * TILE_SIZE
      const originY = (ty - y0) * TILE_SIZE
      for (let row = 0; row < TILE_SIZE; row++) {
        heights.set(tile.subarray(row * TILE_SIZE, (row + 1) * TILE_SIZE), (originY + row) * width + originX)
      }
    }
  }

  return { z, x0, y0, width, height, heights }
}

function sampleMosaic (mosaic, lon, lat) {
  const n = 1 << mosaic.z
  const fx = ((lon + 180) / 360 * n - mosaic.x0) * TILE_SIZE - 0.5
  const fy = (latToMercatorY(lat) * n - mosaic.y0) * TILE_SIZE - 0.5
  const x0 = Math.max(0, Math.min(mosaic.width - 1, Math.floor(fx)))
  const y0 = Math.max(0, Math.min(mosaic.height - 1, Math.floor(fy)))
  const x1 = Math.max(0, Math.min(mosaic.width - 1, x0 + 1))
  const y1 = Math.max(0, Math.min(mosaic.height - 1, y0 + 1))
  const tx = Math.max(0, Math.min(1, fx - x0))
  const ty = Math.max(0, Math.min(1, fy - y0))
  const h00 = mosaic.heights[y0 * mosaic.width + x0]
  const h10 = mosaic.heights[y0 * mosaic.width + x1]
  const h01 = mosaic.heights[y1 * mosaic.width + x0]
  const h11 = mosaic.heights[y1 * mosaic.width + x1]
  if (![h00, h10, h01, h11].every(Number.isFinite)) {
    return Number.isFinite(h00) ? h00 : NaN
  }
  return h00 * (1 - tx) * (1 - ty) + h10 * tx * (1 - ty) + h01 * (1 - tx) * ty + h11 * tx * ty
}

function clampResolution (value) {
  const resolution = Math.round(Number(value))
  if (!Number.isFinite(resolution)) return DEFAULT_RESOLUTION_M
  return Math.min(MAX_RESOLUTION_M, Math.max(MIN_RESOLUTION_M, resolution))
}

async function classifySlopeAtTargetResolution (z, x, y, resolutionM) {
  const bounds = tileBounds(z, x, y)
  const latRad = tileCenterLatitude(z, y)
  const metersPerDegLon = METERS_PER_DEG_LAT * Math.cos(latRad)
  const widthM = Math.max(resolutionM, (bounds.east - bounds.west) * metersPerDegLon)
  const heightM = Math.max(resolutionM, (bounds.north - bounds.south) * METERS_PER_DEG_LAT)
  const cols = Math.max(1, Math.round(widthM / resolutionM))
  const rows = Math.max(1, Math.round(heightM / resolutionM))
  const cellWidthM = widthM / cols
  const cellHeightM = heightM / rows
  const padLon = cellWidthM / metersPerDegLon
  const padLat = cellHeightM / METERS_PER_DEG_LAT

  const availableZoom = await highestDemZoom(z, x, y)
  const sampleZoom = Math.min(availableZoom, zoomForGroundResolution(latRad, resolutionM))
  const mosaic = await loadDemMosaic(
    bounds.west - padLon,
    bounds.south - padLat,
    bounds.east + padLon,
    bounds.north + padLat,
    sampleZoom
  )

  const gridCols = cols + 2
  const gridRows = rows + 2
  const grid = new Float32Array(gridCols * gridRows)
  for (let row = 0; row < gridRows; row++) {
    const lat = bounds.north - (row - 0.5) * cellHeightM / METERS_PER_DEG_LAT
    for (let col = 0; col < gridCols; col++) {
      const lon = bounds.west + (col - 0.5) * cellWidthM / metersPerDegLon
      grid[row * gridCols + col] = sampleMosaic(mosaic, lon, lat)
    }
  }

  const classes = new Uint8Array(TILE_SIZE * TILE_SIZE)
  for (let py = 0; py < TILE_SIZE; py++) {
    const row = Math.min(rows - 1, Math.floor((py + 0.5) / TILE_SIZE * rows))
    for (let px = 0; px < TILE_SIZE; px++) {
      const col = Math.min(cols - 1, Math.floor((px + 0.5) / TILE_SIZE * cols))
      const i = (row + 1) * gridCols + (col + 1)
      const a = grid[i - gridCols - 1]
      const b = grid[i - gridCols]
      const c = grid[i - gridCols + 1]
      const d = grid[i - 1]
      const f = grid[i + 1]
      const g = grid[i + gridCols - 1]
      const h = grid[i + gridCols]
      const k = grid[i + gridCols + 1]
      if (![a, b, c, d, f, g, h, k].every(Number.isFinite)) continue
      const dzdx = ((c + 2 * f + k) - (a + 2 * d + g)) / (8 * cellWidthM)
      const dzdy = ((g + 2 * h + k) - (a + 2 * b + c)) / (8 * cellHeightM)
      const slope = Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy)) * 180 / Math.PI
      classes[py * TILE_SIZE + px] = slopeClass(slope)
    }
  }
  return classes
}

function slopeClass (slope) {
  if (slope < 30) return 0
  if (slope < 35) return 1
  if (slope < 40) return 2
  if (slope < 45) return 3
  if (slope < 50) return 4
  return 5
}

async function buildHeightGrid (z, x, y) {
  const tiles = new Array(9)
  let index = 0
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      tiles[index++] = await getDemHeights(z, x + dx, y + dy)
    }
  }
  const center = tiles[4]
  if (!center) return null

  const grid = new Float32Array(GRID_SIZE * GRID_SIZE)
  for (let gy = 0; gy < GRID_SIZE; gy++) {
    const srcY = gy - 1
    let dy = 0
    let py = srcY
    if (srcY < 0) {
      dy = -1
      py = TILE_SIZE - 1
    } else if (srcY >= TILE_SIZE) {
      dy = 1
      py = 0
    }
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const srcX = gx - 1
      let dx = 0
      let px = srcX
      if (srcX < 0) {
        dx = -1
        px = TILE_SIZE - 1
      } else if (srcX >= TILE_SIZE) {
        dx = 1
        px = 0
      }
      const tile = tiles[(dy + 1) * 3 + (dx + 1)]
      let height = tile ? tile[py * TILE_SIZE + px] : NaN
      if (!Number.isFinite(height)) {
        const cx = Math.max(0, Math.min(TILE_SIZE - 1, srcX))
        const cy = Math.max(0, Math.min(TILE_SIZE - 1, srcY))
        height = center[cy * TILE_SIZE + cx]
      }
      grid[gy * GRID_SIZE + gx] = height
    }
  }
  return grid
}

function classifySlopeGrid (grid, z, tileY) {
  const classes = new Uint8Array(TILE_SIZE * TILE_SIZE)
  for (let y = 0; y < TILE_SIZE; y++) {
    const latitude = pixelLatitude(z, tileY, y)
    const cellSize = Math.max(0.5, metersPerPixel(latitude, z))
    const row = (y + 1) * GRID_SIZE
    for (let x = 0; x < TILE_SIZE; x++) {
      const i = row + x + 1
      const a = grid[i - GRID_SIZE - 1]
      const b = grid[i - GRID_SIZE]
      const c = grid[i - GRID_SIZE + 1]
      const d = grid[i - 1]
      const f = grid[i + 1]
      const g = grid[i + GRID_SIZE - 1]
      const h = grid[i + GRID_SIZE]
      const k = grid[i + GRID_SIZE + 1]
      const dzdx = ((c + 2 * f + k) - (a + 2 * d + g)) / (8 * cellSize)
      const dzdy = ((g + 2 * h + k) - (a + 2 * b + c)) / (8 * cellSize)
      const slope = Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy)) * 180 / Math.PI
      classes[y * TILE_SIZE + x] = slopeClass(slope)
    }
  }
  return classes
}

function resampleClasses (parent, scale, childX, childY) {
  const out = new Uint8Array(TILE_SIZE * TILE_SIZE)
  const srcSize = TILE_SIZE / scale
  const originX = childX * srcSize
  const originY = childY * srcSize
  for (let y = 0; y < TILE_SIZE; y++) {
    const srcY = Math.min(TILE_SIZE - 1, Math.floor(originY + y / scale))
    for (let x = 0; x < TILE_SIZE; x++) {
      const srcX = Math.min(TILE_SIZE - 1, Math.floor(originX + x / scale))
      out[y * TILE_SIZE + x] = parent[srcY * TILE_SIZE + srcX]
    }
  }
  return out
}

async function encodeSlopePng (classes) {
  const canvas = new OffscreenCanvas(TILE_SIZE, TILE_SIZE)
  const context = canvas.getContext('2d')
  const image = context.createImageData(TILE_SIZE, TILE_SIZE)
  const pixels = image.data
  for (let i = 0, p = 0; i < classes.length; i++, p += 4) {
    const color = CLASS_COLORS[classes[i]]
    if (!color) continue
    pixels[p] = color[0]
    pixels[p + 1] = color[1]
    pixels[p + 2] = color[2]
    pixels[p + 3] = color[3]
  }
  context.putImageData(image, 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/png' })
  return blob.arrayBuffer()
}

async function buildSlopeClasses (z, x, y, resolutionM) {
  const key = resolutionM + '/' + z + '/' + x + '/' + y
  const cached = lruGet(slopeCache, key)
  if (cached) return cached
  if (slopeLoads.has(key)) return slopeLoads.get(key)

  const load = (async () => {
    const demZoom = await highestDemZoom(z, x, y)
    const latitude = tileCenterLatitude(z, y)
    const pixelSize = metersPerPixel(latitude, z)
    const demPixelSize = metersPerPixel(latitude, demZoom)
    let classes
    if (pixelSize < resolutionM && demPixelSize < resolutionM) {
      classes = await classifySlopeAtTargetResolution(z, x, y, resolutionM)
    } else if (demZoom < z) {
      const shift = z - demZoom
      const parentX = x >> shift
      const parentY = y >> shift
      const parent = await buildSlopeClasses(demZoom, parentX, parentY, resolutionM)
      classes = resampleClasses(parent, 1 << shift, x - (parentX << shift), y - (parentY << shift))
    } else {
      const grid = await buildHeightGrid(z, x, y)
      classes = grid ? classifySlopeGrid(grid, z, y) : new Uint8Array(TILE_SIZE * TILE_SIZE)
    }

    lruSet(slopeCache, key, classes, SLOPE_CACHE_SIZE)
    return classes
  })().finally(() => {
    slopeLoads.delete(key)
  })

  slopeLoads.set(key, load)
  return load
}

self.onmessage = async (event) => {
  const { id, z, x, y } = event.data
  const resolutionM = clampResolution(event.data.resolution)
  try {
    const classes = await buildSlopeClasses(z, x, y, resolutionM)
    const buffer = await encodeSlopePng(classes)
    self.postMessage({ id, buffer }, [buffer])
  } catch (error) {
    self.postMessage({ id, error: error && error.message ? error.message : 'Slope tile failed' })
  }
}
