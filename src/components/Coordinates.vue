<template>
  <span class="wrapper">
    <span class="primary">
      <span class="coordinates">{{ latitude }}, {{ longitude }}</span>
      <div class="actions">
        <b-field>
          <p class="control">
            <b-dropdown aria-role="list">
              <template v-slot:trigger>
                <b-button type="is-info" outlined size="is-small" icon-right="angle-down">
                  Open
                </b-button>
              </template>

              <b-dropdown-item v-for="action in countryActions" :key="action.name" :has-link="true" aria-role="listitem"><a :href="action.url()" target="_blank">{{ action.name }}</a></b-dropdown-item>
              <b-dropdown-item v-if="countryActions.length" separator />
              <b-dropdown-item v-for="action in otherActions" :key="action.name" :has-link="true" aria-role="listitem"><a :href="action.url()" target="_blank">{{ action.name }}</a></b-dropdown-item>
            </b-dropdown>
          </p>
          <p class="control">
            <b-button type="is-info" outlined size="is-small" @click="copyCoordinates">Copy</b-button>
          </p>
          <p v-if="haveAz" class="control">
            <b-dropdown>
              <template v-slot:trigger>
                <b-button type="is-info" outlined size="is-small" icon-left="file-download" icon-right="angle-down">AZ</b-button>
              </template>
              <b-dropdown-item custom disabled><b>Activation zone</b></b-dropdown-item>
              <b-dropdown-item has-link><a :href="makeAzUrlForType('gpx')">GPX file</a></b-dropdown-item>
              <b-dropdown-item has-link><a :href="makeAzUrlForType('geojson')">GeoJSON file</a></b-dropdown-item>
            </b-dropdown>
          </p>
        </b-field>
      </div>
    </span>
    <div v-if="showMaidenhead" class="locator">Locator: {{ maidenhead }}</div>
    <div v-if="showElevation" class="elevation">Elevation: <span v-if="elevation !== null"><AltitudeLabel :altitude="elevation" /> (approx.)</span><font-awesome-icon v-else :icon="['far', 'spinner']" spin /></div>
  </span>
</template>

<script>
import Maidenhead from 'maidenhead'
import axios from 'axios'
import AltitudeLabel from './AltitudeLabel.vue'
import proj4 from 'proj4'
import { covers } from '../mapAreas.js'
import { getElevation } from '../elevation.js'

