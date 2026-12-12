import React, { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileCode2,
  LineChart,
  Eye,
  Sliders,
  Fingerprint,
  Scale,
  Bot,
  FileCheck2,
  Cpu,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Compass,
  Database,
  Radio,
  Home,
  Archive,
  Menu,
  X
} from 'lucide-react';
import { PrismLogo } from '../components/PrismLogo';
import { GuidedDemoBar } from '../components/GuidedDemoBar';
import { useApp } from '../context/AppContext';

const NAV_SECTIONS = [
  {
    heading: 'Sandbox Core',
    items: [
      { to: '/dashboard', label: 'Overview Dashboard', icon: LayoutDashboard },
      { to: '/policy-lab', label: 'Policy Lab', icon: FileCode2 },
      { to: '/simulator', label: 'Market Simulator', icon: LineChart }
    ]
  },
  {
    heading: 'AI Behaviour & Herding',
    items: [
      { to: '/observatory', label: 'AI Agent Observatory', icon: Eye },
      { to: '/monoculture', label: 'Monoculture Lab', icon: Sliders },
      { to: '/fingerprinting', label: 'Model Fingerprinting', icon: Fingerprint }
    ]
  },
  {
    heading: 'Verdict & Governance',
    items: [
      { to: '/verdict-audit', label: 'Verdict Audit', icon: Scale },
      { to: '/autonomous', label: 'Autonomous Agent', icon: Bot },
      { to: '/reports', label: 'Robustness Cards', icon: FileCheck2 },
      { to: '/truefoundry', label: 'TrueFoundry Monitor', icon: Cpu }
    ]
  }
];

