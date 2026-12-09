// Coastlines in hundredths of a degree. Each part is
// [bbox [south, north, west, east], exterior, ...holes].
// Rings are delta-encoded [lon, lat, dLon, dLat, ...] with no repeated closing point.
import areas from './mapAreas.json'

function absoluteRing (ring) {
  const out = new Array(ring.length)
  let x = ring[0]
  let y = ring[1]
  out[0] = x
  out[1] = y
  for (let i = 2; i < ring.length; i += 2) {
    x += ring[i]
    y += ring[i + 1]
    out[i] = x
    out[i + 1] = y
  }
  return out
}

function ringContains (x, y, ring) {
  let inside = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const yi = ring[i + 1]
    const yj = ring[j + 1]
    if ((yi > y) !== (yj > y)) {
      const xi = ring[i]
      const xj = ring[j]
      if (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    }
  }
  return inside
}

export function covers (latitude, longitude, ...ids) {
  const x = Math.round(longitude * 100)
  const y = Math.round(latitude * 100)
  for (let a = 0; a < ids.length; a++) {
    const parts = areas[ids[a]]
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p]
      const box = part[0]
      if (y < box[0] || y > box[1] || x < box[2] || x > box[3]) continue
      let inside = false
      for (let r = 1; r < part.length; r++) {
        if (ringContains(x, y, absoluteRing(part[r]))) inside = !inside
      }
      if (inside) return true
    }
  }
  return false
}
