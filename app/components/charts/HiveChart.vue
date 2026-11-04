<script lang="ts" setup>
// Honeycomb pictogram, the site's own motif. Every cell is one unit, so area is the data.
//   options.fields: [{ label, note, value, segments: [{ count, color, label }], total }]
//   options.states: [{ label, lit, value, note }] turns one field into a stepper (options.total cells)
// All cells of one color share a single path, which keeps a 961-cell chart small in the HTML.
import { chartColor, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel }>()
const opt = computed(() => props.panel.options ?? {})
const columns = computed<number>(() => opt.value.columns ?? 40)
const states = computed<any[]>(() => opt.value.states ?? [])
const stateIndex = ref<number>(opt.value.start ?? 0)
const animatedLit = ref<number | null>(null)

const SQRT3 = Math.sqrt(3)
const R = 1
const fmt = (n: number) => String(Math.round(n * 100) / 100)

function cellPath(i: number) {
  const row = Math.floor(i / columns.value)
  const col = i % columns.value
  const x = (col + 0.5 + (row % 2 ? 0.5 : 0)) * SQRT3 * R
  const y = R + row * 1.5 * R
  const r = R * 0.9
  const dx = fmt((SQRT3 / 2) * r)
  const half = fmt(r / 2)
  return `M${fmt(x)} ${fmt(y - r)}l${dx} ${half}v${fmt(r)}l-${dx} ${half}l-${dx} -${half}v-${fmt(r)}z`
}
function rangePath(from: number, to: number) {
  let d = ''
  for (let i = from; i < to; i++) d += cellPath(i)
  return d
}
function fieldBox(total: number) {
  const rows = Math.ceil(total / columns.value)
  const width = (columns.value + (rows > 1 ? 0.5 : 0)) * SQRT3 * R
  return { width, height: 2 * R + (rows - 1) * 1.5 * R }
}

const fields = computed(() => {
  if (states.value.length) {
    const total = opt.value.total as number
    const state = states.value[stateIndex.value]
    const lit = Math.round(animatedLit.value ?? state.lit)
    return [{
      label: state.label,
      note: state.note,
      value: state.value,
      box: fieldBox(total),
      paths: [
        { color: 'var(--chart-1)', d: rangePath(0, lit), lit: true },
        { color: 'var(--chart-cell-empty)', d: rangePath(lit, total), lit: false },
      ],
    }]
  }
  return (opt.value.fields ?? []).map((field: any) => {
    const used = field.segments.reduce((sum: number, s: any) => sum + s.count, 0)
    const total = field.total ?? used
    let cursor = 0
    const paths = field.segments.map((s: any) => {
      const path = { color: chartColor(s.color, 1), d: rangePath(cursor, cursor + s.count), lit: true }
      cursor += s.count
      return path
    })
    if (total > used) paths.push({ color: 'var(--chart-cell-empty)', d: rangePath(used, total), lit: false })
    return { ...field, box: fieldBox(total), paths }
  })
})

const legend = computed(() => {
  const seen = new Map<string, string>()
  for (const field of opt.value.fields ?? []) {
    for (const s of field.segments) if (s.label) seen.set(s.label, chartColor(s.color, 1))
  }
  return [...seen].map(([label, color]) => ({ label, color }))
})

let raf = 0
let stepTimer: ReturnType<typeof setTimeout> | undefined
function choose(index: number) {
  // A reader's choice beats the autoplay.
  if (stepTimer) clearTimeout(stepTimer)
  goTo(index)
}
function goTo(index: number) {
  const from = states.value[stateIndex.value].lit
  const to = states.value[index].lit
  stateIndex.value = index
  cancelAnimationFrame(raf)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    animatedLit.value = null
    return
  }
  const started = performance.now()
  const tick = (now: number) => {
    const t = Math.min((now - started) / 900, 1)
    animatedLit.value = from + (to - from) * (1 - (1 - t) ** 3)
    if (t < 1) raf = requestAnimationFrame(tick)
    else animatedLit.value = null
  }
  raf = requestAnimationFrame(tick)
}

// The stepper plays once when it scrolls in, ending on the state the post is about.
const root = ref<HTMLElement>()
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!states.value.length || !root.value) return
  const steps = (opt.value.autoplay ?? []) as number[]
  observer = new IntersectionObserver((entries) => {
    if (!entries.some(e => e.isIntersecting)) return
    observer?.disconnect()
    steps.forEach((step, i) => {
      stepTimer = setTimeout(() => goTo(step), 500 + i * 1500)
    })
  }, { threshold: 0.5 })
  observer.observe(root.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(raf)
  if (stepTimer) clearTimeout(stepTimer)
})
</script>

<template>
  <div ref="root" class="space-y-5">
    <div v-if="states.length" class="flex flex-wrap gap-2" role="group" aria-label="Choose a state">
      <button
        v-for="(state, i) in states"
        :key="state.label"
        type="button"
        class="dc-chip"
        :class="{ 'dc-chip-on': i === stateIndex }"
        :aria-pressed="i === stateIndex"
        @click="choose(i)"
      >
        {{ state.short ?? state.label }}
      </button>
    </div>

    <div v-for="field in fields" :key="field.label">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <div class="min-w-0">
          <div class="text-sm font-medium text-highlighted">{{ field.label }}</div>
          <div v-if="field.note" class="text-xs text-muted">{{ field.note }}</div>
        </div>
        <div v-if="field.value" class="dc-number text-3xl leading-none">{{ field.value }}</div>
      </div>
      <svg
        :viewBox="`0 0 ${field.box.width} ${field.box.height}`"
        class="block h-auto w-full"
        role="img"
        :aria-label="`${field.label}: ${field.value ?? ''}`"
      >
        <path
          v-for="(p, i) in field.paths"
          :key="i"
          :d="p.d"
          :style="{ fill: p.color }"
          :class="{ 'dc-hive-lit': p.lit }"
        />
      </svg>
    </div>

    <div v-if="legend.length > 1" class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <span v-for="item in legend" :key="item.label" class="inline-flex items-center gap-1.5">
        <span class="dc-hex-key" :style="{ background: item.color }" />{{ item.label }}
      </span>
    </div>
  </div>
</template>
