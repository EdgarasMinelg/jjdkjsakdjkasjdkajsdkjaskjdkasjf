// src/App.tsx
import React, { useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './lib/auth/AuthContext';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

// Settings (shared)
import { AccountPage } from './pages/settings/AccountPage';

// Manager Dashboard (with its own nested <Routes>)
import { ManagerDashboard } from './pages/manager/ManagerDashboard';

// Operative Dashboard (with its own nested <Routes>)
import { OperativeDashboard } from './pages/operative/OperativeDashboard';

// Documents Pages (Public Access)
import { DocumentsHome } from './pages/documents/DocumentsHome';
import { CompanyPolicy } from './pages/documents/CompanyPolicy';
import { POProcesses } from './pages/documents/POProcesses';
import { Coshh } from './pages/documents/Coshh';
import { RiskAsMethodStat } from './pages/documents/RiskAsMethodStat';

// UI & Auth Helpers
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { SplashScreen } from './components/ui/SplashScreen';

// ——————————————————————————————————————————————————————————————————————
// Debug logger to trace routes & auth state in console
function DebugLogger() {
  const location = useLocation();
  const { user } = useAuth();
  console.log('📍 Current route:', location.pathname);
  console.log('👤 Authenticated user:', user?.id, 'role:', user?.user_metadata.role);
  return null;
}

// SmartRedirect: send logged‑in user to their appropriate dashboard
function SmartRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={user.user_metadata.role === 'manager' ? '/manager' : '/operative'}
      replace
    />
  );
}
// ——————————————————————————————————————————————————————————————————————

function MainApp() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DebugLogger />

        <Routes>
          {/* ───── Public / Auth ───── */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* ───── Documents Section (Public Access) ───── */}
          <Route path="/documents" element={<DocumentsHome />} />
          <Route path="/documents/company-policy" element={<CompanyPolicy />} />
          <Route path="/documents/po-processes" element={<POProcesses />} />
          <Route path="/documents/coshh" element={<Coshh />} />
          <Route path="/documents/risk-method-statements" element={<RiskAsMethodStat />} />

          {/* ───── Manager Section ───── */}
          <Route
            path="/manager/*"
            element={
              <ProtectedRoute role="manager">
                <ManagerDashboard />
              </ProtectedRoute>
            }
          />

          {/* ───── Operative Section ───── */}
          <Route
            path="/operative/*"
            element={
              <ProtectedRoute role="operative">
                <OperativeDashboard />
              </ProtectedRoute>
            }
          />

          {/* ───── Root & Fallback ───── */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<SmartRedirect />} />
        </Routes>

        <Toaster position="top-right" />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  return showSplash ? (
    <SplashScreen onComplete={() => setShowSplash(false)} />
  ) : (
    <MainApp />
  );
}