import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import { api } from '../services/api';

const AppContext = createContext(null);

const DEFAULT_POLICY = {
  policyId: 'POL-HALT-010',
  name: 'Scenario B — Price-Triggered Circuit Breaker (10% Drop)',
  naturalLanguageInput:
    'Suspend trading for five intervals when the stock price falls by 10% from its opening value, cancel outstanding orders, and reopen with a single-price call auction.',
  ruleType: 'price_triggered_halt',
  referencePrice: 'session_open',
  triggerThreshold: 0.1,
  herdingThreshold: 0.72,
  maxSingleModelShare: 1.0,
  haltDurationTicks: 5,
  cooldownTicks: 5,
  cancelOutstandingOrders: true,
  reopeningMethod: 'call_auction',
  humanApprovalRequired: true,
  approvedByHuman: true,
  compilationSource: 'preset'
};

const DEFAULT_MARKET_CONFIG = {
  initialPrice: 100,
  numTraders: 30,
  llmAgentCount: 5,
  durationTicks: 50,
  shockTick: 15,
  shockIntensity: 0.14,
  panicTraderRatio: 0.2,
  seed: 101,
  seedCount: 5,
  useLiveLlm: false,
  modelMixture: { MODEL_ALPHA: 1.0, MODEL_BETA: 0, MODEL_GAMMA: 0 }
};

export function AppProvider({ children }) {
  const [dashboard, setDashboard] = useState(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardError, setDashboardError] = useState(null);

  const [activePolicy, setActivePolicy] = useState(DEFAULT_POLICY);
  const [activeMarketConfig, setActiveMarketConfig] = useState(DEFAULT_MARKET_CONFIG);
  const [preferLiveAi, setPreferLiveAi] = useState(false);
  const [savedReplayMode, setSavedReplayMode] = useState(false);

  const [socketConnected, setSocketConnected] = useState(false);
  const [liveSimTicks, setLiveSimTicks] = useState([]);
  const [liveAutonomousSteps, setLiveAutonomousSteps] = useState([]);

  const [toast, setToast] = useState(null);
  const [runningGlobalDemo, setRunningGlobalDemo] = useState(false);

  // Guided 3-minute hackathon demo tour
  const [guidedDemoOpen, setGuidedDemoOpen] = useState(false);
  const [guidedStepIndex, setGuidedStepIndex] = useState(0);

  const notify = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4800);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshDashboard = useCallback(async () => {
    try {
      setDashboardError(null);
      const res = await api.getDashboard();
      setDashboard(res.data);
      if (res.data?.gateway?.configured && !res.data?.gateway?.demoModeActive) {
        setPreferLiveAi(true);
      }
      return res.data;
    } catch (err) {
      setDashboardError(err.message || 'Failed to load dashboard telemetry.');
      return null;
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  useEffect(() => {
    const socketUrl = (import.meta.env.VITE_SOCKET_URL || '/').trim();
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling']
    });

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on('simulation:started', () => {
      setLiveSimTicks([]);
    });

    socket.on('simulation:tick', (payload) => {
      if (payload?.tickPoint) {
        setLiveSimTicks((prev) => [...prev, payload.tickPoint]);
      }
    });

    socket.on('autonomous:step', (payload) => {
      if (payload?.step) {
        setLiveAutonomousSteps((prev) => [...prev, payload.step]);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const triggerGlobalDemoRun = useCallback(async () => {
    try {
      setRunningGlobalDemo(true);
      notify('Executing reproducible multi-scenario market engine & robustness audit...', 'info');
      const res = await api.runDemoExperiment();
      await refreshDashboard();
      notify(
        `Fresh engine suite completed (${res.data.experimentId}) — Verdict: ${res.data.verdict}`,
        'success'
      );
      return res.data;
    } catch (err) {
      notify(err.message || 'Demo run failed.', 'error');
      return null;
    } finally {
      setRunningGlobalDemo(false);
    }
  }, [notify, refreshDashboard]);

  const startGuidedDemo = useCallback(() => {
    setGuidedStepIndex(0);
    setGuidedDemoOpen(true);
  }, []);

  return (
    <AppContext.Provider
      value={{
        dashboard,
        loadingDashboard,
        dashboardError,
        refreshDashboard,
        activePolicy,
        setActivePolicy,
        activeMarketConfig,
        setActiveMarketConfig,
        preferLiveAi,
        setPreferLiveAi,
        savedReplayMode,
        setSavedReplayMode,
        socketConnected,
        liveSimTicks,
        setLiveSimTicks,
        liveAutonomousSteps,
        setLiveAutonomousSteps,
        toast,
        notify,
        runningGlobalDemo,
        triggerGlobalDemoRun,
        guidedDemoOpen,
        setGuidedDemoOpen,
        guidedStepIndex,
        setGuidedStepIndex,
        startGuidedDemo
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
