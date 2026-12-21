<template>
  <div :class="{ 'maplibregl-ctrl-group': true, 'maplibregl-ctrl': true, 'maplibre-gl-map-options-container': true }" data-theme="light">
    <b-tooltip class="info-tooltip" type="is-info" position="is-right" :active="!infoTooltipShown" always animated multilined>
      <template #content>
        <p class="tip-title">Maps from these countries</p>
        <div class="tip-flags">
          <CountryFlag v-for="code in tipCountries" :key="code" :country="code" :shadow="false" />
        </div>
        <p class="tip-body">Plus webcams and other layers.</p>
      </template>
      <button :class="{ 'maplibregl-ctrl-icon': true, 'maplibre-gl-map-options': true }" type="button" title="Map options" @click="openCloseMapOptions" />
    </b-tooltip>
    <div v-if="open" class="map-options-container">
      <div class="map-option map-type-option" :class="{ 'has-raster-opacity': mapTypes[mapType].raster }">
        <b-dropdown v-model="mapType" class="map-type-menu" aria-role="list" scrollable max-height="70vh" position="is-bottom-right" mobile-modal @active-change="scrollMapTypeIntoView">
          <template #trigger>
            <b-button class="map-type-trigger">
              <span class="map-type-mark">
                <CountryFlag v-if="currentMapGroupCode" :country="currentMapGroupCode" :shadow="false" />
                <font-awesome-icon v-else :icon="['far', 'globe']" class="map-type-globe" aria-label="World" />
              </span>
              <span class="map-type-name">{{ mapTypes[mapType].name }}</span>
              <b-icon class="map-type-caret" icon="angle-down" size="is-small" />
            </b-button>
          </template>
          <template v-for="group in mapTypeGroups" :key="group.label">
            <b-dropdown-item custom disabled :focusable="false" class="map-type-row map-type-group">
              <span class="map-type-mark">
                <CountryFlag v-if="group.code" :country="group.code" :shadow="false" />
                <font-awesome-icon v-else :icon="['far', 'globe']" class="map-type-globe" aria-label="World" />
              </span>
              <span>{{ group.label }}</span>
            </b-dropdown-item>
            <b-dropdown-item v-for="entry in group.types" :key="entry.type" :value="entry.type" class="map-type-row" aria-role="listitem">
              <span class="map-type-mark" aria-hidden="true"></span>
              <span>{{ entry.attrs.name }}</span>
            </b-dropdown-item>
          </template>
        </b-dropdown>
        <div v-if="mapTypes[mapType].raster" class="raster-opacity-option">
          <div class="raster-opacity-label">
            <span>Map opacity</span>
            <span>{{ rasterOpacityPercent }}%</span>
          </div>
          <b-slider v-model="rasterOpacityPercent" :min="0" :max="100" :step="5" size="is-small" :tooltip="false" aria-label="Map opacity" />
        </div>
      </div>
      <div class="map-option">
        <b-field grouped>
          <b-checkbox v-model="mapOptions.regions" size="is-small" @update:model-value="setMapOption('regions', $event)">Regions</b-checkbox>
        </b-field>
        <b-field v-if="mapTypes[mapType].contours" grouped>
          <b-checkbox v-model="mapOptions.contours" size="is-small" @update:model-value="setMapOption('contours', $event)">Contour lines</b-checkbox>
        </b-field>
        <b-field v-if="mapTypes[mapType].hillshading" grouped>
          <b-checkbox v-model="mapOptions.hillshading" size="is-small" @update:model-value="setMapOption('hillshading', $event)">Hillshading</b-checkbox>
        </b-field>
        <b-field grouped>
          <b-checkbox v-model="mapOptions.az" size="is-small" @update:model-value="setMapOption('az', $event)">
            Activation zones
            <b-icon pack="fas" icon="info-circle" size="is-small" type="is-info" @click="showActivationZoneInfo" />
          </b-checkbox>
        </b-field>
        <b-field v-if="mapTypes[mapType].slope_classes" grouped>
          <b-checkbox v-model="mapOptions.slope_classes" size="is-small" @update:model-value="setMapOption('slope_classes', $event)">Slope classes
            <b-icon pack="fas" icon="info-circle" size="is-small" type="is-info" @click="showSlopeClassesInfo" />
          </b-checkbox>
        </b-field>
        <div v-if="worldSlopeClasses" class="slope-resolution-option">
          <div class="slope-resolution-label">
            <span>Slope resolution</span>
            <span>{{ slopeResolution }} m</span>
          </div>
          <b-slider v-model="slopeResolution" :min="1" :max="10" :step="1" size="is-small" :tooltip="false" :disabled="!mapOptions.slope_classes" aria-label="Slope resolution" />
        </div>
        <b-field v-if="mapTypes[mapType].snow_depth" grouped>
          <b-checkbox v-model="mapOptions.snow_depth" size="is-small" @update:model-value="setMapOption('snow_depth', $event)">Snow depth
            <b-icon pack="fas" icon="info-circle" size="is-small" type="is-info" @click="showSnowDepthInfo" />
          </b-checkbox>
        </b-field>
        <b-field grouped>
          <b-checkbox v-model="mapOptions.terminator" size="is-small" @update:model-value="setMapOption('terminator', $event)">
            Day/night terminator
            <b-icon pack="fas" icon="info-circle" size="is-small" type="is-info" @click="showTerminatorInfo" />
          </b-checkbox>
        </b-field>
      </div>
      <div class="map-option" v-if="mapTypes[mapType].difficulty || mapTypes[mapType].skiing || mapTypes[mapType].snowshoe || mapTypes[mapType].wildlife">
        <b-field v-if="mapTypes[mapType].difficulty" grouped>
          <b-checkbox v-model="mapOptions.difficulty" size="is-small" @update:model-value="setMapOption('difficulty', $event)">
            Hiking difficulty
            <b-icon pack="fas" icon="info-circle" size="is-small" type="is-info" @click="showHikingDifficultyInfo" />
          </b-checkbox>
        </b-field>
        <b-field v-if="mapTypes[mapType].skiing" grouped>
          <b-checkbox v-model="mapOptions.skiing" size="is-small" @update:model-value="setMapOption('skiing', $event)">Ski routes</b-checkbox>
        </b-field>
        <b-field v-if="mapTypes[mapType].snowshoe" grouped>
          <b-checkbox v-model="mapOptions.snowshoe" size="is-small" @update:model-value="setMapOption('snowshoe', $event)">Snowshoe routes</b-checkbox>
        </b-field>
        <b-field v-if="mapTypes[mapType].wildlife" grouped>
          <b-checkbox v-model="mapOptions.wildlife" size="is-small" @update:model-value="setMapOption('wildlife', $event)">Wildlife reserves and areas</b-checkbox>
        </b-field>
      </div>
      <div class="map-option">
        <b-field grouped>
          <b-checkbox v-model="mapOptions.spots" size="is-small" @update:model-value="setMapOption('spots', $event)">Recent spots</b-checkbox>
        </b-field>
        <b-field class="alert-days" grouped>
          <b-checkbox v-model="mapOptions.alerts" size="is-small" @update:model-value="setMapOption('alerts', $event)">Alerts for next</b-checkbox>
          <b-input v-model="mapOptions.alertDays" size="is-small" type="number" min="1" :disabled="!mapOptions.alerts" @update:model-value="setMapOption('alertDays', $event)" />
          <div class="tlabel">day(s)</div>
        </b-field>
        <b-field grouped>
          <b-checkbox v-model="mapOptions.inactive" size="is-small" @update:model-value="setMapOption('inactive', $event)">Inactive summits</b-checkbox>
        </b-field>
      </div>
      <div class="map-option">
        <b-field grouped>
          <b-checkbox v-model="mapOptions.webcams" size="is-small" @update:model-value="setMapOption('webcams', $event)"><b-icon pack="fas" icon="camera-home" size="is-small" /> Webcams</b-checkbox>
        </b-field>
        <b-field grouped>
          <b-radio v-model="mapOptions.webcamsType" size="is-small" native-value="daylight" :disabled="!mapOptions.webcams" @update:model-value="setMapOption('webcamsType', $event)">Daylight</b-radio>
          <b-radio v-model="mapOptions.webcamsType" size="is-small" native-value="current" :disabled="!mapOptions.webcams" @update:model-value="setMapOption('webcamsType', $event)">Current</b-radio>
        </b-field>
      </div>
    </div>
  </div>
