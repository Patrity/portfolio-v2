// Downloads for each ::data-chart: /data/blog/<post>/<chart>.csv and .json. They are generated
// from the same content/charts file the chart renders, so the two cannot drift apart.
// Prerendered through the route list in nuxt.config.ts.
import { chartCsv, type ChartSpec } from '~/utils/chartSpec'

export default defineEventHandler(async (event) => {
  const file = getRouterParam(event, 'file') ?? ''
  const match = file.match(/^(.+)\.(csv|json)$/)
  if (!match) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const [, name, format] = match

  const doc = await queryCollection(event, 'charts').where('stem', '=', `charts/${name}`).first()
  if (!doc) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  // Optional columns come back from the database as null, so drop them from the download.
  const { id: _id, stem: _stem, extension: _ext, meta: _meta, ...rest } = doc as any
  const spec = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== null))
  if (format === 'json') {
    setResponseHeader(event, 'content-type', 'application/json; charset=utf-8')
    return JSON.stringify(spec, null, 2)
  }
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  return chartCsv(spec as unknown as ChartSpec)
})
