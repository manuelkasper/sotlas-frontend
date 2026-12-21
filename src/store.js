import { createStore } from 'vuex'
import { createSocketClient } from 'vue-native-websocket'
import EventBus from './event-bus'
import { decompressKeys } from './keyzipper'
import axios from 'axios'

let socketClient = null

const MAX_SPOT_AGE = 86400000
const ALERT_UPDATE_INTERVAL = 300000

let altitudeUnits = localStorage.getItem('altitudeUnits')
if (altitudeUnits !== 'ft' && altitudeUnits !== 'm') {
  // Default depends on browser language
  if (navigator.language === 'en-US') {
    altitudeUnits = 'ft'
  } else {
    altitudeUnits = 'm'
  }
}

let mapType = localStorage.getItem('mapType')
if (!mapType) {
  mapType = 'maptiler_outdoor'
}

let sentinel2 = localStorage.getItem('sentinel2') === '1'
let sentinel2Date = localStorage.getItem('sentinel2Date')
if (!/^\d{4}-\d{2}-\d{2}$/.test(sentinel2Date || '')) {
  sentinel2Date = null
}

// 'auto' follows prefers-color-scheme; 'light'/'dark' are applied as data-theme
// on <html> (initially by the inline script in index.html, to avoid a flash)
let theme = localStorage.getItem('theme')
if (theme !== 'light' && theme !== 'dark') {
  theme = 'auto'
}

// Kept outside Vuex so style building can read the latest value without
// recomputing (and reloading) the map style on every slider move.
let rasterOpacity = 0.75

function clampRasterOpacity (value) {
  const opacity = Number(value)
  if (!Number.isFinite(opacity)) return rasterOpacity
  return Math.min(1, Math.max(0, opacity))
}

export function getRasterOpacity () {
  return rasterOpacity
}

// Kept outside Vuex so slope tile requests can read the latest value
// without rebuilding the map style on every slider move.
let slopeResolution = 5

function clampSlopeResolution (value) {
  const resolution = Math.round(Number(value))
  if (!Number.isFinite(resolution)) return slopeResolution
  return Math.min(10, Math.max(1, resolution))
}

export function getSlopeResolution () {
  return slopeResolution
}

let mapOptions = {
  regions: false,
  contours: true,
  hillshading: true,
  az: true,
  difficulty: true,
  spots: false,
  inactive: false,
  webcams: false,
  webcamsType: 'daylight',
  terminator: false,
  alertDays: 7,
  rasterOpacity: 0.75,
  slopeResolution: 5
}
let mapOptionsSettings = localStorage.getItem('mapOptions')
if (mapOptionsSettings) {
  try {
    let userMapOptions = JSON.parse(mapOptionsSettings)
    for (let key in userMapOptions) {
      mapOptions[key] = userMapOptions[key]
    }
  } catch (e) {}
}
mapOptions.rasterOpacity = rasterOpacity = clampRasterOpacity(mapOptions.rasterOpacity)
mapOptions.slopeResolution = slopeResolution = clampSlopeResolution(mapOptions.slopeResolution)

