<script lang="ts" setup>
// A live race at the measured speeds, on real renders from the benchmark.
//   ::render-race{chart="gpu-unlock/render-race"}
//   ::
// Rows: { id, label, format, engine, stock, unlocked, media, video?, unit }. Prerendered with final
// numbers, so a reader without JavaScript still gets the result.
import type { ChartSpec } from '~/utils/chartSpec'

const props = defineProps<{ chart: string }>()
const { data } = await useAsyncData(`chart-${props.chart}`, () =>
  queryCollection('charts').where('stem', '=', `charts/${props.chart}`).first())
const spec = computed(() => data.value as unknown as ChartSpec | null)
const rows = computed<any[]>(() => spec.value?.rows ?? [])
const selected = ref(0)
const current = computed(() => rows.value[selected.value])

// Long jobs play faster, and the UI says so. Nobody is watching 107 seconds of a bar.
const TARGET_SECONDS = 12
const speed = computed(() => (current.value ? Math.max(1, Math.round(current.value.stock / TARGET_SECONDS)) : 1))

const elapsed = ref<number | null>(null)
const running = ref(false)
let raf = 0
function run() {
  cancelAnimationFrame(raf)
  if (!current.value) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    elapsed.value = null
    running.value = false
    return
  }
  const started = performance.now()
  running.value = true
  const stock = current.value.stock
  const tick = (now: number) => {
    const seconds = ((now - started) / 1000) * speed.value
    elapsed.value = seconds
    if (seconds < stock) raf = requestAnimationFrame(tick)
    else {
      elapsed.value = null
      running.value = false
    }
  }
  raf = requestAnimationFrame(tick)
}
function pick(i: number) {
  selected.value = i
  run()
}

function progress(target: number) {
  return elapsed.value === null ? 100 : Math.min((elapsed.value / target) * 100, 100)
}
function clock(target: number) {
  return (elapsed.value === null ? target : Math.min(elapsed.value, target)).toFixed(1)
}
const unlockedDone = computed(() => !!current.value && (elapsed.value === null || elapsed.value >= current.value.unlocked))
const gain = computed(() => (current.value ? Math.round((current.value.stock / current.value.unlocked - 1) * 100) : 0))
const margin = computed(() => (current.value ? (current.value.stock - current.value.unlocked).toFixed(1) : ''))

const root = ref<HTMLElement>()
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!root.value) return
  observer = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) {
      observer?.disconnect()
      run()
    }
  }, { threshold: 0.4 })
  observer.observe(root.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(raf)
})
</script>

<template>
  <figure v-if="spec && current" ref="root" class="data-chart not-prose my-8" :data-chart-id="chart">
    <figcaption class="mb-4">
      <div class="dc-title">{{ spec.title }}</div>
      <div v-if="spec.subtitle" class="mt-1 text-sm text-muted">{{ spec.subtitle }}</div>
    </figcaption>

    <div class="mb-4 flex flex-wrap gap-2" role="group" aria-label="Choose a model">
      <button
        v-for="(row, i) in rows"
        :key="row.id"
        type="button"
        class="dc-chip"
        :class="{ 'dc-chip-on': i === selected }"
        :aria-pressed="i === selected"
        @click="pick(i)"
      >
        {{ row.label }}
      </button>
    </div>

    <div class="dc-race">
      <div class="dc-race-media">
        <video
          v-if="current.video"
          :key="current.id"
          :src="current.video"
          :poster="current.media"
          class="block aspect-square w-full rounded-lg object-cover"
          muted
          loop
          playsinline
          autoplay
          preload="none"
          :aria-label="`${current.label} output`"
        />
        <img
          v-else
          :key="current.id"
          :src="current.media"
          :alt="`${current.label} render from the benchmark. Stock and unlocked runs used the same seed.`"
          class="block aspect-square w-full rounded-lg object-cover"
          loading="lazy"
        >
      </div>
      <div class="dc-race-tracks">
        <div class="dc-eyebrow">{{ current.format }} on {{ current.engine }}</div>
        <div>
          <div class="mb-1 flex items-baseline justify-between text-xs text-muted">
            <span>Stock</span>
            <span class="dc-number dc-number-muted text-2xl leading-none">{{ clock(current.stock) }}s</span>
          </div>
          <div class="dc-race-bar"><div class="dc-race-fill dc-race-fill-muted" :style="{ width: `${progress(current.stock)}%` }" /></div>
        </div>
        <div>
          <div class="mb-1 flex items-baseline justify-between text-xs text-muted">
            <span>Unlocked</span>
            <span class="dc-number text-2xl leading-none">{{ clock(current.unlocked) }}s</span>
          </div>
          <div class="dc-race-bar"><div class="dc-race-fill" :style="{ width: `${progress(current.unlocked)}%` }" /></div>
        </div>
        <div class="dc-race-result" :class="{ 'opacity-0': !unlockedDone }">
          <span class="dc-number text-4xl leading-none">{{ gain >= 2 ? `+${gain}%` : `${gain >= 0 ? '+' : ''}${gain}%` }}</span>
          <span class="text-xs text-muted">{{ Number(margin) >= 0.5 ? `${margin} seconds back per ${current.unit}` : 'Nothing to see here. The cap never touched it.' }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-3 text-[11px] text-muted">
          <button type="button" class="dc-chip" :disabled="running" @click="run">{{ running ? 'Racing' : 'Race again' }}</button>
          <span>{{ speed > 1 ? `Playing at ${speed}x` : 'Playing in real time' }}</span>
        </div>
      </div>
    </div>

    <div v-if="spec.footnote" class="mt-4 text-xs leading-relaxed text-muted">{{ spec.footnote }}</div>
  </figure>
</template>
