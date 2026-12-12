import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { WorkspaceLayout } from './layouts/WorkspaceLayout';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { PolicyLabPage } from './pages/PolicyLabPage';
import { MarketSimulatorPage } from './pages/MarketSimulatorPage';
import { AgentObservatoryPage } from './pages/AgentObservatoryPage';
import { MonocultureLabPage } from './pages/MonocultureLabPage';
import { FingerprintingPage } from './pages/FingerprintingPage';
import { VerdictAuditPage } from './pages/VerdictAuditPage';
import { AutonomousAgentPage } from './pages/AutonomousAgentPage';
import { RobustnessReportsPage } from './pages/RobustnessReportsPage';
import { TrueFoundryMonitorPage } from './pages/TrueFoundryMonitorPage';

function WrappedPage({ children }) {
  return <WorkspaceLayout>{children}</WorkspaceLayout>;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/dashboard"
            element={
              <WrappedPage>
                <DashboardPage />
              </WrappedPage>
            }
          />
          <Route
            path="/policy-lab"
            element={
              <WrappedPage>
                <PolicyLabPage />
              </WrappedPage>
            }
          />
          <Route
            path="/simulator"
            element={
              <WrappedPage>
                <MarketSimulatorPage />
              </WrappedPage>
            }
          />
          <Route
            path="/observatory"
            element={
              <WrappedPage>
                <AgentObservatoryPage />
              </WrappedPage>
            }
          />
          <Route
            path="/monoculture"
            element={
              <WrappedPage>
                <MonocultureLabPage />
              </WrappedPage>
            }
          />
          <Route
            path="/fingerprinting"
            element={
              <WrappedPage>
                <FingerprintingPage />
              </WrappedPage>
            }
          />
          <Route
            path="/verdict-audit"
            element={
              <WrappedPage>
                <VerdictAuditPage />
              </WrappedPage>
            }
          />
          <Route
            path="/autonomous"
            element={
              <WrappedPage>
                <AutonomousAgentPage />
              </WrappedPage>
            }
          />
          <Route
            path="/reports"
            element={
              <WrappedPage>
                <RobustnessReportsPage />
              </WrappedPage>
            }
          />
          <Route
            path="/truefoundry"
            element={
              <WrappedPage>
                <TrueFoundryMonitorPage />
              </WrappedPage>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
