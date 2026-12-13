import { lazy } from 'react'

// Share a single lazy component between the global section and its patient tab.
export const PatientImport = lazy(() => import('./Transfer').then((m) => ({ default: m.PatientImport })))
export const FamilyShare = lazy(() => import('./Families').then((m) => ({ default: m.FamilyShare })))
export const PracticeMap = lazy(() => import('./PracticeMap'))
export const ColourDesk = lazy(() => import('./ColourDesk'))
export const VisitPalette = lazy(() => import('./ColourDesk').then((m) => ({ default: m.VisitPalette })))
export const Departures = lazy(() => import('./Departures'))
export const VisitCards = lazy(() => import('./VisitCards').then((m) => ({ default: m.VisitCards })))
export const Availability = lazy(() => import('./Availability'))
export const Passages = lazy(() => import('./Passages'))
export const Reminders = lazy(() => import('./Reminders'))
export const Briefing = lazy(() => import('./Briefing').then((m) => ({ default: m.Briefing })))
export const Liaison = lazy(() => import('./Liaison').then((m) => ({ default: m.Liaison })))
export const Letters = lazy(() => import('./Letters').then((m) => ({ default: m.Letters })))
export const Directory = lazy(() => import('./Directory').then((m) => ({ default: m.Directory })))
export const OnlineBookings = lazy(() =>
  import('./OnlineBookings').then((m) => ({ default: m.OnlineBookings })),
)
export const Families = lazy(() => import('./Families').then((m) => ({ default: m.Families })))
export const Insights = lazy(() => import('./Insights').then((m) => ({ default: m.Insights })))
export const Lab = lazy(() => import('./Lab').then((m) => ({ default: m.Lab })))
export const Stock = lazy(() => import('./Inventory').then((m) => ({ default: m.Stock })))
export const CoveragePanel = lazy(() => import('./Coverage').then((m) => ({ default: m.CoveragePanel })))
export const Finance = lazy(() => import('./Finance').then((m) => ({ default: m.Finance })))
export const Patients = lazy(() => import('./Patients').then((m) => ({ default: m.Patients })))
export const PatientPage = lazy(() => import('./PatientPage').then((m) => ({ default: m.PatientPage })))
export const Preferences = lazy(() => import('./Preferences').then((m) => ({ default: m.Preferences })))
export const Agenda = lazy(() => import('./Agenda').then((m) => ({ default: m.Agenda })))
export const WaitingRoom = lazy(() => import('./WaitingRoom').then((m) => ({ default: m.WaitingRoom })))
export const QuickFind = lazy(() => import('./QuickFind').then((m) => ({ default: m.QuickFind })))
export const Treatment = lazy(() => import('./Treatment').then((m) => ({ default: m.Treatment })))
export const PatientStockHistory = lazy(() =>
  import('./Inventory').then((m) => ({ default: m.PatientStockHistory })),
)
export const Files = lazy(() => import('./Files').then((m) => ({ default: m.Files })))
export const DentalChart = lazy(() => import('./DentalChart').then((m) => ({ default: m.DentalChart })))

export const Timeline = lazy(() => import('./Timeline'))
