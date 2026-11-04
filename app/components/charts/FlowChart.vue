<script lang="ts" setup>
// Network and flow charts. Data lives in panel.options: { nodes, links }.
import { VisChordDiagram, VisFlowLegend, VisGraph, VisSankey, VisSingleContainer, VisTooltip } from '@unovis/vue'
import { ChordDiagram, Graph, Sankey } from '@unovis/ts'
import { chartColor, escapeHtml, type ChartPanel } from '~/utils/chartSpec'

const props = defineProps<{ panel: ChartPanel, height: number }>()

const opt = computed(() => props.panel.options ?? {})
const data = computed(() => ({ nodes: opt.value.nodes ?? [], links: opt.value.links ?? [] }))
const nodeLabel = (d: any) => d.label ?? d.id
const nodeColor = (d: any) => chartColor(d._color ?? 1)
const linkValue = (d: any) => d.value
const linkTip = (d: any) => {
  const name = (end: any) => escapeHtml(end?.label ?? end?.id ?? end)
  return `<strong>${escapeHtml(d.value ?? '')}</strong> ${name(d.source)} to ${name(d.target)}`
}
const nodeTip = (d: any) => escapeHtml(nodeLabel(d))
const triggers = computed(() => ({
  [Sankey.selectors.node]: nodeTip,
  [Sankey.selectors.link]: linkTip,
  [Graph.selectors.node]: nodeTip,
  [ChordDiagram.selectors.node]: nodeTip,
  [ChordDiagram.selectors.link]: linkTip,
}))
</script>

<template>
  <!-- A Sankey truncates its labels below about 640px, so phones scroll it sideways. -->
  <div class="overflow-x-auto"><div :class="panel.kind === 'sankey' ? 'min-w-[640px]' : ''">
  <VisFlowLegend v-if="panel.kind === 'sankey' && opt.flowLegend" :items="opt.flowLegend" />
  <VisSingleContainer :data="data" :height="height">
    <VisSankey
      v-if="panel.kind === 'sankey'"
      :label="nodeLabel"
      :node-color="nodeColor"
      :link-value="linkValue"
:link-color="(d: any) => `color-mix(in oklab, ${chartColor(d._color ?? 'muted')} 42%, transparent)`"
      :node-width="14"
      :node-padding="opt.nodePadding ?? 14"
      label-position="auto"
      :label-max-width="opt.labelMaxWidth ?? 170"
    />
    <VisGraph
      v-else-if="panel.kind === 'graph'"
      :node-label="nodeLabel"
      :node-fill="nodeColor"
      :node-stroke="nodeColor"
      :link-label="undefined"
      :layout-type="opt.layout ?? 'force'"
      :layout-parallel-node-sub-group="undefined"
      :layout-non-connected-aside="false"
      :layout-parallel-group-width="undefined"
      :node-size="opt.nodeSize ?? 40"
      :node-shape="opt.nodeShape ?? 'hexagon'"
      :node-icon="(d: any) => d.icon"
      :node-group="(d: any) => d.group"
    />
    <VisChordDiagram
      v-else
      :node-label="nodeLabel"
      :node-color="nodeColor"
      :link-value="linkValue"
    />
    <VisTooltip :triggers="triggers" />
  </VisSingleContainer>
  </div></div>
</template>
