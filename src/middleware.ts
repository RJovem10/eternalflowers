import { NextRequest, NextResponse } from 'next/server'
import { locales, defaultLocale } from '@/i18n/dictionaries'
import { canonicalCategorySlug, categoryPath } from '@/lib/category-paths'

function getLocaleFromCookie(req: NextRequest): string | undefined {
  const cookie = req.cookies.get('NEXT_LOCALE')?.value
  if (cookie && locales.includes(cookie as any)) return cookie
  return undefined
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Redirect legacy Rings URLs before rendering, ensuring an HTTP 308.
  const ringPath = pathname.match(/^\/(pt|en|es|it|de)\/category\/([^/]+)\/?$/)
  if (ringPath && ringPath[2] !== 'aneis' && canonicalCategorySlug(ringPath[2]) === 'aneis') {
    const url = req.nextUrl.clone()
    url.pathname = categoryPath(ringPath[1], ringPath[2])
    return NextResponse.redirect(url, 308)
  }

  // ── /return-policy → rewrite interno para /pt/return-policy ──
  // O browser continua a mostrar /return-policy.
  if (pathname === '/return-policy') {
    const url = req.nextUrl.clone()
    url.pathname = `/${defaultLocale}/return-policy`
    return NextResponse.rewrite(url)
  }

  // não tocar em /admin (Painel da Marina), assets, api, ficheiros estáticos,
  // ou rotas SEO de raiz (robots.txt, sitemap.xml)
  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/media') ||
    pathname.startsWith('/instagram') ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.match(/\.(jpg|jpeg|png|gif|svg|webp|ico|css|js|woff2?|ttf|eot|pdf)$/)
  ) {
    return NextResponse.next()
  }

  const hasLocale = locales.some((l) => pathname.startsWith(`/${l}`))
  if (hasLocale) return NextResponse.next()

  const cookieLocale = getLocaleFromCookie(req)
  const locale = cookieLocale || defaultLocale
  const url = req.nextUrl.clone()
  url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/((?!_next|api|admin|media|favicon\\.ico|robots\\.txt|sitemap\\.xml|.*\\.(?:jpg|jpeg|png|gif|svg|webp|ico|css|js|woff2?|ttf|eot|pdf)).*)'],
}