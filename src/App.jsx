import { useState, useEffect, useLayoutEffect, Suspense } from 'react'
import { Routes, Route, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ThemeProvider } from './contexts/ThemeContext'
import { I18nProvider, useI18n } from './contexts/I18nContext'
import { BookmarkProvider } from './contexts/BookmarkContext'
import { ComparisonProvider } from './contexts/ComparisonContext'
import { SearchProvider } from './contexts/SearchContext'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import Footer from './components/Footer'
import OnboardingModal from './components/OnboardingModal'
import RouteAnnouncer from './components/RouteAnnouncer'
import ConsentBanner from './components/ConsentBanner'
import ErrorBoundary from './components/ErrorBoundary'
import BrandLoader from './components/BrandLoader'
import { stripLangPrefix, langPrefix } from './lib/canonical'
import { lazyPage } from './lib/lazyPage'
import { getOnboardingRole } from './lib/onboarding'
import { useLiteMode } from './hooks/useLiteMode'

const Home = lazyPage(() => import('./pages/Home'))
const About = lazyPage(() => import('./pages/About'))
const Contact = lazyPage(() => import('./pages/Contact'))
const FAQ = lazyPage(() => import('./pages/FAQ'))
const Privacy = lazyPage(() => import('./pages/Privacy'))
const Terms = lazyPage(() => import('./pages/Terms'))
const Partnerships = lazyPage(() => import('./pages/Partnerships'))
const Sitemap = lazyPage(() => import('./pages/Sitemap'))
const NotFound = lazyPage(() => import('./pages/NotFound'))
const PartnershipDeck = lazyPage(() => import('./pages/PartnershipDeck'))
const Bookmarks = lazyPage(() => import('./pages/Bookmarks'))
const Compare = lazyPage(() => import('./pages/Compare'))
const LearningPaths = lazyPage(() => import('./pages/LearningPaths'))
const LearningPathDetail = lazyPage(() => import('./pages/LearningPathDetail'))
const OfficialPartners = lazyPage(() => import('./pages/OfficialPartners'))
const ToolDetail = lazyPage(() => import('./pages/ToolDetail'))
const Glossary = lazyPage(() => import('./pages/Glossary'))
const Guide = lazyPage(() => import('./pages/Guide'))
const Educators = lazyPage(() => import('./pages/Educators'))
const Students = lazyPage(() => import('./pages/Students'))
const Progress = lazyPage(() => import('./pages/Progress'))

const SUSPENSE_FALLBACK = (
  <main className="site-main" id="main-content">
    <BrandLoader variant="block" />
  </main>
)

const EMPTY_DATA = { categories: [], tools: [], stats: {} }

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    // Don't scroll on home route — category hash navigation handles that separately
    if (stripLangPrefix(pathname) !== '/') {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [pathname])
  return null
}

