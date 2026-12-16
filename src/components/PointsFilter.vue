<template>
  <b-dropdown ref="dropdown" class="points-filter" :class="{ 'has-value': active }" aria-role="dialog">
    <template #trigger>
      <b-button icon-right="angle-down" :title="summary" :aria-label="active ? summary : 'Filter by summit points'">
        <span v-if="!active">Points</span>
        <span v-else class="trigger-value" aria-hidden="true">
          <span class="op">{{ op === 'lte' ? '≤' : '≥' }}</span>
          <span class="pt mini" :class="'pts-' + numericValue">{{ numericValue }}</span>
        </span>
      </b-button>
    </template>
    <b-dropdown-item custom paddingless :focusable="false">
      <div class="panel">
        <div class="ops" role="group" aria-label="How to compare summit points">
          <button type="button" :class="{ on: op !== 'lte' }" :aria-pressed="op !== 'lte'" @click="setOp('gte')">At least <span class="op-symbol">≥</span></button>
          <button type="button" :class="{ on: op === 'lte' }" :aria-pressed="op === 'lte'" @click="setOp('lte')">At most <span class="op-symbol">≤</span></button>
        </div>
        <div class="scale" role="group" :aria-label="summary">
          <div v-if="active" class="range" :style="rangeStyle" />
          <button
            v-for="(point, index) in pointValues"
            :key="point"
            type="button"
            class="pt"
            :class="['pts-' + point, { selected: numericValue === point, excluded: !isIncluded(point) }]"
            :style="{ gridColumn: String(index + 1) }"
            :aria-pressed="numericValue === point"
            :title="chipLabel(point)"
            @click="togglePoint(point)"
          >{{ point }}</button>
        </div>
        <div class="summary-row" :class="{ 'is-set': active }">
          <p class="summary">{{ summary }}</p>
          <button v-if="active" type="button" class="show-all" @click="clear">Show all</button>
        </div>
      </div>
    </b-dropdown-item>
  </b-dropdown>
</template>

<script>
// Same palette as SummitPointsLabel, so a filtered value matches the badge in the list.
const POINT_VALUES = [1, 2, 4, 6, 8, 10]

export default {
  name: 'PointsFilter',
  props: {
    op: {
      type: String,
      default: 'gte'
    },
    value: {
      type: [Number, String],
      default: null
    }
  },
  emits: ['update:op', 'update:value'],
  data () {
    return {
      pointValues: POINT_VALUES
    }
  },
  computed: {
    numericValue () {
      const n = Number(this.value)
      return POINT_VALUES.includes(n) ? n : null
    },
    active () {
      return this.numericValue !== null
    },
    summary () {
      if (!this.active) {
        return 'Any summit points'
      }
      const word = this.numericValue === 1 ? 'point' : 'points'
      return (this.op === 'lte' ? 'At most ' : 'At least ') + this.numericValue + ' ' + word
    },
    rangeStyle () {
      if (!this.active) {
        return null
      }
      const index = POINT_VALUES.indexOf(this.numericValue)
      // Grid line numbers are 1-based and the end line is exclusive.
      // "At most" highlights from the first value through the chosen one;
      // "at least" highlights from the chosen value through the last.
      const start = this.op === 'lte' ? 1 : index + 1
      const end = this.op === 'lte' ? index + 2 : POINT_VALUES.length + 1
      return { gridColumn: start + ' / ' + end }
    }
  },
  methods: {
    setOp (op) {
      if (op === this.op) return
      this.$emit('update:op', op)
      // Switching at least/at most only changes the list once a value is chosen.
      if (this.active) this.closeIfModal()
    },
    togglePoint (point) {
      this.$emit('update:value', this.numericValue === point ? null : point)
      this.closeIfModal()
    },
    clear () {
      this.$emit('update:value', null)
      this.closeIfModal()
    },
    closeIfModal () {
      // Below the desktop breakpoint Buefy shows this dropdown as a modal.
      if (this.$mq.desktop) return
      if (this.$refs.dropdown) this.$refs.dropdown.isActive = false
    },
    isIncluded (point) {
      if (!this.active) {
        return true
      }
      if (this.op === 'lte') {
        return point <= this.numericValue
      }
      return point >= this.numericValue
    },
    chipLabel (point) {
      if (this.numericValue === point) {
        return 'Show any summit points'
      }
      const word = point === 1 ? 'point' : 'points'
      return (this.op === 'lte' ? 'At most ' : 'At least ') + point + ' ' + word
    }
  }
}
</script>

