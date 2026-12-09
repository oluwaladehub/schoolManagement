import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { SiteLayout } from '@/components/layout/SiteLayout'
import { Toaster } from 'sonner'

const HomePage = lazy(() => import('@/pages/HomePage'))
const AboutPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.AboutPage })))
const AcademicsPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.AcademicsPage })))
const AdmissionPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.AdmissionPage })))
const FeesPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.FeesPage })))
const CalendarPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.CalendarPage })))
const GalleryPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.GalleryPage })))
const MissionVisionPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.MissionVisionPage })))
const ContactPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.ContactPage })))
const NotFoundPage = lazy(() => import('@/pages/PublicPages').then((m) => ({ default: m.NotFoundPage })))

function App() {
  return (
    <SiteLayout>
      <Suspense
        fallback={
          <div className="page-loader" role="status" aria-label="Loading">
            <span className="loading-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        }
      >
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/academics" element={<AcademicsPage />} />
          <Route path="/admission" element={<AdmissionPage />} />
          <Route path="/admission/fees" element={<FeesPage />} />
          <Route path="/admission/calendar" element={<CalendarPage />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/mission-vision" element={<MissionVisionPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      <Toaster richColors position="top-right" />
    </SiteLayout>
  )
}

export default App