const store = createStore({
  state: {
    socket: {
      isConnected: false,
      reconnectError: false
    },
    spots: [],
    alerts: [],
    rbnFilter: {},
    altitudeUnits: altitudeUnits,
    myActivatedSummits: null,
    myChasedSummits: null,
    myActivatedSummitsThisYear: null,
    homeQth: null,
    spotPage: 1,
    alertPage: 1,
    activatorPage: 1,
    mapType,
    sentinel2,
    sentinel2Date,
    sentinel2Loading: false,
    sentinel2Error: null,
    theme,
    mapOptions,
    mapCenter: null,
    mapTilerApiKey: null,
    mapTilerApiKeyLoading: false,
    turnstileToken: null
  },
  mutations: {
    SOCKET_ONOPEN (state) {
      state.socket.isConnected = true
      socketClient.sendJson({ rbnFilter: state.rbnFilter })
    },
    SOCKET_ONCLOSE (state, event) {
      state.socket.isConnected = false
    },
    SOCKET_ONERROR (state, event) {
      console.error(state, event)
      state.socket.isConnected = false
    },
    SOCKET_ONMESSAGE (state, message) {
      if (message.spots) {
        state.spots = decompressKeys(message.spots)
      } else if (message.spot) {
        updateSpot(state, decompressKeys(message.spot))
      } else if (message.deleteSpot) {
        deleteSpotById(state, message.deleteSpot.id)
      } else if (message.rbnSpot) {
        EventBus.emit('rbnSpot', decompressKeys(message.rbnSpot))
      } else if (message.rbnSpotHistory) {
        EventBus.emit('rbnSpotHistory', { rbnSpots: decompressKeys(message.rbnSpotHistory), viewId: message.viewId })
      }
    },
    SOCKET_RECONNECT (state, count) {
      console.info(state, count)
    },
    SOCKET_RECONNECT_ERROR (state) {
      state.socket.reconnectError = true
    },
    setRbnFilter (state, newRbnFilter) {
      state.rbnFilter = newRbnFilter
      if (state.socket.isConnected) {
        socketClient.sendJson({ rbnFilter: state.rbnFilter })
      }
    },
    setAlerts (state, newAlerts) {
      state.alerts = newAlerts
    },
    changeAltitudeUnits (state, newAltitudeUnits) {
      state.altitudeUnits = newAltitudeUnits
      localStorage.setItem('altitudeUnits', newAltitudeUnits)
    },
    updateSpot (state, spot) {
      updateSpot(state, spot)
    },
    deleteSpot (state, spot) {
      deleteSpotById(state, spot.id)
    },
    setMyActivatedSummits (state, newMyActivatedSummits) {
      state.myActivatedSummits = newMyActivatedSummits
    },
    setMyChasedSummits (state, newMyChasedSummits) {
      state.myChasedSummits = newMyChasedSummits
    },
    setMyActivatedSummitsThisYear (state, newMyActivatedSummitsThisYear) {
      state.myActivatedSummitsThisYear = newMyActivatedSummitsThisYear
    },
    setHomeQth (state, newHomeQth) {
      state.homeQth = newHomeQth
    },
    setSpotPage (state, newSpotPage) {
      state.spotPage = newSpotPage
    },
    setAlertPage (state, newAlertPage) {
      state.alertPage = newAlertPage
    },
    setActivatorPage (state, newActivatorPage) {
      state.activatorPage = newActivatorPage
    },
    setMapType (state, newMapType) {
      state.mapType = newMapType
      localStorage.setItem('mapType', newMapType)
    },
    setSentinel2 (state, shown) {
      state.sentinel2 = !!shown
      if (state.sentinel2) {
        localStorage.setItem('sentinel2', '1')
      } else {
        localStorage.removeItem('sentinel2')
      }
    },
    setSentinel2Date (state, date) {
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return
      }
      state.sentinel2Date = date || null
      if (state.sentinel2Date) {
        localStorage.setItem('sentinel2Date', state.sentinel2Date)
      } else {
        localStorage.removeItem('sentinel2Date')
      }
    },
    setSentinel2Loading (state, loading) {
      state.sentinel2Loading = loading
    },
    setSentinel2Error (state, error) {
      state.sentinel2Error = error
    },
    setTheme (state, newTheme) {
      state.theme = newTheme
      localStorage.setItem('theme', newTheme)
      if (newTheme === 'light' || newTheme === 'dark') {
        document.documentElement.dataset.theme = newTheme
      } else {
        delete document.documentElement.dataset.theme
      }
    },
    setMapOption (state, mutation) {
      let value = mutation.value
      if (mutation.option === 'rasterOpacity') {
        rasterOpacity = value = clampRasterOpacity(value)
      }
      if (mutation.option === 'slopeResolution') {
        slopeResolution = value = clampSlopeResolution(value)
      }
      state.mapOptions[mutation.option] = value
      localStorage.setItem('mapOptions', JSON.stringify(state.mapOptions))
    },
    setMapCenter (state, center) {
      state.mapCenter = center
    },
    setMapTilerApiKey (state, key) {
      state.mapTilerApiKey = key
    },
    setMapTilerApiKeyLoading (state, loading) {
      state.mapTilerApiKeyLoading = loading
    },
    setTurnstileToken (state, token) {
      state.turnstileToken = token
    }
  },
  actions: {
    reloadAlerts (context) {
      loadAlerts(true)
    }
  }
})

function updateSpot (state, spot) {
  // Check if we already have a spot with this ID and need to update it
  let existingSpotIndex = state.spots.findIndex(existingSpot => {
    return existingSpot.id === spot.id
  })
  if (existingSpotIndex !== -1) {
    state.spots.splice(existingSpotIndex, 1, spot)
  } else {
    state.spots.push(spot)
    EventBus.emit('sotaSpot', spot)
  }
  removeExpiredSpots(state)
}

function deleteSpotById (state, spotId) {
  let existingSpotIndex = state.spots.findIndex(existingSpot => {
    return existingSpot.id === spotId
  })
  if (existingSpotIndex !== -1) {
    state.spots.splice(existingSpotIndex, 1)
  }
}

function removeExpiredSpots (state) {
  let now = new Date()
  while (state.spots.length > 0) {
    if ((now - new Date(state.spots[0].timeStamp)) > MAX_SPOT_AGE) {
      state.spots.shift()
    } else {
      break
    }
  }
}

function loadAlerts (noCache) {
  let params = {}
  if (noCache) {
    params.noCache = 1
  }
  axios.get(import.meta.env.VITE_API_URL + '/alerts', { params })
    .then(response => {
      store.commit('setAlerts', response.data)
    })
}

loadAlerts(false)
setInterval(loadAlerts, ALERT_UPDATE_INTERVAL)

socketClient = createSocketClient({
  url: import.meta.env.VITE_WSS_URL + '/ws',
  reconnection: true,
  reconnectionDelay: 1000,
  onOpen: event => store.commit('SOCKET_ONOPEN', event),
  onClose: event => store.commit('SOCKET_ONCLOSE', event),
  onError: event => store.commit('SOCKET_ONERROR', event),
  onMessage: (event, client, json) => {
    if (json !== null) {
      store.commit('SOCKET_ONMESSAGE', json)
    }
  },
  onReconnect: count => store.commit('SOCKET_RECONNECT', count),
  onReconnectError: () => store.commit('SOCKET_RECONNECT_ERROR')
})

socketClient.connect()

export default store