export default {
  name: 'Coordinates',
  components: { AltitudeLabel },
  props: {
    latitude: Number,
    longitude: Number,
    altitude: Number,
    reference: String,
    showMaidenhead: Boolean,
    showElevation: Boolean
  },
  computed: {
    availableActions () {
      return this.actions.filter(action => action.url() !== undefined)
    },
    countryActions () {
      return this.availableActions.filter(action => action.country)
    },
    otherActions () {
      return this.availableActions.filter(action => !action.country)
    },
    maidenhead () {
      let loc = new Maidenhead(this.latitude, this.longitude, 4)
      return loc.locator
    }
  },
  mounted () {
    this.loadElevation()
    this.checkAz()
  },
  created () {
    proj4.defs('EPSG:29900', '+proj=tmerc +lat_0=53.5 +lon_0=-8 +k=1.000035 +x_0=200000 +y_0=250000 +ellps=mod_airy +towgs84=482.5,-130.6,564.6,-1.042,-0.214,-0.631,8.15 +units=m +no_defs')
    proj4.defs('EPSG:3812', '+proj=lcc +lat_1=49.83333333333334 +lat_2=51.16666666666666 +lat_0=50.797815 +lon_0=4.359215833333333 +x_0=649328 +y_0=665262 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:3111', '+proj=lcc +lat_1=-36 +lat_2=-38 +lat_0=-37 +lon_0=145 +x_0=2500000 +y_0=2500000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:5316', '+proj=tmerc +lat_0=0 +lon_0=-7 +k=0.999997 +x_0=200000 +y_0=-6000000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:3346', '+proj=tmerc +lat_0=0 +lon_0=24 +k=0.9998 +x_0=500000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:3057', '+proj=lcc +lat_1=64.25 +lat_2=65.75 +lat_0=65 +lon_0=-19 +x_0=500000 +y_0=500000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:3059', '+proj=tmerc +lat_0=0 +lon_0=24 +k=0.9996 +x_0=500000 +y_0=-6000000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:2056', '+proj=somerc +lat_0=46.95240555555556 +lon_0=7.439583333333333 +k_0=1 +x_0=2600000 +y_0=1200000 +ellps=bessel +towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:2039', '+proj=tmerc +lat_0=31.73439361111111 +lon_0=35.20451694444445 +k=1.0000067 +x_0=219529.584 +y_0=626907.39 +ellps=GRS80 +towgs84=-48,55,52,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:3006', '+proj=utm +zone=33 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
    proj4.defs('EPSG:25832', '+proj=utm +zone=32 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
  },
  watch: {
    latitude () {
      this.loadElevation()
    },
    longitude () {
      this.loadElevation()
    },
    reference () {
      this.checkAz()
    }
  },
  methods: {
    copyCoordinates () {
      const text = this.latitude + ',' + this.longitude
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(this.onCopySuccess, this.onCopyError)
      } else {
        // Fallback for non-secure contexts (navigator.clipboard requires HTTPS or localhost)
        try {
          const textarea = document.createElement('textarea')
          textarea.value = text
          textarea.style.position = 'fixed'
          document.body.appendChild(textarea)
          textarea.select()
          const ok = document.execCommand('copy')
          document.body.removeChild(textarea)
          ok ? this.onCopySuccess() : this.onCopyError()
        } catch (e) {
          this.onCopyError()
        }
      }
    },
    onCopySuccess () {
      this.$buefy.toast.open({
        message: 'Coordinates copied to clipboard',
        type: 'is-info'
      })
    },
    onCopyError () {
      this.$buefy.toast.open({
        message: 'Could not copy coordinates to clipboard',
        type: 'is-danger'
      })
    },
    loadElevation () {
      this.elevation = null
      if (!this.latitude || !this.longitude || !this.showElevation) {
        return
      }
      const request = ++this.elevationRequest
      getElevation(this.latitude, this.longitude)
        .then(elevation => {
          if (request !== this.elevationRequest) return
          this.elevation = Math.round(elevation)
        })
        .catch(() => {})
    },
    convertLatLonToGrid (lat, lon, epsg) {
      let inp = [lon, lat]
      return proj4(epsg, inp)
    },
    checkAz () {
      if (!this.reference) {
        return
      }
      axios.head(this.makeAzUrlForType('gpx'), { ignoreError: true })
        .then(response => {
          if (response.status === 200) {
            this.haveAz = true
          } else {
            this.haveAz = false
          }
        })
        .catch(e => {
          this.haveAz = false
        })
    },
    makeAzUrlForType (type) {
      return import.meta.env.VITE_AZ_URL + '/' + this.reference.replace('-', '/') + '.' + type
    },
    matchesReference (pattern) {
      return !!(this.reference && this.reference.match(pattern))
    },
    inArea (...ids) {
      return covers(this.latitude, this.longitude, ...ids)
    }
  },
  data () {
    return {
      elevation: null,
      elevationRequest: 0,
      haveAz: false,
      actions: [
        {
          name: 'cartes.gouv.fr',
          country: true,
          url: () => {
            if (this.matchesReference('^F[LKR]*/') || this.inArea('FR')) {
              return `https://cartes.gouv.fr/explorer-les-cartes/?c=${this.longitude},${this.latitude}&z=15&l=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2$GEOPORTAIL:OGC:WMTS(4;1;1;0),GEOGRAPHICALGRIDSYSTEMS.MAPS$GEOPORTAIL:OGC:WMTS(5;1;1;0),GEOGRAPHICALGRIDSYSTEMS.MAPS.SCAN25TOUR$GEOPORTAIL:OGC:WMTS(3;1;1;0)&permalink=yes`
            }
          }
        },
        {
          name: 'IGN',
          country: true,
          url: () => {
            if (this.matchesReference('^(EA[1-9]|ZB2)/') || this.inArea('ES')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3857')
              return `https://componentes.cnig.es/api-core/?center=${p[0]},${p[1]}&zoom=16&controls=scale*true&plugins=toc,zoompanel,measurebar,mousesrs&layers=WMTS*https://www.ign.es/wmts/mapa-raster?*MTN*GoogleMapsCompatible*Map*false*image/jpeg*false*false*true&projection=EPSG:3857*m`
            }
          }
        },
        {
          name: 'GSI Maps',
          country: true,
          url: () => {
            if (this.matchesReference('^JA[568]*/') || this.inArea('JP')) {
              return `https://maps.gsi.go.jp/#16/${this.latitude}/${this.longitude}/`
            }
          }
        },
        {
          name: 'Norgeskart',
          country: true,
          url: () => {
            if (this.matchesReference('^LA/') || this.inArea('NO')) {
              return `https://www.norgeskart.no/#!?project=norgeskart&layers=1004&zoom=12&sok=${this.latitude},${this.longitude}`
            }
          }
        },
        {
          name: 'TopoMap NZ',
          country: true,
          url: () => {
            if (this.matchesReference('^ZL[13789]/') || this.inArea('NZ')) {
              return `https://www.topomap.co.nz/NZTopoMap?v=2&ll=${this.latitude},${this.longitude}&z=15`
            }
          }
        },
        {
          name: 'CalTopo (NA)',
          country: true,
          url: () => {
            if (this.matchesReference('^[WK]|^VE|^XE') || this.inArea('US', 'CA', 'MX', 'PR', 'VI')) {
              return `https://caltopo.com/map.html#ll=${this.latitude},${this.longitude}&z=15&b=t&o=f16a%2Cr&n=1,0.25`
            }
          }
        },
        {
          name: 'Geoportal Bayern',
          country: true,
          url: () => {
            if (this.matchesReference('^(DL/|DM/BM)') || this.inArea('DE-BY')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:25832')
              return `https://geoportal.bayern.de/bayernatlas/index.html?zoom=12&lang=de&topic=ba&bgLayer=tk&E=${p[0]}&N=${p[1]}&catalogNodes=122`
            }
          }
        },
        {
          name: 'maps.rlp.de',
          country: true,
          url: () => {
            if (this.matchesReference('^DM/RP') || this.inArea('DE-RP')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:25832')
              return `https://maps.rlp.de/?layerIDs=152,3&visibility=true,true&transparency=0,0&center=${p[0]},${p[1]}&zoomlevel=8`
            }
          }
        },
        {
          name: 'Karten des BKG',
          country: true,
          url: () => {
            if (this.matchesReference('^D[LM]/') || this.inArea('DE')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:25832')
              return `https://sg.geodatenzentrum.de/web_bkg_webmap/applications/bkgmaps/minimal.html?zoom=11&lat=${p[1]}&lon=${p[0]}&layers=B000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFT`
            }
          }
        },
        {
          name: 'OS Maps',
          country: true,
          url: () => {
            if (this.matchesReference('^G$|^G[^IJU]+') || this.inArea('GB')) {
              return `https://explore.osmaps.com/?lat=${this.latitude}&lon=${this.longitude}&zoom=15&style=Standard&type=2d  `
            }
          }
        },
        {
          name: 'OSNI',
          country: true,
          url: () => {
            if (this.matchesReference('^GI/') || this.inArea('GB-NIR')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:29900')
              return `https://maps.spatialni.gov.uk/?marker=${p[0]},${p[1]},29900,g,,g&level=7`
            }
          }
        },
        {
          name: 'Geoportail (LX)',
          country: true,
          url: () => {
            if (this.matchesReference('^LX/') || this.inArea('LU')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3857')
              return `https://map.geoportail.lu/theme/main?version=3&zoom=16&X=${p[0]}&Y=${p[1]}&lang=fr&rotation=0&layers=206&opacities=1&bgLayer=blank`
            }
          }
        },
        {
          name: 'Geoportal (LT)',
          country: true,
          url: () => {
            if (this.matchesReference('^LY/') || this.inArea('LT')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3346')
              return `https://www.geoportal.lt/map/#s=3346&x=${p[0]}&y=${p[1]}&l=8&b=default`
            }
          }
        },
        {
          name: 'SK Geodesy',
          country: true,
          url: () => {
            if (this.matchesReference('^OM/') || this.inArea('SK')) {
              return `https://zbgis.skgeodesy.sk/mkzbgis?bm=zbgis&z=16&c=${this.longitude},${this.latitude}#`
            }
          }
        },
        {
          name: 'NGI',
          country: true,
          url: () => {
            if (this.matchesReference('^ON/') || this.inArea('BE')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3812')
              return `https://topomapviewer.ngi.be/?l=en&x=${p[0]}&y=${p[1]}&zoom=9&baseLayer=classic.maps`
            }
          }
        },
        {
          name: 'Austrian Map',
          country: true,
          url: () => {
            if (this.matchesReference('^OE/') || this.inArea('AT')) {
              return `https://maps.bev.gv.at/#/center/${this.longitude},${this.latitude}/zoom/13`
            }
          }
        },
        {
          name: 'Basemap.at',
          country: true,
          url: () => {
            if (this.matchesReference('^OE/') || this.inArea('AT')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3857')
              return `https://stp.wien.gv.at/basemap/#{%22center%22:[${p[0]},${p[1]}],%22zoom%22:16,%22rotation%22:0,%22layers%22:%220100000000%22}`
            }
          }
        },
        {
          name: 'Føroyakort',
          country: true,
          url: () => {
            if (this.matchesReference('^OY/') || this.inArea('FO')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:5316')
              return `https://kort.foroyakort.fo/kort/?center=${p[0]},${p[1]},5316&level=9`
            }
          }
        },
        {
          name: 'Kortasjá',
          country: true,
          url: () => {
            if (this.matchesReference('^TF/') || this.inArea('IS')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3057')
              return `https://kortasja.lmi.is/mapview/?application=kortasja&lang=is&center=${p[0]},${p[1]}&zoom=11&layers=219,225,228,286,221 X`
            }
          }
        },
        {
          name: 'SIXmaps',
          country: true,
          url: () => {
            if (this.matchesReference('^VK[12]/') || this.inArea('AU-NSW')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3857')
              return `https://portal.spatial.nsw.gov.au/portal/apps/webappviewer/index.html?center=${p[0]},${p[1]},102100&level=16`
            }
          }
        },
        {
          name: 'MapshareVIC',
          country: true,
          url: () => {
            if (this.matchesReference('^VK3/') || this.inArea('AU-VIC')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3111')
              return `https://mapshare.vic.gov.au/MapshareVic/?layerTheme=5&scale=3000&basemap=bWFwc2NhcGUgY29sb3Vy&center=${p[0]},${p[1]}`
            }
          }
        },
        {
          name: 'QTopo',
          country: true,
          url: () => {
            if (this.matchesReference('^VK4/') || this.inArea('AU-QLD')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3857')
              return `https://qtopo.information.qld.gov.au/?center=${p[0]},${p[1]},102100&level=16`
            }
          }
        },
        {
          name: 'LocationSA',
          country: true,
          url: () => {
            if (this.matchesReference('^VK5/') || this.inArea('AU-SA')) {
              return `https://location.sa.gov.au/viewer/?map=topographic&x=${this.longitude}&y=${this.latitude}&z=16&uids=&pinx=${this.longitude}&piny=${this.latitude}&pinTitle=&pinText=%%sumCode%%`
            }
          }
        },
        {
          name: 'LGIA',
          country: true,
          url: () => {
            if (this.matchesReference('^YL/') || this.inArea('LV')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3059')
              return `https://kartes.lgia.gov.lv/karte/?x=${p[1]}&y=${p[0]}&lx=5565.0&ly=3130.313&l=1,8,9,10,13,14,15,40,51,62,63,64,65,66,67,68,69,70`
            }
          }
        },
        {
          name: 'Govmap',
          country: true,
          url: () => {
            if (this.matchesReference('^4X/') || this.inArea('IL')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:2039')
              return `https://www.govmap.gov.il/?c=${p[0]},${p[1]}&z=4&b=9`
            }
          }
        },
        {
          name: 'Geoportal (HR)',
          country: true,
          url: () => {
            if (this.matchesReference('^9A/') || this.inArea('HR')) {
              return `https://geoportal.dgu.hr/#/?lng=${this.longitude}&lat=${this.latitude}&zoom=7`
            }
          }
        },
        {
          name: 'swisstopo',
          country: true,
          url: () => {
            if (this.matchesReference('^HB/') || this.inArea('CH')) {
              return `https://map.geo.admin.ch/?swisssearch=${this.latitude},${this.longitude}`
            }
          }
        },
        {
          name: 'TopoSvalbard',
          country: true,
          url: () => {
            if (this.matchesReference('^JW/') || this.inArea('SJ')) {
              return `https://toposvalbard.npolar.no/?lat=${this.latitude.toFixed(6)}&long=${this.longitude.toFixed(6)}&zoom=8&layer=map`
            }
          }
        },
        {
          name: 'TopoJanMayen',
          country: true,
          url: () => {
            if (this.inArea('SJ-JM')) {
              return `https://topojanmayen.npolar.no/?lat=${this.latitude.toFixed(6)}&long=${this.longitude.toFixed(6)}&zoom=8&layer=map`
            }
          }
        },
        {
          name: 'Min Karta',
          country: true,
          url: () => {
            if (this.matchesReference('^SM/') || this.inArea('SE')) {
              let p = this.convertLatLonToGrid(this.latitude, this.longitude, 'EPSG:3006')
              return `https://minkarta.lantmateriet.se/plats/3006/v1.0/?e=${p[0].toFixed(0)}&n=${p[1].toFixed(0)}&z=10`
            }
          }
        },
        {
          name: 'Google Maps',
          url: () => {
            return `https://www.google.com/maps/search/?api=1&query=${this.latitude},${this.longitude}`
          }
        },
        {
          name: 'Bing Maps',
          url: () => {
            return `https://www.bing.com/maps?cp=${this.latitude}~${this.longitude}&lvl=15&style=s&v=2`
          }
        },
        {
          name: 'HERE WeGo',
          url: () => {
            return `https://wego.here.com/?map=${this.latitude},${this.longitude},17`
          }
        },
        {
          name: 'Gaia GPS',
          url: () => {
            return `https://www.gaiagps.com/map/?loc=14/${this.longitude}/${this.latitude}`
          }
        },
        {
          name: 'Mapy.com',
          url: () => {
            return `https://mapy.com/en/turisticka?x=${this.longitude}&y=${this.latitude}&z=17`
          }
        },
        {
          name: 'OpenStreetMap',
          url: () => {
            return `https://www.openstreetmap.org/#map=16/${this.latitude}/${this.longitude}`
          }
        },
        {
          name: 'OpenTopoMap',
          url: () => {
            return `https://www.opentopomap.org/#marker=16/${this.latitude}/${this.longitude}`
          }
        },
        {
          name: 'meteoblue',
          url: () => {
            return `https://www.meteoblue.com/en/weather/week/${this.latitude}N${this.longitude}E`
          }
        },
        {
          name: 'NWS Hourly Forecast',
          url: () => {
            if (this.reference && this.reference.match(/^(W[0-9]\w?|K0M|KH2|KH6|KLA|KLF|KLS|KP4)\//)) {
              return `https://forecast.weather.gov/MapClick.php?FcstType=graphical&lat=${this.latitude}&lon=${this.longitude}`
            }
          }
        },
        {
          name: 'Peakbagger.com',
          url: () => {
            return `https://peakbagger.com/search.aspx?tid=R&lat=${this.latitude}&lon=${this.longitude}&ss=`
          }
        },
        {
          name: 'SOTA Summits',
          url: () => {
            if (this.reference) {
              return `https://www.sotadata.org.uk/en/summit/${this.reference}`
            }
          }
        },
        {
          name: 'FieldQTH',
          url: () => {
            return `https://fieldqth.app/#map=15/${this.latitude}/${this.longitude}&park=${this.reference}&q=${this.latitude},${this.longitude}`
          }
        },
        {
          name: 'aprs.fi',
          url: () => {
            return `https://aprs.fi/#!lat=${this.latitude}&lng=${this.longitude}&z=14`
          }
        }
      ]
    }
  }
}
</script>

<style scoped>
.wrapper {
  display: inline-block;
}
.primary {
  display: flex;
  align-items: center;
  gap: 0.75em;
  white-space: nowrap;
}
.actions {
  display: inline-flex;
}
.actions :deep(.field) {
  margin-bottom: 0;
}
.locator {
  color: var(--bulma-text-weak);
}
</style>
