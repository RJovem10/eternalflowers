import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import robots from './robots'

const { find } = vi.hoisted(() => ({ find: vi.fn() }))
vi.mock('@/payload', () => ({ getPayloadClient: async () => ({ find }) }))

describe('robots.txt public product images', () => {
  beforeEach(() => {
    find.mockReset()
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://eternalflowers.pt')
  })

  afterEach(() => vi.unstubAllEnvs())

  it('allows exact public product image and size URLs across all pages, never the whole endpoint', async () => {
    find.mockResolvedValueOnce({
      docs: [
        { isPublic: true, image: { mimeType: 'image/jpeg', url: '/api/media/file/public.jpg', sizes: { card: { url: '/api/media/file/public-600.jpg' } } }, images: [{ image: { mimeType: 'image/jpeg', url: '/api/media/file/gallery.jpg' } }] },
        { isPublic: false, image: { mimeType: 'image/jpeg', url: '/api/media/file/private.jpg' } },
      ],
      hasNextPage: true,
    }).mockResolvedValueOnce({
      docs: [{ isPublic: true, image: { mimeType: 'image/jpeg', url: 'https://eternalflowers.pt/api/media/file/next.jpg' } }],
      hasNextPage: false,
    })
    const result = await robots()
    expect(result.rules).toEqual([{
      userAgent: '*',
      allow: ['/', '/api/media/file/gallery.jpg$', '/api/media/file/next.jpg$', '/api/media/file/public-600.jpg$', '/api/media/file/public.jpg$'],
      disallow: ['/admin', '/api'],
    }])
    expect(result.sitemap).toBe('https://eternalflowers.pt/sitemap.xml')
    expect(find).toHaveBeenCalledTimes(2)
    expect(find).toHaveBeenNthCalledWith(1, expect.objectContaining({ collection: 'flowers', where: { isPublic: { equals: true } }, page: 1, depth: 1 }))
    expect(find).toHaveBeenNthCalledWith(2, expect.objectContaining({ page: 2 }))
  })

  it('rejects unsafe rules, other domains and unresolved relationships', async () => {
    find.mockResolvedValue({
      docs: [{
        isPublic: true,
        image: { mimeType: 'image/jpeg', url: '/api/media/file/*' },
        images: [
          { image: 123 },
          { image: { mimeType: 'application/pdf', url: '/api/media/file/not-an-image.pdf' } },
          { image: { mimeType: 'image/jpeg', url: 'https://other.example/api/media/file/external.jpg' } },
          { image: { mimeType: 'image/jpeg', url: '/api/media/file/other%2Fprivate.jpg' } },
          { image: { mimeType: 'image/jpeg', url: '/api/checkout' } },
        ],
      }, { image: { mimeType: 'image/jpeg', url: '/api/media/file/no-public-status.jpg' } }],
      hasNextPage: false,
    })
    expect((await robots()).rules).toEqual([{ userAgent: '*', allow: ['/'], disallow: ['/admin', '/api'] }])
  })

  it('fails closed if a CMS query fails, even after a successful page', async () => {
    find.mockResolvedValueOnce({ docs: [{ isPublic: true, image: { mimeType: 'image/jpeg', url: '/api/media/file/public.jpg' } }], hasNextPage: true })
      .mockRejectedValueOnce(new Error('CMS unavailable'))
    expect((await robots()).rules).toEqual([{ userAgent: '*', allow: ['/'], disallow: ['/admin', '/api'] }])
  })
})