function AppContent() {
  const [toolsData, setToolsData] = useState(EMPTY_DATA)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  // The visitor's choice to close the docked menu on wide screens (>=1280px). It
  // lasts as they move between pages. Narrower screens use the drawer (navOpen)
  // instead, so this value does nothing there.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [swUpdateReady, setSwUpdateReady] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { lang, t } = useI18n()
  const { liteMode } = useLiteMode()

  // Normalize pathname so route checks ignore the optional /<lang> prefix
  // (e.g. /tl, /ilo, /bis, /en). Without this, the home page under a language
  // prefix is treated as a non-home static page and gets the global sidebar
  // overlaid on top of Home.jsx's own filter sidebar.
  const normalizedPath = stripLangPrefix(location.pathname)

  // Show onboarding on first visit to /learning-paths if role not set
  useEffect(() => {
    if (normalizedPath === '/learning-paths') {
      if (!getOnboardingRole()) setShowOnboarding(true)
    }
  }, [normalizedPath])

  useEffect(() => {
    let retries = 0
    const MAX_RETRIES = 3

    async function loadTools() {
      try {
        const r = await fetch('/assets/data/tools.json')

        // Retry on server errors; treat 404 as permanent failure
        if (!r.ok) {
          if (r.status === 404) throw new Error('tools.json not found')
          throw new Error(`HTTP ${r.status}`)
        }

        const data = await r.json()
        setToolsData(data)
        setFetchError(false)
        setLoading(false)
      } catch (err) {
        if (retries < MAX_RETRIES) {
          retries++
          setTimeout(loadTools, 1000 * retries)
          return
        }

        // Final fallback: try the service worker cache before showing error UI
        try {
          const cached = await caches.match('/assets/data/tools.json')
          if (cached) {
            const data = await cached.json()
            setToolsData(data)
            setFetchError(false)
            setLoading(false)
            return
          }
        } catch {
          // Cache also unavailable — fall through to error state
        }

        console.error('[App] Failed to load tools.json after retries:', err.message)
        setFetchError(true)
        setLoading(false)
      }
    }

    loadTools()
  }, [])

  // Close the mobile drawer on route change. Clear both the state and the body
  // class: quick-action links (Bookmarks/Compare/…) navigate without going
  // through closeNav, so without this the nav-open class could linger and leave
  // the drawer stuck open after a selection.
  useEffect(() => {
    setNavOpen(false)
    document.body.classList.remove('nav-open')
  }, [location.pathname])

  // Lite mode: a low-data / low-end-device experience. The body class lets CSS
  // drop the featured carousel, decorative backgrounds, blur and large motion.
  useEffect(() => {
    document.body.classList.toggle('data-lite', liteMode)
    return () => document.body.classList.remove('data-lite')
  }, [liteMode])

  // Listen for SW update-ready event (genuine update, not first install)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const handleUpdateReady = () => setSwUpdateReady(true)
    window.addEventListener('sw-update-ready', handleUpdateReady)
    return () => window.removeEventListener('sw-update-ready', handleUpdateReady)
  }, [])

  // Viewport height fix for mobile browsers
  useEffect(() => {
    const setVh = () => document.documentElement.style.setProperty('--vh', `${window.innerHeight * 0.01}px`)
    const onOrientation = () => setTimeout(setVh, 100)
    setVh()
    window.addEventListener('resize', setVh)
    window.addEventListener('orientationchange', onOrientation)
    return () => {
      window.removeEventListener('resize', setVh)
      window.removeEventListener('orientationchange', onOrientation)
    }
  }, [])

  const isHome = normalizedPath === '/'
  const isDeck = normalizedPath === '/partnership-deck'

  // Every page except home (which has its own filter sidebar) and the deck shows
  // the category menu. It never covers the page: from 1280px it is docked and the
  // page moves over to make room (body.sidebar-docked), below that it is a drawer
  // behind the header's menu button. The rules are in layout.css.
  const hasDockedMenu = !isHome && !isDeck

  // useLayoutEffect (not useEffect) so the class lands BEFORE the first paint —
  // otherwise the page paints at full width for one frame and then slides over.
  useLayoutEffect(() => {
    document.body.classList.toggle('sidebar-docked', hasDockedMenu && !sidebarCollapsed)
    return () => document.body.classList.remove('sidebar-docked')
  }, [sidebarCollapsed, hasDockedMenu])

  // Apply static-page class to body for non-home routes.
  // Also pre-paint: body.static-page zeroes .site-main's sidebar margin, so a
  // post-paint toggle would shift content 280px -> 0 on the first frame.
  useLayoutEffect(() => {
    if (isHome) {
      document.body.classList.remove('static-page')
    } else {
      document.body.classList.add('static-page')
    }
    return () => document.body.classList.remove('static-page')
  }, [isHome])

  // Escape closes the open drawer and hands focus back to the button that opened
  // it. The docked menu ignores Escape: closing it moves the page, which nobody
  // expects while dismissing something else.
  useEffect(() => {
    if (!navOpen) return
    const handleKey = (e) => {
      if (e.key !== 'Escape') return
      setNavOpen(false)
      document.body.classList.remove('nav-open')
      document.querySelector('.menu-toggle')?.focus()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [navOpen])

  function toggleNav() {
    setNavOpen(o => {
      const next = !o
      document.body.classList.toggle('nav-open', next)
      return next
    })
  }

  function closeNav() {
    setNavOpen(false)
    document.body.classList.remove('nav-open')
  }

  function openNav() {
    setNavOpen(true)
    document.body.classList.add('nav-open')
  }

  return (
    <div className="app">
      <ScrollToTop />
      <RouteAnnouncer />
      <a href="#main-content" className="skip-link">{t('accessibility.skipToContent', 'Skip to main content')}</a>

      {/* Everything docked to the bottom of the screen goes in this one stack, so
          the notices sit above each other instead of on top of each other. */}
      <div className="bottom-notices">
        {/* PWA update notification */}
        {swUpdateReady && (
          <div className="update-notice" role="alert" aria-live="polite">
            <span>{t('pwa.updateAvailable', 'A new version is available.')}</span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                if (window.__swWaiting) {
                  window.__swWaiting.postMessage({ type: 'SKIP_WAITING' })
                }
                window.location.reload()
              }}
            >
              {t('pwa.update', 'Update')}
            </button>
          </div>
        )}
        <ConsentBanner />
      </div>

      {!isDeck && <Header onMenuToggle={toggleNav} navOpen={navOpen} />}

      {/* Global sidebar + overlay — visible on all pages on mobile */}
      {!isDeck && (
        <>
          {navOpen && <div className="nav-overlay" id="nav-overlay" onClick={closeNav} />}
          {!isHome && (
            <>
              <Sidebar
                categories={toolsData.categories}
                tools={toolsData.tools}
                category="all"
                query=""
                onQueryChange={() => {}}
                onCategoryChange={(cat) => { const base = langPrefix(lang); navigate(cat === 'all' ? `${base}/` : `${base}/#${cat}`); closeNav() }}
                platforms={[]}
                tags={[]}
                availablePlatforms={[]}
                availableTags={[]}
                onTogglePlatform={() => {}}
                onToggleTag={() => {}}
                onReset={() => {}}
                hasActiveFilters={false}
                filtering={false}
                collapsible={hasDockedMenu}
                collapsed={sidebarCollapsed}
                onToggleCollapse={() => setSidebarCollapsed(c => !c)}
              />
              {hasDockedMenu && sidebarCollapsed && (
                <button
                  type="button"
                  className="sidebar__reopen-tab"
                  aria-label={t('accessibility.expandSidebar', 'Expand sidebar')}
                  onClick={() => setSidebarCollapsed(false)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              )}
            </>
          )}
        </>
      )}
      {loading ? (
        <main className="site-main" id="main-content">
          <BrandLoader variant="block" />
        </main>
      ) : fetchError ? (
        <main className="site-main" id="main-content" role="alert">
          <div className="container" style={{ padding: '4rem 0', textAlign: 'center' }}>
            <h1 style={{ marginBottom: '1rem' }}>{t('common.loadError', 'Unable to load this page')}</h1>
            <p style={{ marginBottom: '1.5rem', color: 'var(--text-secondary)' }}>
              {t('common.loadErrorHint', 'Check your connection and try again.')}
            </p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => window.location.reload()}
            >
              {t('errors.tryAgain', 'Try Again')}
            </button>
          </div>
        </main>
      ) : (
        <ErrorBoundary>
          <Suspense fallback={SUSPENSE_FALLBACK}>
            <Routes>
              {[''].concat(['/en', '/tl', '/ilo', '/bis']).map((prefix) => (
                <Route key={prefix || 'root'} path={prefix || '/'} element={<Outlet />}>
                  <Route index element={<Home toolsData={toolsData} onCloseNav={closeNav} onStartOnboarding={() => setShowOnboarding(true)} onOpenNav={openNav} />} />
                  <Route path="about" element={<About />} />
                  <Route path="contact" element={<Contact />} />
                  <Route path="faq" element={<FAQ />} />
                  <Route path="privacy" element={<Privacy />} />
                  <Route path="terms" element={<Terms />} />
                  <Route path="partnerships" element={<Partnerships />} />
                  <Route path="partnership-deck" element={<PartnershipDeck />} />
                  <Route path="sitemap" element={<Sitemap />} />
                  <Route path="bookmarks" element={<Bookmarks toolsData={toolsData} />} />
                  <Route path="compare" element={<Compare toolsData={toolsData} />} />
                  <Route path="learning-paths" element={<LearningPaths />} />
                  <Route path="learning-paths/:toolkitId" element={<LearningPathDetail toolsData={toolsData} />} />
                  <Route path="tools/:toolId" element={<ToolDetail toolsData={toolsData} hasToolsData={toolsData.tools.length > 0} />} />
                  <Route path="glossary" element={<Glossary />} />
                  <Route path="guide" element={<Guide />} />
                  <Route path="educators" element={<Educators toolsData={toolsData} />} />
                  <Route path="students" element={<Students toolsData={toolsData} />} />
                  <Route path="progress" element={<Progress toolsData={toolsData} />} />
                  <Route path="official-partners" element={<OfficialPartners />} />
                </Route>
              ))}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      )}
      {!isDeck && <Footer isStatic={!isHome} />}
      {showOnboarding && (
        <OnboardingModal onClose={() => setShowOnboarding(false)} />
      )}
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <BookmarkProvider>
          <ComparisonProvider>
            <SearchProvider>
              <AppContent />
            </SearchProvider>
          </ComparisonProvider>
        </BookmarkProvider>
      </I18nProvider>
    </ThemeProvider>
  )
}
