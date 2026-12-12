import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { CompostProvider, useCompost } from '@/contexts/CompostContext';
import { ToastContainer } from '@/components/Toast';
import { UpdatePrompt } from '@/components/UpdatePrompt';
import { PasswordGate } from '@/components/PasswordGate';
import { FarmTheme } from '@/components/FarmBanner';
import { LandingPage } from '@/pages/LandingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DailyEntryPage } from '@/pages/DailyEntryPage';
import { SystemDetailPage } from '@/pages/SystemDetailPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { BuildPage } from '@/pages/BuildPage';
import { ManagePage } from '@/pages/ManagePage';
import { BuildDetailPage } from '@/pages/BuildDetailPage';
import { BuildDatesPage } from '@/pages/BuildDatesPage';
import { AnalysePage } from '@/pages/AnalysePage';
import { CohortPage } from '@/pages/CohortPage';
import { TypeVsTypePage } from '@/pages/TypeVsTypePage';
import { SeasonalPage } from '@/pages/SeasonalPage';
import { TurningBetaPage } from '@/pages/TurningBetaPage';
import { SystemAnalysePage } from '@/pages/SystemAnalysePage';
import { ComparePage } from '@/pages/ComparePage';
import { TrialRunsPage } from '@/pages/TrialRunsPage';
import { TrialRunPage } from '@/pages/TrialRunPage';
import { TrialCountDayPage } from '@/pages/TrialCountDayPage';
import { TrialTreatmentPage } from '@/pages/TrialTreatmentPage';
import { SandboxHomePage } from '@/pages/SandboxHomePage';
import { SandboxProvider } from '@/contexts/SandboxProvider';
import { PublicViewPage } from '@/pages/PublicViewPage';
import { SampleEntryPage } from '@/pages/SampleEntryPage';
import { ImpactReportPage } from '@/pages/ImpactReportPage';
import { NetworkImpactPage } from '@/pages/NetworkImpactPage';
import { ImpactEmbedPage } from '@/pages/ImpactEmbedPage';
import { PrintReportPage } from '@/pages/PrintReportPage';
import { FeedbackPage } from '@/pages/FeedbackPage';

function AppRoutes() {
  const { toasts, dismissToast } = useCompost();

  return (
    <>
      <Routes>
        {/* Public read-only routes — no password needed */}
        <Route path="/view" element={<PublicViewPage />} />
        <Route path="/view/:systemId" element={<SystemAnalysePage />} />
        <Route path="/view/compare" element={<ComparePage />} />
        {/* Public event / tour feedback form — see src/utils/feedbackEvents.ts */}
        <Route path="/feedback" element={<FeedbackPage />} />
        <Route path="/feedback/:eventId" element={<FeedbackPage />} />

        {/* Protected routes — password required */}
        <Route path="/*" element={
          <PasswordGate>
            <FarmTheme />
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/entry/:systemId" element={<DailyEntryPage />} />
              <Route path="/sample/:systemId" element={<SampleEntryPage />} />
              <Route path="/system/:systemId" element={<SystemDetailPage />} />
              <Route path="/history" element={<HistoryPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/build" element={<BuildPage />} />
              <Route path="/manage" element={<ManagePage />} />
              {/* Literal route must come before the :systemId param route */}
              <Route path="/manage/build-dates" element={<BuildDatesPage />} />
              <Route path="/manage/:systemId" element={<BuildDetailPage />} />
              <Route path="/analyse" element={<AnalysePage />} />
              <Route path="/analyse/cohort" element={<CohortPage />} />
              <Route path="/analyse/vs" element={<TypeVsTypePage />} />
              <Route path="/analyse/seasonal" element={<SeasonalPage />} />
              <Route path="/analyse/turning-beta" element={<TurningBetaPage />} />
              <Route path="/analyse/:systemId" element={<SystemAnalysePage />} />
              <Route path="/analyse/:systemId/print" element={<PrintReportPage />} />
              <Route path="/compare" element={<ComparePage />} />
              {/* Literal route must come before the :runId param route */}
              <Route path="/trials" element={<TrialRunsPage />} />
              <Route path="/trials/:runId" element={<TrialRunPage />} />
              <Route path="/trials/:runId/count" element={<TrialCountDayPage />} />
              <Route path="/trials/:runId/t/:key" element={<TrialTreatmentPage />} />
              {/* Practice space — the same trial pages, wrapped in a provider
                  that serves made-up data and swallows every write. */}
              <Route path="/sandbox" element={<SandboxProvider><Outlet /></SandboxProvider>}>
                <Route index element={<SandboxHomePage />} />
                <Route path="trials" element={<TrialRunsPage />} />
                <Route path="trials/:runId" element={<TrialRunPage />} />
                <Route path="trials/:runId/count" element={<TrialCountDayPage />} />
                <Route path="trials/:runId/t/:key" element={<TrialTreatmentPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </PasswordGate>
        } />
      </Routes>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <UpdatePrompt />
    </>
  );
}

// Public impact pages (/impact, /impact/embed, /impact/:code; the code in the URL is the access
// control for a business report). They need none of the app's state, so they skip CompostProvider: no
// IndexedDB, sync queue or sheet polling, which matters most for the embed inside other websites.
function PublicImpactApp() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/impact" element={<NetworkImpactPage />} />
        <Route path="/impact/embed" element={<ImpactEmbedPage />} />
        <Route path="/impact/:code" element={<ImpactReportPage />} />
      </Routes>
    </BrowserRouter>
  );
}

function App() {
  if (/^\/impact(\/|$)/.test(window.location.pathname)) return <PublicImpactApp />;
  return (
    <BrowserRouter>
      <CompostProvider>
        <AppRoutes />
      </CompostProvider>
    </BrowserRouter>
  );
}

export default App;