</template>

<script>
import moment from 'moment'
import mapstyle from '../mixins/mapstyle.js'
import prefs from '../mixins/prefs.js'
import CountryFlag from './CountryFlag.vue'

const RECENT_SPOT_AGE = 30 * 60 * 1000
const MAX_ALERT_AGE = 3 * 60 * 60 * 1000

export default {
  name: 'MapOptionsControl',
  components: { CountryFlag },
  inject: ['map'],
  mixins: [mapstyle, prefs],
  prefs: {
    key: 'mapOptionsControl',
    props: ['infoTooltipShown']
  },
  data () {
    return {
      open: false,
      infoTooltipShown: false
    }
  },
  created () {
    // Load before first render so a previously dismissed tooltip never flashes.
    this.loadPrefs()
  },
  mounted () {
    // setStyle wipes runtime filters. This control mounts only after the
    // first load, so the listener covers later style changes.
    this.map.on('style.load', this.updateRecentSpots)
    this.map.on('style.load', this.updateAlerts)
  },
  beforeUnmount () {
    this.map?.off('style.load', this.updateRecentSpots)
    this.map?.off('style.load', this.updateAlerts)
  },
  computed: {
    recentSpots () {
      let now = moment.utc()
      return this.$store.state.spots.filter(spot => {
        return (now.diff(spot.timeStamp) < RECENT_SPOT_AGE)
      }).map(spot => {
        return spot.summit.code
      })
    },
    alerts () {
      let now = moment.utc()
      return this.$store.state.alerts.filter(alert => {
        let alertAge = now.diff(alert.dateActivated)
        return (alertAge < MAX_ALERT_AGE && -alertAge <= this.mapOptions.alertDays * 24 * 60 * 60 * 1000)
      }).map(alert => {
        return alert.summit.code
      })
    },
    mapType: {
      get () {
        if (!this.mapTypes[this.$store.state.mapType]) {
          return Object.keys(this.mapTypes)[0]
        } else {
          return this.$store.state.mapType
        }
      },
      set (newMapType) {
        this.$store.commit('setMapType', newMapType)
      }
    },
    mapOptions () {
      return this.$store.state.mapOptions
    },
    rasterOpacityPercent: {
      get () {
        const value = Number(this.mapOptions.rasterOpacity)
        if (!Number.isFinite(value)) return 75
        return Math.round(Math.min(1, Math.max(0, value)) * 100)
      },
      set (percent) {
        this.setMapOption('rasterOpacity', percent / 100)
      }
    },
    worldSlopeClasses () {
      return this.mapTypes[this.mapType].slope_classes && this.mapTypes[this.mapType].group === 'World'
    },
    slopeResolution: {
      get () {
        const value = Math.round(Number(this.mapOptions.slopeResolution))
        if (!Number.isFinite(value)) return 5
        return Math.min(10, Math.max(1, value))
      },
      set (resolution) {
        this.setMapOption('slopeResolution', resolution)
      }
    },
    tipCountries () {
      return this.mapTypeGroups.map(group => group.code).filter(Boolean)
    },
    currentMapGroupCode () {
      return this.mapTypes[this.mapType].groupCode || null
    }
  },
  watch: {
    recentSpots: {
      handler () {
        this.updateRecentSpots()
      },
      immediate: true
    },
    alerts: {
      handler () {
        this.updateAlerts()
      },
      immediate: true
    },
    mapOptions: {
      handler () {
        this.updateRecentSpots()
        this.updateAlerts()
      },
      deep: true
    },
    open () {
      if (this.open) this.infoTooltipShown = true
    }
  },
  methods: {
    showInactive () {
      this.$store.commit('setMapOption', { option: 'inactive', value: true })
    },
    close () {
      this.open = false
    },
    updateRecentSpots () {
      if (!this.map?.getLayer('summits_highlight')) return
      if (this.mapOptions.spots) {
        this.map.setFilter('summits_highlight', ['in', 'code', ...this.recentSpots])
      } else {
        this.map.setFilter('summits_highlight', ['in', 'code'])
      }
    },
    updateAlerts () {
      if (!this.map?.getLayer('summits_highlight_alerts')) return
      if (this.mapOptions.alerts) {
        this.map.setFilter('summits_highlight_alerts', ['in', 'code', ...this.alerts])
      } else {
        this.map.setFilter('summits_highlight_alerts', ['in', 'code'])
      }
    },
    spotsShown () {
      return this.mapOptions.spots
    },
    alertsShown () {
      return this.mapOptions.alerts
    },
    openCloseMapOptions () {
      this.open = !this.open
    },
    scrollMapTypeIntoView (active) {
      if (!active) return
      this.$nextTick(() => {
        const item = this.$el.querySelector('.map-type-menu .dropdown-item.is-active')
        const menu = item && item.closest('.dropdown-content')
        if (!item || !menu) return
        const itemRect = item.getBoundingClientRect()
        const menuRect = menu.getBoundingClientRect()
        if (itemRect.top < menuRect.top) menu.scrollTop += itemRect.top - menuRect.top
        else if (itemRect.bottom > menuRect.bottom) menu.scrollTop += itemRect.bottom - menuRect.bottom
      })
    },
    setMapOption (option, value) {
      this.$store.commit('setMapOption', { option, value })
    },
    showActivationZoneInfo (event) {
      event.preventDefault()
      this.$buefy.dialog.alert({
        title: 'Activation zones',
        message: '<p>Activation zone boundaries are typically calculated from LiDAR data. See the <a href="https://github.com/manuelkasper/sotlas-tiles/blob/master/az/README.md#source-data" target="_blank">repository</a> for a list of associations for which activation zone boundaries are available, and their data sources.</p><hr /><p style="font-size: 0.8em"><strong>The activation zone boundaries shown on SOTLAS are provided on a best-effort basis only and are not endorsed by the SOTA MT.</strong> The activator is always responsible for ensuring that the operation takes place within the activation zone.</p>',
        type: 'is-info',
        hasIcon: true,
        icon: 'info-circle',
        iconPack: 'fas'
      })
    },
    showHikingDifficultyInfo (event) {
      event.preventDefault()
      this.$buefy.dialog.alert({
        title: 'Hiking difficulty',
        message: '<p style="margin-bottom: 0.5em">The hiking difficulty grading uses the <a href="https://www.sac-cas.ch/fileadmin/Ausbildung_und_Sicherheit/Sicher_unterwegs/Sicher_unterwegs_Wandern/2020_Berg_Alpinwanderskala_EN.pdf" target="_blank">SAC scale</a>. Colors shown are as follows:</p><ul><li><span style="color: #cccc00">Yellow</span>: T1</li><li><span style="color: #cc0000">Red</span>: T2…T3</li><li><span style="color: #3333cc">Blue</span>: T4…T6</li></ul>',
        type: 'is-info',
        hasIcon: true,
        icon: 'info-circle',
        iconPack: 'fas'
      })
    },
    slopeClassScale (breaks, colors) {
      const columns = colors.length * 2
      let html = `<div class="color-scale" style="margin-top: 1em; margin-bottom: 0.5em; grid-template-columns: repeat(${columns}, 1fr) auto;">`
      colors.forEach((color, i) => {
        const start = i * 2 + 1
        html += `<div class="cscolor" style="background-color: ${color}; grid-column-start: ${start}; grid-column-end: ${start + 2};"></div>`
      })
      breaks.forEach((label, i) => {
        if (i === 0) {
          html += `<div class="cslabel" style="grid-column-start: 1; grid-column-end: 3; justify-self: start;">${label}</div>`
          html += `<div class="cstick" style="grid-column-start: 1; grid-column-end: 2; justify-self: start;"></div>`
        } else {
          const col = i * 2
          html += `<div class="cslabel" style="grid-column-start: ${col}; grid-column-end: ${col + 2};">${label}</div>`
          html += `<div class="cstick" style="grid-column-start: ${col}; grid-column-end: ${col + 2};"></div>`
        }
      })
      html += '<div class="csunit">°</div></div>'
      return html
    },
    showSlopeClassesInfo (event) {
      event.preventDefault()
      const group = this.mapTypes[this.mapType].group
      let intro
      let breaks
      let colors
      if (group === 'France') {
        intro = '<p style="margin-bottom: 0.5em"><a href="https://cartes.gouv.fr/explorer-les-cartes/" target="_blank">Slope classes from IGN</a>, from 30°.</p>'
        breaks = [30, 35, 40, 45]
        colors = ['rgb(241, 231, 11)', 'rgb(248, 111, 33)', 'rgb(227, 3, 91)', 'rgb(203, 135, 186)']
      } else if (group === 'Norway') {
        intro = '<p style="margin-bottom: 0.5em"><a href="https://www.varsom.no/snoskred/snoskredskolen/skredterreng/bratthet-og-utlopsomradekart/" target="_blank">Slope classes from NVE</a>, from 27°.</p>'
        breaks = [27, 30, 35, 40, 45, 50]
        colors = ['rgb(56, 168, 0)', 'rgb(255, 255, 0)', 'rgb(255, 170, 0)', 'rgb(255, 85, 0)', 'rgb(255, 0, 0)', 'rgb(115, 0, 0)']
      } else if (group === 'Switzerland') {
        intro = '<p style="margin-bottom: 0.5em"><a href="https://www.geo.admin.ch/en/dataset-26012026" target="_blank">Slope classes from swisstopo</a>, following the SLF scale from 30°.</p>'
        breaks = [30, 35, 40, 45, 50]
        colors = ['rgb(242, 229, 10)', 'rgb(244, 111, 36)', 'rgb(222, 5, 91)', 'rgb(200, 137, 187)', 'rgb(75, 75, 75)']
      } else {
        intro = '<p style="margin-bottom: 0.5em">Slope classes computed from Mapterhorn elevation data, using the SLF scale from 30°.</p>'
        breaks = [30, 35, 40, 45, 50]
        colors = ['rgb(242, 229, 10)', 'rgb(244, 111, 36)', 'rgb(222, 5, 91)', 'rgb(200, 137, 187)', 'rgb(75, 75, 75)']
      }
      this.$buefy.dialog.alert({
        title: 'Slope classes',
        message: intro + this.slopeClassScale(breaks, colors),
        type: 'is-info',
        hasIcon: true,
        icon: 'info-circle',
        iconPack: 'fas'
      })
    },
    showSnowDepthInfo (event) {
      event.preventDefault()
      this.$buefy.dialog.alert({
        title: 'Snow depth',
        message: `
        <p style="margin-bottom: 0.5em"><a href="https://www.slf.ch/en/avalanche-bulletin-and-snow-situation/snow-maps/information-about-snow-depth/" target="_blank">Snow depth map from SLF</a>, published from 1 November to 30 June.</p>
        <div class="color-scale" style="margin-top: 1em; margin-bottom: 0.5em;">
          <div class="cscolor" style="background-color: rgb(205, 255, 205); grid-column-start: 1; grid-column-end: 3;"></div>
          <div class="cscolor" style="background-color: rgb(153, 240, 178); grid-column-start: 3; grid-column-end: 5;"></div>
          <div class="cslabel" style="grid-column-start: 2; grid-column-end: 4;">20 </div>
          <div class="cstick" style="grid-column-start: 2; grid-column-end: 4;"></div>
          <div class="cscolor" style="background-color: rgb(83, 189, 159); grid-column-start: 5; grid-column-end: 7;"></div>
          <div class="cslabel" style="grid-column-start: 4; grid-column-end: 6;">50 </div>
          <div class="cstick" style="grid-column-start: 4; grid-column-end: 6;"></div>
          <div class="cscolor" style="background-color: rgb(50, 150, 180); grid-column-start: 7; grid-column-end: 9;"></div>
          <div class="cslabel" style="grid-column-start: 6; grid-column-end: 8;">80 </div>
          <div class="cstick" style="grid-column-start: 6; grid-column-end: 8;"></div>
          <div class="cscolor" style="background-color: rgb(6, 112, 176); grid-column-start: 9; grid-column-end: 11;"></div>
          <div class="cslabel" style="grid-column-start: 8; grid-column-end: 10;">120 </div>
          <div class="cstick" style="grid-column-start: 8; grid-column-end: 10;"></div>
          <div class="cscolor" style="background-color: rgb(5, 79, 140); grid-column-start: 11; grid-column-end: 13;"></div>
          <div class="cslabel" style="grid-column-start: 10; grid-column-end: 12;">200 </div>
          <div class="cstick" style="grid-column-start: 10; grid-column-end: 12;"></div>
          <div class="cscolor" style="background-color: rgb(97, 4, 50); grid-column-start: 13; grid-column-end: 15;"></div>
          <div class="cslabel" style="grid-column-start: 12; grid-column-end: 14;">300 </div>
          <div class="cstick" style="grid-column-start: 12; grid-column-end: 14;"></div>
          <div class="cscolor" style="background-color: rgb(77, 2, 15); grid-column-start: 15; grid-column-end: 17;"></div>
          <div class="cslabel" style="grid-column-start: 14; grid-column-end: 16;">400 </div>
          <div class="cstick" style="grid-column-start: 14; grid-column-end: 16;"></div>
          <div class="csunit">cm </div>
        </div>
        <div>
          <svg role="img" class="svg-inline--fa fa-grid-round" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" style="margin-right: 0.2em;"><path fill="currentColor" d="M128 96A64 64 0 1 1 0 96a64 64 0 1 1 128 0zm0 160A64 64 0 1 1 0 256a64 64 0 1 1 128 0zM64 480a64 64 0 1 1 0-128 64 64 0 1 1 0 128zM288 96A64 64 0 1 1 160 96a64 64 0 1 1 128 0zM224 320a64 64 0 1 1 0-128 64 64 0 1 1 0 128zm64 96a64 64 0 1 1 -128 0 64 64 0 1 1 128 0zm96-256a64 64 0 1 1 0-128 64 64 0 1 1 0 128zm64 96a64 64 0 1 1 -128 0 64 64 0 1 1 128 0zM384 480a64 64 0 1 1 0-128 64 64 0 1 1 0 128z"></path></svg> Partially snow-covered
        </div>
        <hr /><p style="font-size: 0.8em">Woodland is hatched while this layer is on, so its green fill is not read as shallow snow.</p>`,
        type: 'is-info',
        hasIcon: true,
        icon: 'info-circle',
        iconPack: 'fas'
      })
    },
    showTerminatorInfo (event) {
      event.preventDefault()
      this.$buefy.dialog.alert({
        title: 'Day/night terminator',
        message: '<p style="margin-bottom: 0.5em">The shading shows where the sun is currently below the horizon (updated every minute). The night side is drawn in four steps from light to dark:</p><ul><li><strong>Civil twilight</strong>: sun 0° – 6° below the horizon</li><li><strong>Nautical twilight</strong>: 6° – 12° below the horizon</li><li><strong>Astronomical twilight</strong>: 12° – 18° below the horizon</li><li><strong>Night</strong>: sun more than 18° below the horizon</li></ul><p style="margin-top: 0.5em">HF propagation is often enhanced along the terminator (greyline).</p>',
        type: 'is-info',
        hasIcon: true,
        icon: 'info-circle',
        iconPack: 'fas'
      })
    }
  }
}
</script>

