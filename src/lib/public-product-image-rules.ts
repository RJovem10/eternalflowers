const MEDIA_FILE_PREFIX = '/api/media/file/'
const MAX_ALLOW_BYTES = 450 * 1024 // Leave room under Google's 500 KiB robots.txt limit.

type ProductImageRefs = {
  isPublic?: boolean | null
  image?: unknown
  images?: unknown
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function exactMediaRule(raw: unknown, siteUrl: string): string | null {
  if (typeof raw !== 'string' || !raw) return null
  try {
    const site = new URL(siteUrl)
    const url = new URL(raw, site)
    if (url.origin !== site.origin || url.hash || !url.pathname.startsWith(MEDIA_FILE_PREFIX)) return null

    const filename = decodeURIComponent(url.pathname.slice(MEDIA_FILE_PREFIX.length))
    const path = url.pathname + url.search
    // Reject ambiguous filenames or robots metacharacters rather than broadening a rule.
    if (!filename || /[\\/\x00-\x1f\x7f*$]/.test(filename) || /[\s*$#]/.test(path)) return null
    return path + '$'
  } catch {
    return null
  }
}

/** Only media explicitly referenced by published products, never the entire media collection. */
export function publicProductImageRules(products: Iterable<ProductImageRefs>, siteUrl: string): string[] {
  const paths = new Set<string>()

  function addMedia(value: unknown) {
    const media = record(value)
    if (!media || typeof media.mimeType !== 'string' || !media.mimeType.startsWith('image/')) return
    const urls = [media.url]
    for (const size of Object.values(record(media.sizes) ?? {})) {
      urls.push(record(size)?.url)
    }
    for (const url of urls) {
      const rule = exactMediaRule(url, siteUrl)
      if (rule) paths.add(rule)
    }
  }

  for (const product of products) {
    if (product.isPublic !== true) continue
    addMedia(product.image)
    if (Array.isArray(product.images)) {
      for (const item of product.images) addMedia(record(item)?.image)
    }
  }

  // If the catalogue grows beyond Google's robots.txt limit, leave excess files blocked.
  let bytes = 0
  const allowed: string[] = []
  for (const path of [...paths].sort()) {
    const size = Buffer.byteLength('Allow: ' + path + '\n', 'utf8')
    if (bytes + size > MAX_ALLOW_BYTES) break
    allowed.push(path)
    bytes += size
  }
  return allowed
}
