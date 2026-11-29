// Snow depth on the swisstopo vector style: the SLF overlay, plus a hatch
// in place of the woodland fill. That fill composites to the same pale
// green as the shallow end of the snow scale.

import { createSnowDepthLayer } from './snowdepth.js'

const WOODED_SUBCLASSES = ['forest', 'scrub', 'woody_plant']
const FOREST_HATCH_IMAGE = 'sotlas-forest-hatch'
const FOREST_HATCH_LAYER = 'forest_hatch'

function forestHatchPixelRatio () {
  return (window.devicePixelRatio || 1) >= 1.5 ? 2 : 1
}

// Screen-space cross-hatch. Size and spacing share a factor so the
// bitmap tiles without a seam. Dark lines stay visible after the snow
// layer multiplies over them; the gaps stay transparent so the snow
// color shows through.
function forestHatchImage (pixelRatio) {
  const size = 32 * pixelRatio
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  context.clearRect(0, 0, size, size)
  context.strokeStyle = 'rgba(22, 78, 24, 0.95)'
  context.lineWidth = 0.25 * pixelRatio
  context.beginPath()
  const spacing = 8 * pixelRatio
  for (let offset = -size; offset < size; offset += spacing) {
    context.moveTo(offset, 0)
    context.lineTo(offset + size, size)
    context.moveTo(offset, size)
    context.lineTo(offset + size, 0)
  }
  context.stroke()
  return context.getImageData(0, 0, size, size)
}

function ensureForestHatch (map) {
  const pixelRatio = forestHatchPixelRatio()
  if (!map.hasImage(FOREST_HATCH_IMAGE)) {
    map.addImage(FOREST_HATCH_IMAGE, forestHatchImage(pixelRatio), { pixelRatio })
  }
  if (map.getLayer(FOREST_HATCH_LAYER)) {
    map.setLayoutProperty(FOREST_HATCH_LAYER, 'visibility', 'visible')
    return
  }
  const layers = map.getStyle().layers
  const landcover = layers.find(layer => layer.id === 'landcover')
  if (!landcover) return
  const index = layers.findIndex(layer => layer.id === 'landcover')
  const beforeId = layers[index + 1] && layers[index + 1].id
  map.addLayer({
    id: FOREST_HATCH_LAYER,
    type: 'fill',
    source: landcover.source,
    'source-layer': landcover['source-layer'],
    minzoom: 9,
    layout: { visibility: 'visible' },
    paint: {
      'fill-pattern': FOREST_HATCH_IMAGE,
      'fill-opacity': [
        'interpolate', ['linear'], ['zoom'],
        9.5, 0,
        10.5, 1
      ]
    },
    filter: ['in', ['get', 'subclass'], ['literal', WOODED_SUBCLASSES]]
  }, beforeId)
}

// Zoom is only legal as the input of a top-level step/interpolate, so the
// landcover opacity expression cannot be wrapped. Drop woodland from the
// layer filter instead; the hatch layer draws those polygons.
function filterWithoutWoodland (filter) {
  const copy = JSON.parse(JSON.stringify(filter))
  const values = copy && copy[2] && copy[2][1]
  if (!Array.isArray(values)) return copy
  const woodland = new Set(WOODED_SUBCLASSES)
  copy[2][1] = values.filter(value => !woodland.has(value))
  return copy
}

function syncWoodlandFill (map, style, snowVisible) {
  if (!map.getLayer('landcover') || !style) return
  const landcover = style.layers.find(layer => layer.id === 'landcover')
  const original = landcover && landcover.filter
  if (!original) return
  if (snowVisible) {
    map.setFilter('landcover', filterWithoutWoodland(original))
    ensureForestHatch(map)
  } else {
    map.setFilter('landcover', JSON.parse(JSON.stringify(original)))
    if (map.getLayer(FOREST_HATCH_LAYER)) {
      map.setLayoutProperty(FOREST_HATCH_LAYER, 'visibility', 'none')
    }
  }
}

export function syncSnowCover (map, style, visible) {
  if (!map) return
  if (visible) {
    if (!map.getLayer('snowcover')) {
      // Below the first labels, as on White Risk (before house numbers),
      // so terrain, water and roads are tinted and text stays readable.
      const before = ['housenumber', 'summits_names'].find(id => map.getLayer(id))
      map.addLayer(createSnowDepthLayer(), before)
    } else {
      map.setLayoutProperty('snowcover', 'visibility', 'visible')
    }
  } else if (map.getLayer('snowcover')) {
    map.setLayoutProperty('snowcover', 'visibility', 'none')
  }
  syncWoodlandFill(map, style, !!visible)
}
