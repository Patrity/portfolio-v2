<script lang="ts" setup>
// Heat matrix built from hex cells. Rows are grouped, and chips filter the groups.
//   options: { columns: [{ key, label }], max, min, mode: 'gain' | 'value', flatBelow, decimals, suffix }
import { formatValue, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel }>()
const opt = computed(() => props.panel.options ?? {})
const columns = computed<{ key: string, label: string }[]>(() => opt.value.columns ?? [])
const rows = computed(() => props.panel.rows ?? [])
const groups = computed(() => [...new Set(rows.value.map(r => r._group).filter(Boolean))] as string[])
const active = ref('All')

const grouped = computed(() => {
  const out: { group: string, rows: any[] }[] = []
  for (const row of rows.value) {
    const group = row._group ?? ''
    if (active.value !== 'All' && group !== active.value) continue
    const last = out[out.length - 1]
    if (last?.group === group) last.rows.push(row)
    else out.push({ group, rows: [row] })
  }
  return out
})

const max = computed(() => opt.value.max ?? Math.max(...rows.value.flatMap(r => columns.value.map(c => Number(r[c.key]) || 0))))
const min = computed(() => opt.value.min ?? 0)
const isGain = computed(() => (opt.value.mode ?? 'gain') === 'gain')

function strength(v: number) {
  return Math.max(0, Math.min(1, (v - min.value) / ((max.value - min.value) || 1)))
}
function isFlat(v: number) {
  return isGain.value && Math.abs(v) < (opt.value.flatBelow ?? 3)
}
function cellStyle(v: unknown) {
  if (typeof v !== 'number') return {}
  if (isFlat(v)) return { background: 'var(--chart-cell-empty)' }
  const s = strength(v)
  return { background: `color-mix(in oklab, var(--chart-1) ${Math.round(18 + s * 82)}%, var(--chart-surface))` }
}
function strong(v: unknown) {
  return typeof v === 'number' && !isFlat(v) && strength(v) > 0.45
}
function cellText(v: unknown) {
  if (typeof v !== 'number') return ''
  const text = formatValue(Math.abs(v), { key: '', label: '', decimals: opt.value.decimals ?? 0 })
  if (!isGain.value) return `${text}${opt.value.suffix ?? ''}`
  if (Math.round(Math.abs(v)) === 0) return '0'
  return `${v < 0 ? '-' : '+'}${text}`
}
</script>

<template>
  <div>
    <div v-if="groups.length > 1" class="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by workload">
      <button
        v-for="name in ['All', ...groups]"
        :key="name"
        type="button"
        class="dc-chip"
        :class="{ 'dc-chip-on': active === name }"
        :aria-pressed="active === name"
        @click="active = name"
      >
        {{ name }}
      </button>
    </div>

    <div class="overflow-x-auto">
      <div class="min-w-fit">
        <div class="dc-matrix-row" :style="{ '--dc-cols': columns.length }">
          <div />
          <div v-for="c in columns" :key="c.key" class="text-center text-[11px] font-medium leading-tight text-muted">{{ c.label }}</div>
        </div>
        <template v-for="block in grouped" :key="block.group">
          <div v-if="block.group" class="dc-eyebrow mb-1 mt-4">{{ block.group }}</div>
          <div
            v-for="row in block.rows"
            :key="row.label"
            class="dc-matrix-row"
            :style="{ '--dc-cols': columns.length }"
          >
            <div class="min-w-0 pr-2 leading-tight">
              <div class="text-[13px] text-default">{{ row.label }}</div>
              <div v-if="row.note" class="text-[11px] text-muted">{{ row.note }}</div>
            </div>
            <div
              v-for="c in columns"
              :key="c.key"
              class="dc-hex-cell"
              :class="{ 'dc-hex-strong': strong(row[c.key]), 'dc-hex-none': typeof row[c.key] !== 'number' }"
              :style="cellStyle(row[c.key])"
              :title="typeof row[c.key] === 'number' ? `${row.label}, ${c.label}: ${cellText(row[c.key])}` : `${row.label}: not tested on ${c.label}`"
            >
              {{ cellText(row[c.key]) }}
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
