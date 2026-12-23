<template>
  <div class="mini-map">
    <MglMap v-if="(mapCenter || bounds) && activeMapStyle" :key="mapKey"
      :mapStyle="activeMapStyle" :bounds="bounds" :fitBoundsOptions="fitBoundsOptions" :center="mapCenter" :zoom="12.5"
      :attributionControl="false" :apiKey="mapTilerApiKey" @map:load="onMapLoaded" @map:click="onMapClicked" @map:contextmenu="onMapRightClicked"
      @map:idle="onMapIdle">
      <MglGeolocateControl v-if="!$mq.mobile || isEnlarged" :positionOptions="{ enableHighAccuracy: true }"
        :fitBoundsOptions="{ maxZoom: 12.5 }" :trackUserLocation="true" position="top-right" />
      <MglNavigationControl v-if="!$mq.mobile" position="top-right" :showCompass="false" />
      <MglScaleControl v-if="!$mq.mobile || isEnlarged" position="bottom-left" :unit="mapUnits" />
      <div v-if="canEnlarge" class="maplibregl-ctrl-top-left">
        <MapEnlargeControl :isEnlarged="isEnlarged" @enlarge="$emit('enlarge')" />
      </div>
      <MglAttributionControl :compact="maptoolkitStyle ? false : $mq.mobile" position="bottom-right" />
      <a v-if="maptoolkitStyle" class="maptoolkit-logo" href="https://www.maptoolkit.org/" target="_blank" rel="noopener">
        <img src="https://www.maptoolkit.org/assets/maptoolkit-attribution.png" alt="Maptoolkit">
      </a>

      <MapRoute v-for="route in routes" :key="route.id" :route="route" />
      <MapPhoto v-for="photo in mapPhotos" :key="photo.filename" :summit="summit" :photo="photo"
        @photoClicked="photo => $emit('photoClicked', photo)" />
      <MapInfoPopup v-if="infoCoordinates !== null" :coordinates="infoCoordinates" @close="infoCoordinates = null" />
      <MapWebcams v-if="mapOptions.webcams" size="is-small" />
      <div v-if="zoomWarningVisible" class="zoom-warning">Zoom in to see all activations</div>
    </MglMap>
    <MapKeyFailedInfo v-if="mapTilerApiKeyFailed" />
    <b-loading class="mini-map-loading" :is-full-page="false" :model-value="!activeMapStyle && !mapTilerApiKeyFailed" />
  </div>
</template>

<script>
import { computed } from 'vue'
import { MglMap, MglGeolocateControl, MglNavigationControl, MglScaleControl, MglAttributionControl } from '../mapgl'
import MapRoute from './MapRoute.vue'
import MapPhoto from './MapPhoto.vue'
import MapInfoPopup from './MapInfoPopup.vue'
import MapEnlargeControl from './MapEnlargeControl.vue'
import MapWebcams from './MapWebcams.vue'
import mapstyle from '../mixins/mapstyle.js'
import utils from '../mixins/utils.js'
import longtouch from '../mixins/longtouch.js'
import reportMapSession from '../mapsession.js'
import MapKeyFailedInfo from './MapKeyFailedInfo.vue'