export function WorkspaceLayout({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const {
    dashboard,
    socketConnected,
    preferLiveAi,
    setPreferLiveAi,
    savedReplayMode,
    setSavedReplayMode,
    notify,
    runningGlobalDemo,
    triggerGlobalDemoRun,
    startGuidedDemo,
    toast
  } = useApp();
  const navigate = useNavigate();

  const gatewayConfigured = dashboard?.gateway?.configured;
  const dbMode = dashboard?.database?.mode;

  const handleLaunchGuided = () => {
    startGuidedDemo();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#080F1E] text-[#F1F5F9] flex">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/60 z-30 md:hidden"
        />
      )}

      {/* Collapsible Enterprise Sidebar (Responsive Drawer on Mobile, Docked Rail on Desktop) */}
      <aside
        className={`${
          mobileMenuOpen ? 'fixed inset-y-0 left-0 flex w-64 z-40' : 'hidden md:flex'
        } ${
          collapsed ? 'md:w-[72px]' : 'md:w-64'
        } shrink-0 bg-[#101B2D] border-r border-[#223654] flex-col justify-between transition-all duration-200 z-20`}
      >
        <div>
          <div className="h-16 px-4 flex items-center justify-between border-b border-[#223654]">
            <Link to="/" className="focus:outline-none">
              <PrismLogo size={32} collapsed={collapsed} />
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#142238] transition-colors"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close mobile drawer"
              className="md:hidden p-1.5 rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#142238] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-5 overflow-y-auto max-h-[calc(100vh-130px)]">
            {NAV_SECTIONS.map((sec) => (
              <div key={sec.heading}>
                {!collapsed && (
                  <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]/80">
                    {sec.heading}
                  </div>
                )}
                <div className="space-y-1">
                  {sec.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/30'
                              : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#142238] border border-transparent'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="p-3 border-t border-[#223654]">
          <Link
            to="/"
            title="Return to Landing Page"
            className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#142238] transition-colors"
          >
            <Home className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Landing Page</span>}
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Status & Action Navbar */}
        <header className="h-16 bg-[#101B2D]/90 backdrop-blur border-b border-[#223654] px-4 md:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle mobile navigation"
              className="md:hidden p-1.5 rounded-lg bg-[#142238] border border-[#223654] text-[#F1F5F9]"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!gatewayConfigured) {
                  notify(
                    'TrueFoundry credentials are not configured in .env yet. Operating in transparent Local Demo Mode.',
                    'info'
                  );
                  return;
                }
                setPreferLiveAi((v) => !v);
              }}
              title="Toggle between Live TrueFoundry LLM inference and zero-cost Local Synthetic Substitute Mode"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                gatewayConfigured && preferLiveAi
                  ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
                  : 'bg-[#818CF8]/15 text-[#818CF8] border-[#818CF8]/35 hover:border-[#00D4AA]'
              }`}
            >
              <Cpu className="w-3 h-3" />
              {gatewayConfigured && preferLiveAi
                ? 'Live Agentic AI (TrueFoundry)'
                : 'Local Demo Mode (Synthetic Profiles)'}
            </button>

            <button
              type="button"
              onClick={() => setSavedReplayMode((r) => !r)}
              title="Toggle offline-safe Saved-Experiment Replay Mode for reliable stage demonstrations"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition-colors ${
                savedReplayMode
                  ? 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/50'
                  : 'bg-[#142238] text-[#94A3B8] border-[#223654] hover:border-[#818CF8]'
              }`}
            >
              <Archive className="w-3 h-3" />
              {savedReplayMode ? 'Saved Replay Mode: ON' : 'Saved Replay Mode'}
            </button>

            <span
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#142238] text-[#94A3B8] border border-[#223654]"
              title={dashboard?.database?.label || 'Storage Mode'}
            >
              <Database className="w-3 h-3 text-[#00D4AA]" />
              {dbMode === 'mongodb' ? 'MongoDB Connected' : 'Persistent Fallback Store (MongoDB Offline)'}
            </span>

            <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#142238] text-[#94A3B8] border border-[#223654]">
              <Radio
                className={`w-3 h-3 ${socketConnected ? 'text-[#22C55E]' : 'text-[#F59E0B]'}`}
              />
              {socketConnected ? 'Socket Live' : 'Polling'}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleLaunchGuided}
              className="px-3 py-1.5 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#818CF8] text-xs font-semibold text-[#F1F5F9] flex items-center gap-1.5 transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-[#818CF8]" />
              <span className="hidden sm:inline">Start Guided Demo</span>
            </button>

            <button
              type="button"
              disabled={runningGlobalDemo}
              onClick={triggerGlobalDemoRun}
              className="px-3.5 py-1.5 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-semibold text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{runningGlobalDemo ? 'Running Engine...' : 'Run Demo Experiment'}</span>
            </button>
          </div>
        </header>

        <GuidedDemoBar />

        {savedReplayMode && (
          <div className="bg-[#F59E0B]/10 border-b border-[#F59E0B]/35 px-4 md:px-6 py-2 text-xs text-[#F1F5F9] flex items-center justify-between gap-3">
            <span>
              <strong className="text-[#F59E0B] font-mono">SAVED-EXPERIMENT REPLAY MODE ACTIVE:</strong>{' '}
              Displaying persisted, genuinely executed historical &amp; saved runs from local/MongoDB storage—ideal when internet or live gateway connectivity is unavailable.
            </span>
            <button
              type="button"
              onClick={() => setSavedReplayMode(false)}
              className="text-[11px] font-mono text-[#00D4AA] hover:underline shrink-0"
            >
              Switch to Interactive Execution &rarr;
            </button>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl bg-[#101B2D] border border-[#00D4AA]/50 shadow-2xl text-xs text-[#F1F5F9] flex items-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                toast.type === 'error'
                  ? 'bg-[#EF4444]'
                  : toast.type === 'success'
                    ? 'bg-[#22C55E]'
                    : 'bg-[#00D4AA]'
              }`}
            />
            <span>{toast.message}</span>
          </div>
        )}

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto space-y-6">
          {children}
        </main>

        {/* Research Sandbox Disclaimer Footer */}
        <footer className="px-6 py-3 border-t border-[#223654] bg-[#080F1E] text-[11px] text-[#94A3B8] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            PolicyPrism Research Sandbox &bull; Controlled synthetic single-stock market using virtual ₹ capital. Does not predict live financial markets.
          </span>
          <span className="font-mono">Team AURA &bull; Code Relay 5.0 (IIT Bhubaneswar)</span>
        </footer>
      </div>
    </div>
  );
}
