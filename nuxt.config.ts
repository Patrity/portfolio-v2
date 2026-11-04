// https://nuxt.com/docs/api/configuration/nuxt-config
import { readdirSync } from 'node:fs'

// The crawler skips non-HTML links, so chart downloads have to be listed explicitly.
const chartDownloads = (readdirSync('content/charts', { recursive: true }) as string[])
  .filter(file => file.endsWith('.json') && !file.startsWith('chart-gallery'))
  .map(file => file.replace(/\.json$/, ''))
  .flatMap(name => [`/data/blog/${name}.csv`, `/data/blog/${name}.json`])

export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  modules: ['@nuxt/ui', '@nuxt/fonts', '@nuxtjs/seo', '@nuxt/content', '@nuxt/image', 'nuxt-umami', '@nuxtjs/turnstile'],
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  app: {
    head: {
      htmlAttrs: {
        lang: 'en',
      },
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'alternate', type: 'application/rss+xml', title: 'TechHive Labs', href: '/rss.xml' },
      ],
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'format-detection', content: 'telephone=no' },
        { name: 'author', content: 'Tony Costanzo' },
        { name: 'theme-color', content: '#000000' },
        // Twitter Card
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:site', content: '@Patrity' },
        { name: 'twitter:creator', content: '@Patrity' },
        // Default OG tags (will be overridden by pages)
        { property: 'og:type', content: 'website' },
        { property: 'og:locale', content: 'en_US' },
        { property: 'og:site_name', content: 'TechHive Labs' },
      ],
    }
  },
  routeRules: {
    '/': { prerender: true },
    '/blog': { prerender: true },
    '/blog/**': { prerender: true },
    '/projects': { prerender: true },
    '/projects/**': { prerender: true },
    '/about': { prerender: true },
  },
  nitro: {
    prerender: {
      // enabled by default with nuxt generate, not required
      crawlLinks: true,
      // add any routes to prerender
      routes: [
        '/',
        '/about',
        '/blog',
        '/projects',
        '/sitemap.xml',
        '/rss.xml',
        ...chartDownloads,
      ]

    }
  },
  content: {
    preview: {
      api: 'https://api.nuxt.studio'
    }
  },
  site: {
    url: 'https://www.techhivelabs.net',
    name: 'TechHive Labs',
    description: 'Tony Costanzo builds software on billion-dollar construction projects, runs a homelab full of GPUs, and writes lab notes on AI agents, local inference, and whatever broke this weekend.',
    defaultLocale: 'en',
  },
  
  seo: {
    redirectToCanonicalSiteUrl: true
  },

  fonts: {
    families: [
      { name: 'Teko', provider: 'google', weights: [400, 500, 600, 700] },
    ],
  },

  umami: {
    id: '27f65d7d-3ef5-4e46-bfdf-182b3d6d2bf4',
    host: 'https://analytics.patrity.com',
    // Disable in development
    ignoreLocalhost: true,
    // Domains to track (production only)
    domains: ['techhivelabs.net', 'www.techhivelabs.net'],
    // Auto track page views
    autoTrack: true,
    proxy: 'cloak',
  },
  
  ogImage: {
    enabled: true,
    defaults: {
      width: 1200,
      height: 630, // match the TechHive card so og:image:width/height are honest
      cacheMaxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
      renderer: 'satori',
      props: {
        colorMode: 'dark',
      }
    },
    fonts: [
      'Inter:400',
      'Inter:700',
      'Teko:700',
    ],
  },
  
  sitemap: {
    // Draft-only test page for the chart component. Drafts otherwise still land in the sitemap.
    exclude: ['/blog/chart-gallery'],
  },

  robots: {
    enabled: true,
    blockNonSeoBots: true,
    credits: false,
    groups: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/admin/'],
      }
    ],
    sitemap: '/sitemap.xml'
  },

  turnstile: {
    siteKey: process.env.NUXT_TURNSTILE_SITE_KEY,
  },

  runtimeConfig: {
    turnstile: {
      secretKey: process.env.NUXT_TURNSTILE_SECRET_KEY
    },
    public: {
      // "Live from the rig" strip on the homepage reads MyMind's public, curated homelab
      // status (GET /api/public/rig, CORS *). Override with NUXT_PUBLIC_RIG_STATUS_URL; set it
      // to an empty string to hide the strip entirely.
      rigStatusUrl: 'https://brain.costanzoclan.com/api/public/rig',
    },
  }
})