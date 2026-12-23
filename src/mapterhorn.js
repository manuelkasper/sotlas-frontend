// Mapterhorn Terrarium DEM tiles.
// Tile format: https://mapterhorn.com/data-access/

export const TILE_SIZE = 512

const DEM_URL = 'https://tiles.mapterhorn.com'
const DEM_CACHE_SIZE = 96

const demCache = new Map()
const demLoads = new Map()

export function lruGet (cache, key) {
  if (!cache.has(key)) return undefined
  const value = cache.get(key)
  cache.delete(key)
  cache.set(key, value)
  return value
}

export function lruSet (cache, key, value, max) {
  if (cache.has(key)) cache.delete(key)
  cache.set(key, value)
  while (cache.size > max) {
    cache.delete(cache.keys().next().value)
  }
}

export function wrapTileX (z, x) {
  const n = 1 << z
  return ((x % n) + n) % n
}

export function latToMercatorY (latitude) {
  const latRad = latitude * Math.PI / 180
  return (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2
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

export async function fetchDemTile (z, x, y) {
  const n = 1 << z
  x = wrapTileX(z, x)
  if (y < 0 || y >= n) return null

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
