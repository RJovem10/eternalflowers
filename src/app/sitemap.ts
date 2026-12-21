import type { MetadataRoute } from 'next'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { locales } from '@/i18n/dictionaries'
import { landingSlugs } from '@/content/landing-pages'
import { categoryPath, canonicalCategorySlug, isCategoryVisible } from '@/lib/category-paths'

export const dynamic = 'force-dynamic'

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.NEXT_PUBLIC_SERVER_URL ||
  'https://eternalflowers.pt'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = []

  // ── Static public routes per locale ──────────────────────
  const staticRoutes = ['', '/catalog', '/about']

  for (const locale of locales) {
    for (const route of staticRoutes) {
      entries.push({
        url: `${siteUrl}/${locale}${route}`,
        changeFrequency: route === '' ? 'weekly' : 'weekly',
        priority: route === '' ? 1.0 : 0.8,
      })
    }
  }

  // ── Return policy (non-default locales only; PT canoniza para /return-policy) ──
  for (const locale of locales) {
    if (locale === 'pt') {
      entries.push({
        url: `${siteUrl}/return-policy`,
        changeFrequency: 'monthly',
        priority: 0.3,
      })
    } else {
      entries.push({
        url: `${siteUrl}/${locale}/return-policy`,
        changeFrequency: 'monthly',
        priority: 0.3,
      })
    }
  }

  // ── Semantic landing pages (botanical + orchid) ────────────
  for (const locale of locales) {
    for (const type of Object.keys(landingSlugs) as Array<keyof typeof landingSlugs>) {
      entries.push({
        url: `${siteUrl}/${locale}/${landingSlugs[type][locale]}`,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    }
  }

  // ── Category pages ──────────────────────────────────────
  try {
    const payload = await getPayload({ config })

    const categories = await payload.find({
      collection: 'categories',
      limit: 100,
      depth: 0,
      pagination: false,
    })

    const categorySlugs = new Map<string, number>()
    for (const cat of categories.docs) {
      const slug = canonicalCategorySlug(cat.slug)
      categorySlugs.set(slug, (categorySlugs.get(slug) ?? 0) + 1)
    }

    // Only include visible, unambiguous categories with at least one public product
    for (const cat of categories.docs) {
      if (!isCategoryVisible(cat) || categorySlugs.get(canonicalCategorySlug(cat.slug)) !== 1) continue
      const flowerCount = await payload.count({
        collection: 'flowers',
        where: {
          category: { equals: cat.id },
          isPublic: { equals: true },
        },
      })
      if (flowerCount.totalDocs > 0) {
        for (const locale of locales) {
          entries.push({
            url: `${siteUrl}${categoryPath(locale, cat.slug)}`,
            changeFrequency: 'weekly',
            priority: 0.7,
          })
        }
      }
    }

    // ── Collection pages ─────────────────────────────────────
    const collections = await payload.find({
      collection: 'collections',
      where: { isActive: { equals: true } },
      limit: 100,
      depth: 0,
      pagination: false,
    })

    for (const col of collections.docs) {
      const flowerCount = await payload.count({
        collection: 'flowers',
        where: {
          collections: { in: col.id },
          isPublic: { equals: true },
        },
      })
      if (flowerCount.totalDocs > 0) {
        for (const locale of locales) {
          entries.push({
            url: `${siteUrl}/${locale}/collection/${col.slug}`,
            changeFrequency: 'weekly',
            priority: 0.7,
          })
        }
      }
    }

    // ── Product pages from Payload (only public) ───────────
    const flowers = await payload.find({
      collection: 'flowers',
      limit: 500,
      depth: 0,
      pagination: false,
      where: { isPublic: { equals: true } },
    })

    for (const flower of flowers.docs) {
      const entry: MetadataRoute.Sitemap[number] = {
        url: `${siteUrl}/pt/flower/${flower.id}`,
        changeFrequency: 'monthly',
        priority: 0.6,
      }

      if (flower.updatedAt) {
        entry.lastModified = new Date(flower.updatedAt)
      }

      for (const locale of locales) {
        const localizedEntry = { ...entry, url: `${siteUrl}/${locale}/flower/${flower.id}` }
        entries.push(localizedEntry)
      }
    }
  } catch {
    console.warn('[sitemap] Payload unavailable — returning static entries only. Will retry on next request.')
  }

  return entries
}