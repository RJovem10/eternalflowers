import type { Payload } from 'payload'
import type { Locale } from '@/i18n/dictionaries'
import type { Category } from '@/payload-types'
import { payloadLocaleOptions } from '@/lib/payload-locale'
import { canonicalCategorySlug, isCategoryVisible } from '@/lib/category-paths'

export async function resolvePublicCategory(payload: Payload, locale: Locale, slug: string): Promise<Category | null> {
  const canonical = canonicalCategorySlug(slug)

  if (canonical === 'aneis') {
    // Match in application code so legacy Unicode storage/encoding cannot prevent lookup.
    // The CMS category can remain accented; product relationships use its unchanged id.
    const matches: Category[] = []
    let page = 1
    while (true) {
      const result = await payload.find({
        collection: 'categories',
        depth: 0,
        limit: 100,
        page,
        pagination: true,
        ...payloadLocaleOptions(locale),
      })
      matches.push(...result.docs.filter((category) => canonicalCategorySlug(category.slug) === canonical))
      if (!result.hasNextPage) break
      page += 1
    }

    // Do not guess if two records would claim the same canonical URL.
    return matches.length === 1 && isCategoryVisible(matches[0]) ? matches[0] : null
  }

  const result = await payload.find({
    collection: 'categories',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    ...payloadLocaleOptions(locale),
  })
  const category = result.docs[0]
  return category && isCategoryVisible(category) ? category : null
}
