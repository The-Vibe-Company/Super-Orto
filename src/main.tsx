import { FailureBoundary } from './components/FailureBoundary'
import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/manrope'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './styles/base.css'
import { Landing } from './pages/Landing'
import { queries } from './lib/api'

const GalleryPage = lazy(() => import('./pages/GalleryPage'))
const ColourPage = lazy(() => import('./pages/ColourPage'))
const ConsultationDemo = lazy(() => import('./pages/ConsultationDemo'))
const Questionnaire = lazy(() => import('./pages/Questionnaire'))
const DisplayPage = lazy(() => import('./pages/DisplayPage'))
const BookingPage = lazy(() => import('./pages/BookingPage'))
const BookingStatus = lazy(() =>
  import('./pages/BookingPage').then((m) => ({ default: m.BookingStatus })),
)
const GuidePage = lazy(() => import('./pages/GuidePage'))
const ProjectionPage = lazy(() => import('./pages/ProjectionPage'))
const PavilionPage = lazy(() => import('./pages/PavilionPage'))
const MiniaturePage = lazy(() => import('./pages/MiniaturePage'))
const CardPage = lazy(() => import('./pages/CardPage'))
const FilmPage = lazy(() => import('./pages/FilmPage'))
const ImmersionPage = lazy(() => import('./pages/ImmersionPage'))
const DemoPage = lazy(() => import('./pages/DemoPage'))
const AuthPage = lazy(() => import('./pages/AuthPage'))
const FamilyPage = lazy(() => import('./pages/FamilyPage'))
const DuoPage = lazy(() => import('./pages/DuoPage'))
const InvitePage = lazy(() => import('./pages/InvitePage'))
const Practice = lazy(() => import('./app/Practice'))
const routes = {
  '/inscription': 'signup',
  '/connexion': 'login',
  '/mot-de-passe-oublie': 'forgot',
  '/reinitialisation': 'reset',
  '/verification': 'verified',
} as const

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <BrowserRouter>
        <FailureBoundary>
          <Suspense fallback={<div className="working">Chargement…</div>}>
            <Routes>
              <Route path="/" element={<Landing />} />
              {Object.entries(routes).map(([path, mode]) => (
                <Route key={path} path={path} element={<AuthPage key={mode} mode={mode} />} />
              ))}
              <Route path="/fonctionnalites/:slug?" element={<GuidePage />} />
              <Route path="/galerie" element={<GalleryPage />} />
              <Route path="/couleurs" element={<ColourPage />} />
              <Route path="/cabinet-3d" element={<PavilionPage />} />
              <Route path="/miniature" element={<MiniaturePage />} />
              <Route path="/carte" element={<CardPage />} />
              <Route path="/presentation" element={<ProjectionPage />} />
              <Route path="/film" element={<FilmPage key="film" />} />
              <Route path="/bande-annonce" element={<FilmPage key="bande-annonce" short />} />
              <Route path="/immersion" element={<ImmersionPage />} />
              <Route path="/demo" element={<DemoPage />} />
              <Route path="/consultation" element={<ConsultationDemo />} />
              <Route path="/rdv/:slug" element={<BookingPage />} />
              <Route path="/demande" element={<BookingStatus />} />
              <Route path="/questionnaire" element={<Questionnaire />} />
              <Route path="/salle" element={<DisplayPage />} />
              <Route path="/famille" element={<FamilyPage />} />
              <Route path="/en-famille" element={<DuoPage />} />
              <Route path="/invitation/:id" element={<InvitePage />} />
              <Route path="/app/*" element={<Practice />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </FailureBoundary>
      </BrowserRouter>
      <Toaster position="bottom-right" richColors closeButton />
    </QueryClientProvider>
  </StrictMode>,
)