export default {
  name: 'MiniMap',
  props: {
    summit: Object,
    routes: {
      type: Array,
      default: () => { return [] }
    },
    filter: Array,
    bounds: Array,
    isEnlarged: Boolean,
    zoomWarning: Boolean,
    showInactiveSummits: Boolean,
    canEnlarge: Boolean,
    overviewMap: Boolean
  },
  components: {
    MglMap, MglGeolocateControl, MglNavigationControl, MapEnlargeControl, MglScaleControl, MglAttributionControl, MapRoute, MapPhoto, MapInfoPopup, MapWebcams, MapKeyFailedInfo
  },
  mixins: [utils, mapstyle, longtouch],
  watch: {
    summit: {
      immediate: true,
      handler () {
        this.highlightCurrentSummit()
      }
    },
    mapOptions: {
      handler (newValue) {
        this.updateLayers(this.map)
      },
      deep: true
    }
  },
  computed: {
    mapCenter () {
      if (this.summit && this.summit.coordinates) {
        return [this.summit.coordinates.longitude, this.summit.coordinates.latitude]
      } else {
        return undefined
      }
    },
    mapPhotos () {
      if (!this.summit || !this.summit.photos) {
        return []
      }
      return this.summit.photos.filter(photo => {
        if (photo.coordinates === undefined) {
          return false
        }
        if (photo.positioningError && photo.positioningError > 100) {
          return false
        }
        return true
      })
    },
    fitBoundsOptions () {
      return { padding: { left: 60, top: 40, right: 60, bottom: 40 }, maxZoom: 12 }
    },
    mapOptions () {
      // Filter user map options; we don't need regions and spots here
      if (this.overviewMap) {
        return {
          contours: this.$store.state.mapOptions.contours,
          hillshading: this.$store.state.mapOptions.hillshading,
          inactive: this.showInactiveSummits
        }
      }

      let mapOptions = { ...this.$store.state.mapOptions }
      mapOptions.spots = false
      mapOptions.regions = false
      mapOptions.inactive = this.showInactiveSummits
      return mapOptions
    },
    mapKey () {
      if (this.summit) {
        return this.summit.code
      } else {
        return undefined
      }
    }
  },
  provide () {
    return {
      map: computed(() => this.map)
    }
  },
  methods: {
    applyStyleOverrides () {
      if (!this.map?.getStyle()) return
      for (const id of ['summits_circles', 'summits_names', 'summits_activations', 'summits_inactive_circles', 'summits_inactive_names']) {
        if (this.map.getLayer(id)) this.map.setFilter(id, this.filter)
      }
      this.updateLayers(this.map)
      this.highlightCurrentSummit()
    },
    highlightCurrentSummit () {
      if (!this.map?.getLayer('summits_selected') || !this.summit || !this.summit.code) {
        return
      }

      this.map.setFilter('summits_selected', ['==', 'code', this.summit.code])
    },
    onMapLoaded (event) {
      this.map = event.map
      this.map.touchZoomRotate.disableRotation()
      this.$nextTick(() => {
        this.map.resize()
      });
      ['summits_circles', 'summits_inactive_circles'].forEach(layer => {
        this.map.on('mouseenter', layer, () => {
          this.map.getCanvas().style.cursor = 'pointer'
        })
        this.map.on('mouseleave', layer, () => {
          this.map.getCanvas().style.cursor = ''
        })
      })

      this.applyStyleOverrides()
      this.map.on('style.load', this.applyStyleOverrides)

      this.installLongTouchHandler(this.map, (e) => {
        this.infoCoordinates = {
          latitude: e.lngLat.lat,
          longitude: e.lngLat.lng
        }
      })

      // Workaround to let users scroll page on mobile devices without inadvertently
      // panning the map, while still being able to pan it with two fingers
      // See also: https://github.com/mapbox/mapbox-gl-js/issues/2618
      if (this.$mq.mobile) {
        this.map.on('touchstart', (e) => {
          if (this.isEnlarged) {
            this.map.dragPan.enable()
            return
          }

          let oe = e.originalEvent
          if (oe && 'touches' in oe) {
            if (oe.touches.length > 1) {
              oe.stopImmediatePropagation()
              this.map.dragPan.enable()
            } else {
              this.map.dragPan.disable()
            }
          }
        })
        this.map.dragPan.disable()
      }
      this.highlightCurrentSummit()

      reportMapSession('mini', this.map.getMaptilerSessionId())
    },
    onMapClicked (event) {
      if (event.event.originalEvent.hitMarker) {
        return
      }

      // Search for summit circles with some padding/fuzz to make it easier to hit on mobile devices
      let point = event.event.point
      let bbox = [[point.x - 10, point.y - 10], [point.x + 10, point.y + 10]]
      let features = this.map.queryRenderedFeatures(bbox, { layers: ['summits_circles', 'summits_inactive_circles'] })

      if (features.length > 0) {
        // Find the summit closest to where the user tapped
        let minDistance = null
        let chosenFeature = null
        features.forEach(feature => {
          let projected = this.map.project(feature.geometry.coordinates)
          let distance = Math.pow(projected.x - point.x, 2) + Math.pow(projected.y - point.y, 2)
          if (minDistance === null || distance < minDistance) {
            minDistance = distance
            chosenFeature = feature
          }
        })

        if (chosenFeature && chosenFeature.properties.code) {
          if (this.summit && chosenFeature.properties.code === this.summit.code) {
            this.$router.push('/map/summits/' + chosenFeature.properties.code)
          } else {
            this.$router.push('/summits/' + chosenFeature.properties.code)
          }
        }
      }
    },
    onMapRightClicked (event) {
      this.infoCoordinates = {
        latitude: event.event.lngLat.lat,
        longitude: event.event.lngLat.lng
      }
    },
    onMapIdle () {
      if (this.map) {
        this.zoomWarningVisible = (this.map.getZoom() < 3) && this.zoomWarning
      }
    },
    resize () {
      this.$nextTick(() => {
        if (this.map) {
          this.map.resize()
        }
      })
    },
    easeTo (coordinates, zoom) {
      if (this.map) {
        this.map.easeTo({
          center: coordinates,
          zoom
        })
      }
    }
  },
  beforeUnmount () {
    this.map?.off('style.load', this.applyStyleOverrides)
  },
  data () {
    return {
      map: null,
      infoCoordinates: null,
      zoomWarningVisible: false,
      loadMapStyle: true
    }
  }
}
</script>

<style scoped>
/* Class rather than an inline style so a parent can set position:fixed
   when the map is enlarged. An inline position would win that override. */
.mini-map {
  position: relative;
}
:deep(.maplibregl-canvas-container.maplibregl-interactive) {
  cursor: auto;
}
.zoom-warning {
  position: absolute;
  left: 50%;
  top: 1.5rem;
  transform: translate(-50%, 0);
  background-color: #feffd2;
  padding: 0.2em 0.5em;
  border-radius: 0.5em;
  text-align: center;
  opacity: 0.9;
}
.mini-map-loading {
  position: relative;
  width: 100%;
  height: 100%;
}
.maptoolkit-logo {
  position: absolute;
  left: 8px;
  bottom: 36px;
  z-index: 2;
  line-height: 0;
}
.maptoolkit-logo img {
  height: 24px;
  display: block;
}
</style>
