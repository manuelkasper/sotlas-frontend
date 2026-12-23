<template>
  <div class="map-layout" ref="mapLayout">
    <MglMap v-if="showMap && activeMapStyle" :mapStyle="activeMapStyle" :bounds="bounds" :fitBoundsOptions="fitBoundsOptions" :center="center" :zoom="zoom" :dragRotate="false" :attributionControl="false" :apiKey="mapTilerApiKey" @map:load="onMapLoaded" @map:click="onMapClicked" @map:contextmenu="onMapRightClicked" @map:moveend="onMapMoveEnd">
      <MglGeolocateControl :positionOptions="{ enableHighAccuracy: true }" :fitBoundsOptions="{ maxZoom: 12.5 }" :trackUserLocation="true" position="top-right" />
      <MglNavigationControl position="top-right" :showCompass="false" />
      <MglScaleControl position="bottom-left" :unit="mapUnits" />
      <MglAttributionControl :compact="maptoolkitStyle ? false : $mq.mobile" position="bottom-right" />
      <a v-if="maptoolkitStyle" class="maptoolkit-logo" href="https://www.maptoolkit.org/" target="_blank" rel="noopener">
        <img src="https://www.maptoolkit.org/assets/maptoolkit-attribution.png" alt="Maptoolkit">
      </a>

      <!-- Note: these are not true Mapbox GL controls that get added via addControl(), as those don't mix well with Vue.js templating.
           Instead, we simply put all our custom non-Mapbox controls in the top left corner where they don't clash with any builtin controls. -->
      <div v-if="map" class="maplibregl-ctrl-top-left">
        <MapFilterControl ref="filterControl" position="top-left" @startFiltering="filtering = true" @stopFiltering="filtering = false" />
        <MapOptionsControl ref="optionsControl" position="top-left" />
        <MapSentinelControl ref="sentinelControl" />
        <MapDownloadControl position="top-left" />
      </div>

      <MglPopup v-if="loadingPopupCoordinates" key="loading" :coordinates="loadingPopupCoordinates" anchor="bottom" :focusAfterOpen="false">
        <div class="loading-ring-wrapper">
          <LoadingRing />
        </div>
      </MglPopup>

      <SummitPopup v-if="summit" :summit="summit" :lastSpot="lastSummitSpot" :nextAlert="nextSummitAlert" :max-width="'600px'" @close="onPopupClosed" />

      <MapRoute v-for="route in persistentRoutes" :key="route.id" :route="route" />

      <MapInfoPopup v-if="infoCoordinates !== null" :coordinates="infoCoordinates" @close="infoCoordinates = null" />

      <MapDraw ref="draw" />

      <MapWebcams v-if="mapOptions.webcams" />

      <MapTerminator v-if="mapOptions.terminator" />

      <MapSentinel2 v-if="map && $store.state.sentinel2" :map="map" />
    </MglMap>
    <div v-if="zoomWarning || sentinelZoomWarning" class="zoom-warnings">
      <div v-if="zoomWarning" class="zoom-warning">Zoom in to see all filtered/spotted summits</div>
      <div v-if="sentinelZoomWarning" class="zoom-warning">Zoom in to see Sentinel-2 imagery</div>
    </div>
    <MapKeyFailedInfo v-if="mapTilerApiKeyFailed" />
    <b-loading :is-full-page="false" :model-value="(filtering || !showMap || !activeMapStyle) && !mapTilerApiKeyFailed" />
  </div>
</template>

<script>
import { computed } from 'vue'
import axios from 'axios'
import utils from '../mixins/utils.js'
import smptracks from '../mixins/smptracks.js'
import mapstyle from '../mixins/mapstyle.js'
import longtouch from '../mixins/longtouch.js'
import reportMapSession from '../mapsession.js'
import { MIN_ZOOM as SENTINEL2_MIN_ZOOM } from '../sentinel2.js'

import { MglMap, MglPopup, MglNavigationControl, MglGeolocateControl, MglScaleControl, MglAttributionControl } from '../mapgl'
import MapFilterControl from '../components/MapFilterControl.vue'
import MapOptionsControl from '../components/MapOptionsControl.vue'
import MapSentinelControl from '../components/MapSentinelControl.vue'
import MapDownloadControl from '../components/MapDownloadControl.vue'
import LoadingRing from '../components/LoadingRing.vue'
import SummitPopup from '../components/SummitPopup.vue'
import MapRoute from '../components/MapRoute.vue'
import MapInfoPopup from '../components/MapInfoPopup.vue'
import MapDraw from '../components/MapDraw.vue'
import MapWebcams from '../components/MapWebcams.vue'
import MapTerminator from '../components/MapTerminator.vue'
import MapSentinel2 from '../components/MapSentinel2.vue'
import MapKeyFailedInfo from '../components/MapKeyFailedInfo.vue'