<style scoped>
/* Overlay sits on the always-light map; keep native widgets (and Bulma via
   data-theme="light" on the root) on the light scheme so they stay readable. */
.maplibre-gl-map-options-container {
  color-scheme: light;
  color: var(--bulma-text);
  /* MapLibre's translate(0) would trap the phone modal inside this control. */
  transform: none !important;
}
.maplibre-gl-map-options {
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 20 20' xmlns='http://www.w3.org/2000/svg' stroke-linejoin='round' stroke-miterlimit='2'%3E%3Cpath d='M16.847 2.863c-.049 0-.1.009-.15.029l-4.28 1.582-4.33-1.529a1.602 1.602 0 00-1.008-.003L3.257 4.271a.808.808 0 00-.507.748v8.718a.404.404 0 00.553.374l4.28-1.582 4.33 1.528c.327.109.681.11 1.008.004l3.822-1.33a.807.807 0 00.507-.747V3.266a.403.403 0 00-.403-.403zm-8.458 1.47l3.222 1.138v7.198l-3.222-1.137V4.333zm-4.43 8.247V5.306l3.222-1.121v7.204l-.016.006-3.206 1.185zm12.082-.884l-3.222 1.121V5.613l.016-.006 3.206-1.185v7.274zM16.975 15.625H7.7v-.412a.276.276 0 00-.275-.275h-.55a.275.275 0 00-.275.275v.412H3.025a.276.276 0 00-.275.275v.275c0 .151.124.275.275.275H6.6v.412c0 .152.123.275.275.275h.55a.275.275 0 00.275-.275v-.412h9.275a.276.276 0 00.275-.275V15.9a.276.276 0 00-.275-.275z' /%3E%3C/svg%3E");
}
.map-type-option {
  min-width: 13rem;
  background-color: #fff;
  padding: 0;
}
.map-type-menu {
  display: block;
}
.map-type-menu :deep(.dropdown-trigger),
.map-type-menu :deep(.map-type-trigger) {
  width: 100%;
}
.map-type-menu :deep(.map-type-trigger) {
  display: flex;
  align-items: center;
  height: auto;
  padding: .375rem .6rem;
  background-color: #fff;
  border-color: #e0e0e0;
  border-radius: 6px;
  box-shadow: none;
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.5;
  color: inherit;
}
.map-type-menu :deep(.map-type-trigger:hover),
.map-type-menu :deep(.map-type-trigger:focus) {
  background-color: #fff;
  border-color: #e0e0e0;
  color: inherit;
}
.map-type-menu :deep(.map-type-trigger > span) {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-width: 0;
}
.map-type-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}
.map-type-menu :deep(.map-type-caret) {
  width: 1em;
  height: 1em;
  margin: 0;
  flex: 0 0 auto;
}
.map-type-menu :deep(.dropdown-menu) {
  min-width: 100%;
}
/* Buefy shifts the phone menu up under the navbar, and 100vh runs behind the Safari toolbar. */
@media screen and (max-width: 1023px) {
  .map-type-menu.is-mobile-modal:not(.is-hoverable):deep(> .dropdown-menu) {
    top: 4.25rem !important;
    transform: translateX(-50%) !important;
    max-height: calc(100dvh - 4.25rem - 0.75rem) !important;
  }
  .map-type-menu.is-mobile-modal:deep(.dropdown-content) {
    max-height: none !important;
  }
}
.map-type-menu :deep(.dropdown-item.map-type-row) {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.map-type-menu :deep(.dropdown-item.is-disabled.map-type-group) {
  opacity: 1 !important;
  font-weight: 600;
  font-size: 0.75rem;
  cursor: default;
  pointer-events: none;
  background-color: #f3f4f6;
}
.map-type-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 calc(0.95rem * 4 / 3);
  width: calc(0.95rem * 4 / 3);
  height: 0.95rem;
  font-size: 0.95rem;
  line-height: 1;
}
.map-type-globe {
  color: #b0b0b0;
  height: 1em;
  width: 1em;
}
.map-type-option.has-raster-opacity {
  background-color: #fff;
}
.map-type-option.has-raster-opacity :deep(.map-type-trigger) {
  border-width: 0 0 1px;
  border-radius: 6px 6px 0 0;
}
.raster-opacity-option {
  padding: 0.35rem 0.6rem 0.2rem;
}
.raster-opacity-label {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}
.raster-opacity-option :deep(.b-slider) {
  margin: 0.35rem 0.1rem 0.1rem;
}
.map-option .field:has(+ .slope-resolution-option) {
  margin-bottom: 0.3rem;
}
.slope-resolution-option {
  margin: 0.5rem 0 0.75rem;
  padding: 0 0.45rem;
}
.slope-resolution-label {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
}
.slope-resolution-option :deep(.b-slider) {
  margin: 0.3rem 0;
}
.map-option {
  margin: 0.3em 0 0.3em 0.5em;
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  padding: 0.4em;
  background-color: #eee;
  font-size: 0.8rem;
}
.map-option .field:has(+ .alert-days) {
  margin-bottom: 0.5rem;
}
.map-option .field.alert-days {
  margin-bottom: 0.5rem;
  line-height: 1;
  align-items: center;
}
.map-option .field.alert-days :deep(.field-body .field) {
  align-items: center;
}
.map-option div.tlabel {
  display: inline-block;
}
.map-option .alert-days .control :deep(input) {
  width: 5em;
  vertical-align: baseline;
}
.maplibre-gl-map-options-container .map-options-container {
  display: none;
  padding: 0 0.5em 0.5em 0;
  display: inline-block;
}
.maplibre-gl-map-options-container button:not(.map-type-trigger) {
  display: inline-block;
  vertical-align: top;
}
.icon {
  vertical-align: bottom;
}
.b-tooltip {
  vertical-align: top;
}
.tip-title,
.tip-body {
  margin: 0;
  text-align: center;
}
.tip-title {
  font-weight: 600;
  font-size: 0.95rem;
  margin-bottom: 0.4rem;
}
.tip-flags {
  text-align: center;
  font-size: 1.35rem;
  line-height: 1;
  margin-bottom: 0.45rem;
}
.tip-flags :deep(.fp) {
  margin: 0.12rem 0.14rem;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.8);
}
.info-tooltip :deep(.tooltip-content) {
  line-height: 1.35;
}
</style>
