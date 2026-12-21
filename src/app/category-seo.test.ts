import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'
import { canonicalCategorySlug, categoryPath } from '@/lib/category-paths'
import { resolvePublicCategory } from '@/lib/resolve-public-category'
import CategoryPage, { generateMetadata } from './(frontend)/[locale]/category/[slug]/page'
import sitemap from './sitemap'
import type { Payload } from 'payload'
import type { Locale } from '@/i18n/dictionaries'

const { find, count, findByID } = vi.hoisted(() => ({ find: vi.fn(), count: vi.fn(), findByID: vi.fn() }))
vi.mock('payload', () => ({ getPayload: async () => ({ find, count, findByID }) }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NOT_FOUND') },
  permanentRedirect: (path: string) => { throw new Error('REDIRECT:' + path) },
}))

const LOCALES: Locale[] = ['pt', 'en', 'es', 'it', 'de']
const rings = { id: 7, slug: 'anéis'.normalize('NFD'), name: 'Anéis', isActive: true }
const inactive = { id: 8, slug: 'inativa', name: 'Inativa', isActive: false }
const flower = { id: 92, namePt: 'Anel', price: 20, isPublic: true }
const fakePayload = { find, count, findByID } as unknown as Payload

describe('Rings category SEO and legacy aliases', () => {
  beforeEach(() => {
    find.mockReset()
    count.mockReset()
    findByID.mockReset()
    findByID.mockResolvedValue(rings)
    find.mockImplementation(async ({ collection, where }) => {
      if (collection === 'categories') return { docs: where?.slug?.equals === 'inativa' ? [inactive] : [rings, inactive], hasNextPage: false }
      if (collection === 'flowers') return { docs: [flower], hasNextPage: false }
      return { docs: [], hasNextPage: false }
    })
    count.mockResolvedValue({ totalDocs: 1 })
  })

  it('recognises composed, decomposed and encoded legacy slugs while preserving other category names', () => {
    for (const slug of ['anéis', 'aneis', 'ane\u0301is', 'an%C3%A9is', 'an%25C3%25A9is']) {
      expect(canonicalCategorySlug(slug)).toBe('aneis')
      expect(categoryPath('pt', slug)).toBe('/pt/category/aneis')
    }
    expect(categoryPath('pt', 'colares')).toBe('/pt/category/colares')
    expect(categoryPath('pt', 'agulhas de cabelo')).toBe('/pt/category/agulhas%20de%20cabelo')
  })

  it.each(LOCALES)('returns permanent redirects to the canonical URL for %s', (locale) => {
    const response = middleware(new NextRequest(`https://eternalflowers.pt/${locale}/category/an%C3%A9is`))
    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe(`https://eternalflowers.pt/${locale}/category/aneis`)
    const canonical = middleware(new NextRequest(`https://eternalflowers.pt/${locale}/category/aneis`))
    expect(canonical.headers.get('location')).toBeNull()
  })

  it.each(LOCALES)('resolves the public CMS record for %s and queries its product by ID', async (locale) => {
    const result = await CategoryPage({ params: Promise.resolve({ locale, slug: 'aneis' }) })
    expect(result).toBeTruthy()
    expect(find).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'flowers', where: { category: { equals: 7 }, isPublic: { equals: true } }
    }))
    const metadata = await generateMetadata({ params: Promise.resolve({ locale, slug: 'aneis' }) })
    expect(metadata.alternates?.canonical).toBe(`https://eternalflowers.pt/${locale}/category/aneis`)
    for (const l of LOCALES) expect(metadata.alternates?.languages?.[l]).toBe(`https://eternalflowers.pt/${l}/category/aneis`)
  })

  it('rejects inactive categories and ambiguous ring aliases without guessing', async () => {
    expect(await resolvePublicCategory(fakePayload, 'pt', 'inativa')).toBeNull()
    find.mockResolvedValue({ docs: [{...rings, isActive: false}], hasNextPage: false })
    expect(await resolvePublicCategory(fakePayload, 'pt', 'aneis')).toBeNull()
    find.mockResolvedValue({ docs: [rings, {...rings, id: 9, slug: 'aneis'}], hasNextPage: false })
    expect(await resolvePublicCategory(fakePayload, 'pt', 'aneis')).toBeNull()
  })

  it('includes only the canonical Rings URLs and excludes the inactive category in sitemap', async () => {
    const entries = await sitemap()
    const categories = entries.filter((entry) => entry.url.includes('/category/')).map((entry) => entry.url)
    expect(categories).toEqual(LOCALES.map((locale) => `https://eternalflowers.pt/${locale}/category/aneis`))
  })
})
