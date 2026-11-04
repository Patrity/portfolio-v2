# Phase 2 — Charts

Invoke the `dataviz` skill BEFORE writing any chart spec — it owns form selection,
the color method, and the palette validator. This file records how its method is
instantiated for this site.

## How charts work here

Charts are real components: Unovis, driven by a JSON file per chart.

```md
::data-chart{chart="<post-slug>/<chart-name>"}
::
```

- **Data:** `content/charts/<post-slug>/<chart-name>.json`, validated in
  `content.config.ts`. The shape lives in `app/utils/chartSpec.ts`.
- **Prerendered:** title, subtitle, footnote, and a `<details>` table holding every
  value, so numbers are in the HTML for search engines. The plot mounts on the
  client inside a reserved box, so nothing jumps.
- **Downloads:** every chart gets `/data/blog/<post>/<chart>.csv` and `.json`
  automatically, from the same file it renders. Larger raw data for a post goes in
  `public/data/blog/<post>/`. Scrub it first (hostnames, IPs, credentials, GPU UUIDs,
  tracebacks with home paths).
- **Narration:** chart text avoids `<p>`, `<li>`, and headings because the follow-along
  player highlights those. Don't add them inside the component.

## Kinds

Set `kind` in the JSON. Reach past bars first: pick the form that makes the point obvious at a
glance. `chart-gallery` is a draft post covering the Unovis kinds at `/blog/chart-gallery` in dev,
and the `gpu-unlock` charts are the best worked examples of the custom ones.

**Our own, rendered on the server with no lazy load (so the data is in the HTML):**

- **`hive`:** honeycomb pictogram where one hex is one unit. `options.fields` compares totals
  (`$36` vs `$961`), and `options.states` makes a stepper. The site's signature chart.
- **`matrix`:** hex heat matrix with group filter chips, for "every model on every card".
- **`dumbbell`:** before and after on one track, with a delta column.
- **`slope`:** slopegraph. A crossing line is the story. Index both sides for two different units.
- **`frames`:** one second of a fixed-rate loop, with ticks at real duration against the budget grid.

**Unovis, mounted on the client inside a reserved box:**

- **`XyChart`:** `bar`, `groupedBar`, `stackedBar`, `range`, `line`, `area`, `scatter` (with
  `_size`, `_group`, whiskers through `yLow` and `yHigh`), `boxplot`, `timeline`, plus `reference` lines
  and `options.bands`, `points`, `brush`, `freeBrush`, and `annotations`
- **`PartChart`:** `donut`, `nestedDonut`, `treemap`, `radialBar`, `heatmap`
- **`FlowChart`:** `sankey`, `graph`, `chord`
- **`MapChart`:** `topojson`, `leaflet`, `flowMap`

**Separate MDC component:** `::render-race{chart="<post>/<name>"}` races stock against unlocked at
measured speeds on real output.

Useful fields: `stats` (big number tiles above any chart), row `note` (small text under a category),
`_color` (a palette slot or `"muted"`), `_labels` (override a displayed value, which is how estimates
like "~700 to 1000" stay honest), and `_phone: true` (keep this scatter label at phone width).

## Conventions

- **Brand:** slot 1 is site green (`#2e850b` light, `#39a10e` dark), titles and big numbers are
  Teko, and cards carry a faint honeycomb. The dataviz validator rejects the brighter `#46c211` as a
  dark-mode mark, so it's only used on numbers. Stock or "before" is `"muted"`, and the winner is green.
- **Direct-label values.** Tooltips exist, but a reader shouldn't need them.
- **Honest footnotes.** Every chart with a methodology caveat (marginal cost, estimated
  rate, excluded data) states it in `footnote`. Credibility is the brand.
- **Long text:** keep `note` short. Rows grow when text is long, but a phone only has
  about 124px for category labels.

## Workflow

1. Pick 2–4 charts that each earn their place (one hero comparison, one
   composition/attribution, one insight). A number that isn't a comparison is a stat
   tile in prose, not a chart.
2. Write the JSON, then look at it in dev at desktop width and at 390px, in both themes. Restart the
   dev server if a JSON edit doesn't show up.
3. Export PNGs for cross-posts (dev.to mangles SVG and can't run the charts):
   `node scripts/export-charts.mjs <post-slug>` with the dev server running. They land in
   `public/images/blog/<post-slug>/`.

## Older charts

Static SVG and PNG files from before this system stay in `public/images/blog/`, because
dev.to cross-posts link to the PNGs. Don't delete them. `scripts/chart-template.mjs` in
this skill is still handy for one-off art that isn't data, like `topology.svg`.
