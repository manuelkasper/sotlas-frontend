// Elevation lookups from Mapterhorn Terrarium DEM tiles.

import {
  TILE_SIZE,
  fetchDemTile,
  latToMercatorY,
  wrapTileX
} from './mapterhorn.js'

const DEM_MAXZOOM = 16
const MAX_MERCATOR_LAT = 85.0511287

function wrapLongitude (longitude) {
  return ((longitude + 180) % 360 + 360) % 360 - 180
}

function clampLatitude (latitude) {
  return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latitude))
}

function tileFor (latitude, longitude, z) {
  const n = 1 << z
  const x = wrapTileX(z, Math.floor((longitude + 180) / 360 * n))
  const y = Math.max(0, Math.min(n - 1, Math.floor(latToMercatorY(latitude) * n)))
  return { x, y }
}

async function samplePixel (z, pixelX, pixelY) {
  const worldSize = (1 << z) * TILE_SIZE
  pixelX = ((pixelX % worldSize) + worldSize) % worldSize
  pixelY = Math.max(0, Math.min(worldSize - 1, pixelY))
  const tileX = Math.floor(pixelX / TILE_SIZE)
  const tileY = Math.floor(pixelY / TILE_SIZE)
  const heights = await fetchDemTile(z, tileX, tileY)
  if (!heights) return NaN
  const x = pixelX - tileX * TILE_SIZE
  const y = pixelY - tileY * TILE_SIZE
  return heights[y * TILE_SIZE + x]
}

async function sampleBilinear (z, latitude, longitude) {
  const worldSize = (1 << z) * TILE_SIZE
  const fx = (longitude + 180) / 360 * worldSize - 0.5
  const fy = latToMercatorY(latitude) * worldSize - 0.5
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const tx = fx - x0
  const ty = fy - y0
  const h00 = await samplePixel(z, x0, y0)
  const h10 = await samplePixel(z, x0 + 1, y0)
  const h01 = await samplePixel(z, x0, y0 + 1)
  const h11 = await samplePixel(z, x0 + 1, y0 + 1)
  if (![h00, h10, h01, h11].every(Number.isFinite)) {
    return Number.isFinite(h00) ? h00 : NaN
  }
  return h00 * (1 - tx) * (1 - ty) + h10 * tx * (1 - ty) + h01 * (1 - tx) * ty + h11 * tx * ty
}

export async function getElevation (latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Invalid coordinates')
  }

  latitude = clampLatitude(latitude)
  longitude = wrapLongitude(longitude)

  // z16 is ~1 m/pixel at the equator. Higher zooms are sparse, so start
  // there and drop a level whenever that tile is missing.
  for (let zoom = DEM_MAXZOOM; zoom >= 0; zoom--) {
    const tile = tileFor(latitude, longitude, zoom)
    if (!(await fetchDemTile(zoom, tile.x, tile.y))) continue
    const elevation = await sampleBilinear(zoom, latitude, longitude)
    if (Number.isFinite(elevation)) return elevation
  }
  throw new Error('Elevation unavailable')
}

// points: [[latitude, longitude], ...] — same order as the previous elevation API.
export async function getElevations (points) {
  return Promise.all(points.map(point => getElevation(point[0], point[1])))
}