export default {
  name: 'Map',
  components: {
    MglMap, MglPopup, MglNavigationControl, MglGeolocateControl, MglScaleControl, MglAttributionControl, MapFilterControl, MapOptionsControl, MapSentinelControl, MapDownloadControl, LoadingRing, SummitPopup, MapRoute, MapInfoPopup, MapDraw, MapWebcams, MapTerminator, MapSentinel2, MapKeyFailedInfo
  },
  mixins: [utils, smptracks, mapstyle, longtouch],
  mounted () {
    // Check for summit code or coordinates first; if present, start map right there
    if (this.$route.params.summitCode) {
      this.fetchSummit(this.$route.params.summitCode)
        .then(summit => {
          if (summit) {
            this.bounds = [[summit.coordinates.longitude, summit.coordinates.latitude], [summit.coordinates.longitude, summit.coordinates.latitude]]
            this.fitBoundsOptions = this.makeFitBoundsOptions()
          }
          this.showMap = true
        })
    } else if (this.$route.params.coordinates) {
      this.center = this.$route.params.coordinates.split(/,/).reverse()
      if (this.$route.params.zoom) {
        this.zoom = parseFloat(this.$route.params.zoom)
      }
      this.showMap = true
    } else if (this.$route.params.region) {
      this.getRegionBounds(this.$route.params.region)
        .then(bounds => {
          this.bounds = bounds
          this.fitBoundsOptions = { animate: false, padding: { left: 60, top: 40, right: 60, bottom: 40 } }
          this.showMap = true
        })
    } else {
      if (localStorage.getItem('bounds')) {
        try {
          this.bounds = JSON.parse(localStorage.getItem('bounds'))
        } catch (e) {}
        this.showMap = true
      } else {
        axios.get(import.meta.env.VITE_API_URL + '/my_coordinates')
          .then(response => {
            if (response.data.latitude && response.data.longitude) {
              this.center = [response.data.longitude, response.data.latitude]
              this.zoom = 8
            } else {
              this.bounds = [[186, 75], [-172, -59]]
            }
          })
          .finally(() => {
            this.showMap = true
          })
      }
    }
  },
  props: {
    clickFuzz: {
      type: Number,
      default: 10
    }
  },
  data () {
    return {
      map: null,
      showMap: false,
      bounds: undefined,
      fitBoundsOptions: undefined,
      center: undefined,
      zoom: 14,
      loadingPopupCoordinates: null,
      summit: null,
      leavingRoute: false,
      zoomWarning: false,
      sentinelZoomWarning: false,
      filtering: false,
      infoCoordinates: null,
      persistentRoutes: [],
      loadMapStyle: true
    }
  },
  watch: {
    '$route' (to, from) {
      this.updateRoute()
    },
    summit () {
      if (!this.summit) {
        return
      }
      if (!this.isSummitValid(this.summit)) {
        this.$refs.optionsControl.showInactive()
      }
      this.persistentRoutes = []
    },
    routes () {
      if (this.routes.length !== 0) {
        this.persistentRoutes = this.routes
      }
    },
    mapOptions: {
      handler (newValue) {
        this.updateLayers(this.map)
      },
      deep: true
    },
    '$store.state.sentinel2' () {
      if (this.map) {
        this.updateZoomWarnings(this.map.getZoom())
      }
    }
  },
  computed: {
    lastSummitSpot () {
      if (!this.summit) {
        return null
      }

      let spots = this.$store.state.spots.filter(spot => {
        return (spot.summit.code === this.summit.code)
      }).sort((a, b) => {
        if (a.timeStamp > b.timeStamp) {
          return -1
        } else if (a.timeStamp < b.timeStamp) {
          return 1
        } else {
          return 0
        }
      })
      if (spots.length > 0) {
        return spots[0]
      } else {
        return null
      }
    },
    nextSummitAlert () {
      if (!this.summit) {
        return null
      }

      let alerts = this.$store.state.alerts.filter(alert => {
        return (alert.summit.code === this.summit.code)
      }).sort((a, b) => {
        if (a.dateActivated > b.dateActivated) {
          return 1
        } else if (a.dateActivated < b.dateActivated) {
          return -1
        } else {
          return 0
        }
      })
      if (alerts.length > 0) {
        return alerts[0]
      } else {
        return null
      }
    },
    mapOptions () {
      return this.$store.state.mapOptions
    }
  },
  methods: {
    applyStyleOverrides () {
      if (!this.map?.getStyle()) return
      this.updateLayers(this.map)
      // Invisible in the style; shown so summit circles stay clickable at every zoom.
      if (this.map.getLayer('summits_circles_all')) {
        this.map.setLayoutProperty('summits_circles_all', 'visibility', 'visible')
      }
    },
    onMapLoaded (event) {
      this.map = event.map
      this.map.touchZoomRotate.disableRotation();
      ['summits_circles_all', 'summits_circles', 'summits_inactive_circles'].forEach(layer => {
        this.map.on('mouseenter', layer, () => {
          if (!this.$refs.draw.isDrawing()) {
            this.map.getCanvas().style.cursor = 'pointer'
          }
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
      this.updateRoute()

      reportMapSession('map', this.map.getMaptilerSessionId())
      this.updateZoomWarnings(this.map.getZoom())
    },
    onMapMoveEnd (event) {
      localStorage.setItem('bounds', JSON.stringify(event.map.getBounds().toArray()))
      this.updateMapURL()

      const center = event.map.getCenter()
      this.$store.commit('setMapCenter', { latitude: center.lat, longitude: center.lng })

      this.updateZoomWarnings(event.map.getZoom())
    },
    updateZoomWarnings (zoom) {
      this.zoomWarning = (zoom < 3 && (this.$refs.filterControl?.isActive() || this.$refs.optionsControl?.spotsShown()))
      this.sentinelZoomWarning = this.$store.state.sentinel2 && zoom < SENTINEL2_MIN_ZOOM
    },
    onMapClicked (event) {
      if (this.$refs.draw.isDrawing() || event.event.originalEvent.hitMarker) {
        return
      }

      // Search for summit circles with some padding/fuzz to make it easier to hit on mobile devices
      let point = event.event.point
      let bbox = [[point.x - this.clickFuzz, point.y - this.clickFuzz], [point.x + this.clickFuzz, point.y + this.clickFuzz]]
      let features = this.map.queryRenderedFeatures(bbox, { layers: ['summits_circles_all', 'summits_circles', 'summits_inactive_circles'] })

      if (features.length === 0) {
        // User probably clicked outside any features; close any controls
        this.$refs.filterControl.close()
        this.$refs.optionsControl.close()
        this.$refs.sentinelControl.close()
        if (!this.summit) {
          this.persistentRoutes = []
        }
        return
      }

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

      if (chosenFeature) {
        this.handleSummitClick(chosenFeature)
      }
    },
    onMapRightClicked (event) {
      this.infoCoordinates = {
        latitude: event.event.lngLat.lat,
        longitude: event.event.lngLat.lng
      }
    },
    updateRoute () {
      if (!this.$route.path.startsWith('/map') || this.lastSetUrl === this.$route.path) {
        this.lastSetUrl = null
        return
      }

      this.$nextTick(() => {
        this.map.resize()
      })

      if (this.$route.params.summitCode) {
        this.jumpToSummitCode(this.$route.params.summitCode)
        return
      } else if (this.$route.params.coordinates) {
        let coords = this.$route.params.coordinates.split(/,/).reverse()
        this.map.jumpTo({
          center: coords,
          zoom: this.$route.params.zoom ? parseFloat(this.$route.params.zoom) : 14
        })
        if (this.$route.query.popup) {
          this.infoCoordinates = {
            latitude: parseFloat(coords[1]),
            longitude: parseFloat(coords[0])
          }
        }
      } else if (this.$route.params.region) {
        this.getRegionBounds(this.$route.params.region)
          .then(bounds => {
            this.map.fitBounds(bounds, { animate: true, padding: { left: 60, top: 40, right: 60, bottom: 40 } })
          })
      }

      // Additionally a hash with summit code may be provided to open the popup
      let matches = window.location.hash.match('^#/summits/(.+)$')
      if (matches && (this.summit === null || matches[1] !== this.summit.code)) {
        this.fetchSummit(matches[1])
          .then(summit => {
            this.summit = summit
          })
      }
    },
    onPopupClosed () {
      this.summit = null
      this.updateMapURL()
    },
    handleSummitClick (feature) {
      this.loadingPopupCoordinates = feature.geometry.coordinates
      this.summit = null
      this.fetchSummit(feature.properties.code)
        .then(summit => {
          this.loadingPopupCoordinates = null
          this.summit = summit
          this.updateMapURL()
        })
    },
    fetchSummit (summitCode) {
      return axios.get(import.meta.env.VITE_API_URL + '/summits/' + summitCode)
        .then(response => {
          let summit = response.data
          summit.photo = null
          return summit
        })
    },
    fetchAssociation (associationCode) {
      return axios.get(import.meta.env.VITE_API_URL + '/associations/' + associationCode)
        .then(response => {
          return response.data
        })
    },
    getRegionBounds (region) {
      let assocReg = region.split('/')
      return this.fetchAssociation(assocReg[0])
        .then(association => {
          let region = association.regions.find(el => el.code === assocReg[1])
          if (region) {
            // Add padding to bounds
            let padding = 1 // km
            region.bounds[0][0] -= padding / (Math.cos(region.bounds[0][1] * Math.PI / 180) * 111.32)
            region.bounds[0][1] -= padding / 111.32
            region.bounds[1][0] += padding / (Math.cos(region.bounds[0][1] * Math.PI / 180) * 111.32)
            region.bounds[1][1] += padding / 111.32
            return region.bounds
          }
        })
    },
    jumpToSummitCode (summitCode) {
      if (this.summit != null && summitCode === this.summit.code) {
        return
      }

      this.fetchSummit(summitCode)
        .then(summit => {
          if (!summit) {
            return
          }

          this.jumpToSummit(summit)
        })
    },
    jumpToSummit (summit) {
      this.map.fitBounds([[summit.coordinates.longitude, summit.coordinates.latitude], [summit.coordinates.longitude, summit.coordinates.latitude]], this.makeFitBoundsOptions())
      this.summit = summit
    },
    updateMapURL () {
      if (this.map) {
        let url = '/map/coordinates/' + this.map.getCenter().toArray().reverse().map(a => { return a.toFixed(6) }).join(',') + '/' + this.map.getZoom().toFixed(1)
        let hash = ''
        if (this.summit && this.summit.code) {
          hash = '#/summits/' + this.summit.code
        }
        let path = url + hash
        if (!this.leavingRoute && this.$router.currentRoute.path !== path) {
          this.lastSetUrl = url
          this.$router.replace({ path, query: this.$router.currentRoute.query })
        }
      }
    },
    makeFitBoundsOptions () {
      let offsetY = 0
      let assumedPopupHeight = 430
      let mapHeight = this.$refs.mapLayout.clientHeight
      if (mapHeight < (assumedPopupHeight * 2)) {
        // Popup probably won't fit the screen vertically if we center the map on the summit, so we shift the map down
        offsetY = Math.max(0, Math.min(assumedPopupHeight - mapHeight / 2, mapHeight / 4 - 20))
      }
      return { offset: [0, offsetY], maxZoom: 14, animate: false }
    }
  },
  provide () {
    return {
      map: computed(() => this.map)
    }
  },
  beforeRouteEnter (to, from, next) {
    next(vm => {
      vm.leavingRoute = false
      document.title = 'Map - SOTLAS'
    })
  },
  beforeRouteLeave (to, from, next) {
    if (!to.path.match(/^\/map/)) {
      this.leavingRoute = true
    }
    next()
  },
  beforeUnmount () {
    this.map?.off('style.load', this.applyStyleOverrides)
  }
}
</script>

<style scoped>
.map-layout {
  position: absolute;
  touch-action: manipulation;
  top: 3.25rem;
  right: 0;
  bottom: 0;
  left: 0;
}
.loading-ring-wrapper {
  margin: 1rem 0.5rem 0.5rem 0.5rem;
}
.zoom-warnings {
  position: absolute;
  left: 50%;
  top: 1.5rem;
  transform: translate(-50%, 0);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  pointer-events: none;
}
.zoom-warning {
  background-color: #feffd2;
  padding: 0.2em 0.5em;
  border-radius: 0.5em;
  text-align: center;
  opacity: 0.9;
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
