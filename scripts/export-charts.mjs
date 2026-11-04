/**
 * Screenshot every ::data-chart on a post to a PNG. dev.to mangles SVG and cannot run the
 * charts, so cross-posts reference these copies.
 *
 * Usage: node scripts/export-charts.mjs <post-slug> [--base=http://localhost:3000]
 *                                       [--out=public/images/blog/<slug>] [--light] [--width=900]
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const args = process.argv.slice(2)
const flag = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback
const slug = args.find(a => !a.startsWith('--'))
if (!slug) {
  console.error('Usage: node scripts/export-charts.mjs <post-slug> [--base=] [--out=] [--light] [--width=]')
  process.exit(1)
}
const base = flag('base', 'http://localhost:3000')
const out = flag('out', `public/images/blog/${slug}`)
const prefix = flag('prefix', '')
const light = args.includes('--light')
const width = Number(flag('width', 900))
mkdirSync(out, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width, height: 1000 },
  deviceScaleFactor: 2,
  colorScheme: light ? 'light' : 'dark',
})
const problems = []
page.on('pageerror', err => problems.push(`pageerror: ${err.message}`))
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type()) && !/payload/i.test(msg.text())) problems.push(`${msg.type()}: ${msg.text().slice(0, 300)}`)
})

await page.goto(`${base}/blog/${slug}`, { waitUntil: 'networkidle' })
await page.evaluate(mode => localStorage.setItem('nuxt-color-mode', mode), light ? 'light' : 'dark')
await page.reload({ waitUntil: 'networkidle' })

// The sticky header and the dev server's DevTools badge float over the page, so keep them out of the shots.
await page.addStyleTag({ content: '#nuxt-devtools-container, nuxt-devtools-frame, header { display: none !important; }' })

const figures = await page.locator('figure.data-chart').all()
for (const figure of figures) {
  const id = (await figure.getAttribute('data-chart-id')).split('/').pop()
  await figure.scrollIntoViewIfNeeded()
  await page.waitForTimeout(1600)
  await figure.screenshot({ path: `${out}/${prefix}${id}.png` })
  console.log(`${out}/${prefix}${id}.png`)
}
await browser.close()
if (problems.length) console.error([...new Set(problems)].join('\n'))
