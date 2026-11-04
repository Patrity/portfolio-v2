<script lang="ts" setup>
// One second of a fixed-rate loop. Each block is one tick at its real duration, laid over the
// budget grid, so a loop that runs over budget visibly falls out of step and runs out of second.
//   options: { window: 1000, budget: 50, tracks: [{ label, note, ms, value, color }] }
import { chartColor, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel }>()
const opt = computed(() => props.panel.options ?? {})
const windowMs = computed<number>(() => opt.value.window ?? 1000)
const budget = computed<number>(() => opt.value.budget ?? 50)
const slots = computed(() => Math.round(windowMs.value / budget.value))

function blocks(ms: number) {
  const out: { left: number, width: number }[] = []
  // Under budget, a tick starts on the beat and then waits. Over budget, the next one starts late.
  const step = Math.max(ms, budget.value)
  for (let start = 0; start < windowMs.value; start += step) {
    const width = Math.min(ms, windowMs.value - start)
    out.push({ left: (start / windowMs.value) * 100, width: Math.max((width / windowMs.value) * 100, 0.2) })
  }
  return out
}
</script>

<template>
  <div class="space-y-5">
    <div v-for="track in opt.tracks" :key="track.label">
      <div class="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4">
        <div class="min-w-0 leading-tight">
          <div class="text-sm font-medium text-highlighted">{{ track.label }}</div>
          <div v-if="track.note" class="text-xs text-muted">{{ track.note }}</div>
        </div>
        <div class="dc-number text-3xl leading-none">{{ track.value }}</div>
      </div>
      <div class="dc-frames">
        <span v-for="n in slots - 1" :key="n" class="dc-frames-grid" :style="{ left: `${(n / slots) * 100}%` }" />
        <span
          v-for="(block, i) in blocks(track.ms)"
          :key="i"
          class="dc-frames-tick"
          :style="{ left: `${block.left}%`, width: `${block.width}%`, background: chartColor(track.color, 1) }"
        />
      </div>
    </div>
    <div class="flex justify-between text-[11px] text-muted">
      <span>0 ms</span>
      <span>Grid lines: the {{ budget }} ms budget for each tick</span>
      <span>{{ windowMs }} ms</span>
    </div>
  </div>
</template>