<style scoped>
.points-filter.has-value :deep(.dropdown-trigger .button) {
  border-color: var(--bulma-link);
  color: var(--bulma-link);
}
.trigger-value {
  display: inline-flex;
  align-items: center;
  gap: 0.35em;
}
.op {
  font-weight: 700;
  line-height: 1;
}
.points-filter :deep(.dropdown-menu > .dropdown-content > .dropdown-item),
.points-filter.is-mobile-modal :deep(.dropdown-menu > .dropdown-content > .dropdown-item) {
  padding: 0;
  background-color: transparent;
}
.points-filter :deep(.dropdown-item:hover),
.points-filter :deep(.dropdown-item:focus) {
  background-color: transparent;
}
.panel {
  width: 18rem;
  padding: 0.85rem 0.95rem 0.75rem;
}
@media (max-width: 1023px) {
  .panel {
    width: auto;
  }
}
.ops {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.2rem;
  padding: 0.2rem;
  border-radius: 0.65rem;
  background: var(--bulma-background);
  border: 1px solid var(--bulma-border);
}
.ops button {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--bulma-text);
  font: inherit;
  font-weight: 600;
  font-size: 0.9rem;
  line-height: 1.2;
  padding: 0.45rem 0.5rem;
  border-radius: 0.45rem;
  cursor: pointer;
}
.ops button.on {
  background: var(--bulma-link);
  color: var(--bulma-link-invert, #fff);
}
.op-symbol {
  margin-left: 0.2em;
}
.ops button:focus-visible,
.pt:focus-visible,
.show-all:focus-visible {
  outline: 2px solid var(--bulma-link);
  outline-offset: 2px;
}
.scale {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  column-gap: 0.35rem;
  margin-top: 0.85rem;
  padding: 0.35rem 0.1rem;
  justify-items: center;
}
.range {
  grid-row: 1;
  justify-self: stretch;
  align-self: stretch;
  border-radius: 0.55rem;
  background: color-mix(in srgb, var(--bulma-link) 20%, transparent);
  z-index: 0;
}
.pt {
  grid-row: 1;
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.15em;
  height: 2.15em;
  padding: 0 0.35em;
  border: 0;
  border-radius: 0.4rem;
  color: #fff;
  font: inherit;
  font-weight: 700;
  font-size: 0.95rem;
  line-height: 1;
  cursor: pointer;
  transition: transform 0.12s ease, opacity 0.12s ease;
}
.pt.mini {
  min-width: 1.45em;
  height: 1.45em;
  padding: 0 0.2em;
  font-size: 0.8rem;
  border-radius: 0.3rem;
  cursor: inherit;
}
.pt.pts-1 { background-color: #4d7a20; }
.pt.pts-2 { background-color: #6da536; }
.pt.pts-4 { background-color: #aea727; }
.pt.pts-6 { background-color: #efa818; }
.pt.pts-8 { background-color: #dc5d04; }
.pt.pts-10 { background-color: #c8101e; }
.pt.excluded {
  opacity: 0.38;
}
.pt.selected {
  box-shadow: 0 0 0 2px var(--bulma-scheme-main), 0 0 0 4px var(--bulma-link);
}
.scale .pt:hover {
  transform: translateY(-1px);
}
.pt.excluded:hover,
.pt.excluded:focus-visible {
  opacity: 0.85;
}
.summary-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  margin-top: 0.8rem;
  min-height: 1.6em;
}
.summary-row.is-set {
  justify-content: space-between;
}
.summary {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--bulma-text-weak);
}
.summary-row.is-set .summary {
  color: var(--bulma-text);
}
.show-all {
  appearance: none;
  margin-left: auto;
  border: 0;
  background: none;
  padding: 0.1rem 0;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--bulma-link);
  cursor: pointer;
  white-space: nowrap;
}
.show-all:hover {
  text-decoration: underline;
}
</style>
