import { Route, Routes } from 'react-router-dom';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { GeneratePage } from './pages/Generate';
import { HistoryPage } from './pages/History';
import { HomePage } from './pages/Home';
import { InspirationPage } from './pages/Inspiration';
import { NotFoundPage } from './pages/NotFound';
import { PricingPage } from './pages/Pricing';
import { SettingsPage } from './pages/Settings';

export default function App() {
  return (
    <>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="generate" element={<GeneratePage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="inspiration" element={<InspirationPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      <AuthModal />
      <ApiKeyModal />
    </>
  );
}
