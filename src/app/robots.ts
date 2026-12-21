import type { MetadataRoute } from 'next'
import { getPayloadClient } from '@/payload'
import { publicProductImageRules } from '@/lib/public-product-image-rules'

export const dynamic = 'force-dynamic'

export default async function robots(): Promise<MetadataRoute.Robots> {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_SERVER_URL ||
    'https://eternalflowers.pt'

  let publicImages: string[] = []

  try {
    const payload = await getPayloadClient()
    const products = []
    let page = 1

    // Fetch all published products, with resolved media references (including galleries).
    while (true) {
      const result = await payload.find({
        collection: 'flowers',
        where: { isPublic: { equals: true } },
        select: { isPublic: true, image: true, images: true },
        depth: 1,
        limit: 100,
        page,
        pagination: true,
      })
      products.push(...result.docs)
      if (!result.hasNextPage) break
      page += 1
    }

    publicImages = publicProductImageRules(products, siteUrl)
  } catch {
    // Fail closed: never permit the entire media endpoint if the CMS is unavailable.
    console.warn('[robots] Could not resolve public product images; keeping media blocked.')
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', ...publicImages],
        disallow: ['/admin', '/api'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
