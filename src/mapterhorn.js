import * as maptilersdk from '@maptiler/sdk'
import mlcontour from 'maplibre-contour'

// Terrain tiles and TileJSON from https://mapterhorn.com/examples/hillshade/
// and https://mapterhorn.com/examples/contour/
const MAPTERHORN_TILES = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'
const CONTOUR_SOURCE = 'contours'
const CONTOUR_LAYER = 'contours'

// Contour example uses 100/500 m from z12 and 20/100 m from z14. Outdoor and
// Winter already drew contours from z9, so the same 100/500 m steps start there.
const CONTOUR_THRESHOLDS_M = {
  9: [100, 500],
  12: [100, 500],
  14: [20, 100]
}
const CONTOUR_THRESHOLDS_FT = {
  9: [200, 1000],
  12: [200, 1000],
  14: [40, 200]
}

const demSource = new mlcontour.DemSource({
  url: MAPTERHORN_TILES,
  encoding: 'terrarium',
  maxzoom: 12,
  worker: true
})
demSource.setupMaplibre(maptilersdk)

function contourSource (imperial) {
  return {
    type: 'vector',
    tiles: [
      demSource.contourProtocolUrl({
        multiplier: imperial ? 3.28084 : 1,
        thresholds: imperial ? CONTOUR_THRESHOLDS_FT : CONTOUR_THRESHOLDS_M,
        elevationKey: 'ele',
        levelKey: 'level',
        contourLayer: CONTOUR_LAYER,
        buffer: 1,
        overzoom: 2
      })
    ],
    maxzoom: 17
  }
}

// Outdoor/Winter styles already use the Mapterhorn DEM and rewritten contour
// layers. Contour tile URLs are generated at runtime, so they are filled in
// when the style is applied.
export function applyMapterhornContourSource (style, imperial) {
  if (!style.sources || !style.sources.mapterhorn) {
    return style
  }
  style.sources[CONTOUR_SOURCE] = contourSource(imperial)
  return style
}
