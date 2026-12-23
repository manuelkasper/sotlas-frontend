import { addProtocol } from 'maplibre-gl'
import { Protocol } from 'pmtiles'

const protocol = new Protocol()
addProtocol('pmtiles', protocol.tile)

export { mapSymbol } from './keys.js'
export { default as MglMap } from './MglMap.js'
export { default as MglPopup } from './MglPopup.js'
export { default as MglMarker } from './MglMarker.js'
export { MglAttributionControl, MglGeolocateControl, MglNavigationControl, MglScaleControl } from './controls.js'
export { default as MglGeoJsonSource } from './MglGeoJsonSource.js'
export { MglFillLayer, MglLineLayer, MglSymbolLayer } from './layers.js'
