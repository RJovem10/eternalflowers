/**
 * The Rings category has historically been stored as "anéis" in the CMS.
 * Keep the record (and all product relationships) intact, but publish a stable
 * ASCII URL. Recognise composed, decomposed and percent-encoded legacy slugs.
 */
export function canonicalCategorySlug(slug: string): string {
  let decoded = slug
  for (let i = 0; i < 2; i++) {
    try {
      const next = decodeURIComponent(decoded)
      if (next === decoded) break
      decoded = next
    } catch {
      break
    }
  }
  const normalized = decoded.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return normalized === 'aneis' ? 'aneis' : slug
}

export function categoryPath(locale: string, slug: string): string {
  return `/${locale}/category/${encodeURIComponent(canonicalCategorySlug(slug))}`
}

export function isCategoryVisible(category: { isActive?: boolean | null }): boolean {
  return category.isActive !== false
}
