# src/mapgl

A thin, in-house Vue 3 integration layer for MapLibre GL, used in place
of a general-purpose maplibre-gl wrapper. See upstream discussion:
https://github.com/manuelkasper/sotlas-frontend/issues/44

## 1. Why this module exists

SOTLAS' map has gone through several integration layers, ending in a small
self-written wrapper around the GL engine. This module is that wrapper,
now talking to `maplibre-gl` directly.

## 2. Architecture

- **`mapSymbol`** (in `keys.js`) is a `ShallowRef` provided immediately after
  `new Map()`, before the `load` event fires — same contract as
  `@indoorequal/vue-maplibre-gl`. `MapDraw.vue` relies on this to
  `addControl()` a mapbox-gl-draw control before `load`, so its `onAdd()`
  hook sees `map.loaded() === false` and attaches a `'load'` listener
  instead of falling into a 16ms polling fallback.
- **Popup DOM mounting** (`MglPopup.js`): the default slot renders into a
  plain `<div>` immediately; once mounted, that DOM node is handed to
  `popup.setDOMContent()`. maplibre physically moves the node into its
  popup container, but the node stays under Vue's vnode tree, so
  reactivity inside the slot keeps working.
- **Marker + Popup composition** (`MglMarker.js` / `MglPopup.js`): a marker
  only renders its default slot (used for a nested `MglPopup`) once
  `isMounted` is true, i.e. after the `Marker` instance exists and
  `markerSymbol` has been provided. This guarantees the popup's `setup()`
  finds an existing marker and calls `marker.setPopup()` instead of adding
  a standalone popup.
- **Style-change source/layer re-registration** (`MglGeoJsonSource.js` /
  `layers.js`): `MglMap#setStyle()` wipes all sources and layers. The
  source component re-adds itself on every `'style.load'` event and
  publishes the new `GeoJSONSource` instance via `sourceRefSymbol`; layer
  components watch that ref and re-`addLayer()` whenever it changes.
  `SourceLayerRegistry` (`keys.js`) lets a source remove its child layers
  before removing itself, since Vue runs a parent's `beforeUnmount` before
  its children's.
- **Control prop reactivity** (`controls.js`): unlike
  `@indoorequal/vue-maplibre-gl`'s `useControl` (which reads props once at
  creation), this module's `useControl` deep-watches the full props object
  and removes+recreates the control on any change (e.g. so
  `MglAttributionControl`'s `compact` prop tracks `$mq.mobile` across resizes
  without a `:key` remount). This does NOT change `AttributionControl`'s
  compact-on-load behavior — maplibre-gl always pairs the `compact` class
  with `compact-show` on (re)creation, so the control still renders expanded
  until the map is dragged or the control is clicked, same as upstream.
- **PMTiles** (`index.js`): the `pmtiles` protocol is registered once when
  this module loads. Style sources point at TileJSON URLs whose `tiles`
  entries use `pmtiles://` archive templates.
- **WebGL2** (`webgl.js`): `MglMap` checks for WebGL2 before creating the
  map. Without it, MapLibre would fall back to WebGL1 and draw only part
  of the style.

## 3. Map constructor options

Set on the `Map` constructor (`MglMap.js`):

| Option | Value | Why |
|---|---|---|
| `attributionControl` | `false` from Map/MiniMap | SOTLAS places its own attribution via `MglAttributionControl`. |

`setStyle` is called with `{ diff: false }` so a style object rebuilds the
map instead of patching the current style and dropping overlays.

## 4. Supported API surface

This is **not a general-purpose maplibre-gl wrapper**. Each component only
implements the props/emits/slots SOTLAS actually uses:

- `MglMap`: `mapStyle`, `bounds`, `fitBoundsOptions`, `center`, `zoom`,
  `dragRotate`, `attributionControl`; emits `map:load`,
  `map:click`, `map:contextmenu`, `map:moveend`, `map:idle` with payload
  `{ type, map, event }`.
- `MglPopup`: `coordinates`, `closeButton`, `closeOnClick`, `focusAfterOpen`,
  `anchor`, `offset`, `maxWidth`; emits `open`, `close`; default slot.
- `MglMarker`: `coordinates`; `marker` slot (custom icon element), default
  slot (for a nested `MglPopup`).
- `MglNavigationControl`, `MglGeolocateControl`, `MglScaleControl`,
  `MglAttributionControl`: the subset of props SOTLAS passes (see
  `controls.js`).
- `MglGeoJsonSource`: `sourceId`, `data`.
- `MglFillLayer`, `MglLineLayer`, `MglSymbolLayer`: `layerId`, `layout`, `paint`, `before`.

Adding a new prop/emit/component should follow the same pattern as the
existing ones (read the corresponding `@indoorequal/vue-maplibre-gl` source
under `node_modules/@indoorequal/vue-maplibre-gl/lib/` for the reference
behavior, then port only what's needed).
