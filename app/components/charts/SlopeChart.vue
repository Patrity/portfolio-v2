<script lang="ts" setup>
// Slopegraph: two columns, one line per row. A crossing line is the whole story.
//   rows: { label, left, right, leftText?, rightText?, _color? }
//   options: { leftLabel, rightLabel, min, max, height }
// To compare two different units, index both to the winner first, so there is still one scale.
import { chartColor, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel }>()
const opt = computed(() => props.panel.options ?? {})
const rows = computed(() => props.panel.rows ?? [])
const height = computed(() => opt.value.height ?? 300)

const domain = computed(() => {
  const values = rows.value.flatMap(r => [r.left, r.right]).map(Number)
  return { min: opt.value.min ?? 0, max: opt.value.max ?? Math.max(...values) }
})
function y(v: number) {
  const span = domain.value.max - domain.value.min || 1
  return 94 - ((v - domain.value.min) / span) * 88
}
// Push labels apart so near-equal values stay readable. The lines keep their true position.
function spread(tops: { i: number, top: number }[]) {
  const gap = (34 / height.value) * 100
  const sorted = [...tops].sort((a, b) => a.top - b.top)
  for (let n = 1; n < sorted.length; n++) {
    if (sorted[n]!.top - sorted[n - 1]!.top < gap) sorted[n]!.top = sorted[n - 1]!.top + gap
  }
  // If that pushed the stack off the bottom, walk it back up.
  const limit = 100 - gap / 2
  if (sorted.length && sorted[sorted.length - 1]!.top > limit) {
    sorted[sorted.length - 1]!.top = limit
    for (let n = sorted.length - 2; n >= 0; n--) {
      if (sorted[n + 1]!.top - sorted[n]!.top < gap) sorted[n]!.top = sorted[n + 1]!.top - gap
    }
  }
  return Object.fromEntries(sorted.map(t => [t.i, t.top]))
}
const leftTops = computed(() => spread(rows.value.map((r, i) => ({ i, top: y(r.left) }))))
const rightTops = computed(() => spread(rows.value.map((r, i) => ({ i, top: y(r.right) }))))
const colorOf = (row: any, i: number) => chartColor(row._color, i + 1)
</script>

<template>
  <div>
    <div class="dc-slope-head">
      <div class="dc-eyebrow">{{ opt.leftLabel }}</div>
      <div />
      <div class="dc-eyebrow text-right">{{ opt.rightLabel }}</div>
    </div>
    <div class="dc-slope" :style="{ height: `${height}px` }">
      <svg class="dc-slope-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line
          v-for="(row, i) in rows"
          :key="row.label"
          x1="0"
          x2="100"
          :y1="y(row.left)"
          :y2="y(row.right)"
          :style="{ stroke: colorOf(row, i) }"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <template v-for="(row, i) in rows" :key="row.label">
        <div class="dc-slope-label dc-slope-left" :style="{ top: `${leftTops[i]}%` }">
          <div class="dc-number text-lg leading-none">{{ row.leftText ?? row.left }}</div>
          <div class="truncate text-[11px] leading-tight text-muted">{{ row.label }}</div>
        </div>
        <div class="dc-slope-label dc-slope-right" :style="{ top: `${rightTops[i]}%` }">
          <div class="dc-number text-lg leading-none">{{ row.rightText ?? row.right }}</div>
          <div class="truncate text-[11px] leading-tight text-muted">{{ row.label }}</div>
        </div>
        <span class="dc-slope-dot" :style="{ left: 'var(--dc-slope-gutter)', top: `${y(row.left)}%`, background: colorOf(row, i) }" />
        <span class="dc-slope-dot" :style="{ left: 'calc(100% - var(--dc-slope-gutter))', top: `${y(row.right)}%`, background: colorOf(row, i) }" />
      </template>
    </div>
  </div>
</template>
