import React, { useState, useEffect, useMemo } from 'react';
import { Filter, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { SectionHeader, ErrorBanner } from '../components/SharedUI';

export function AgentObservatoryPage() {
  const [sim, setSim] = useState(null);
  const [eventBundle, setEventBundle] = useState({ events: [], decisions: [], trades: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [modelFilter, setModelFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [selectedTraderId, setSelectedTraderId] = useState(null);

  const loadObservatory = async () => {
    try {
      setError(null);
      setLoading(true);
      const simRes = await api.getSimulation('latest');
      setSim(simRes.data);
      const evRes = await api.getSimulationEvents(simRes.data.simulationId);
      setEventBundle(evRes.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadObservatory();
  }, []);

  const traders = sim?.traders || sim?.finalTraders || [];

  const availableModels = useMemo(() => {
    const set = new Set(['SCRIPTED']);
    traders.forEach((t) => {
      if (t.assignedModel) set.add(t.assignedModel);
    });
    return ['ALL', ...Array.from(set)];
  }, [traders]);

  const filteredTraders = useMemo(() => {
    return traders.filter((t) => {
      if (modelFilter === 'SCRIPTED' && t.assignedModel) return false;
      if (modelFilter !== 'ALL' && modelFilter !== 'SCRIPTED' && t.assignedModel !== modelFilter) {
        return false;
      }
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (actionFilter !== 'ALL' && t.latestAction !== actionFilter) return false;
      return true;
    });
  }, [traders, modelFilter, categoryFilter, actionFilter]);

  // Unified observable timeline combining observations/decisions, executed trades, rejections & regulatory events
  const unifiedTimeline = useMemo(() => {
    const items = [];
    for (const d of eventBundle.decisions || []) {
      if (selectedTraderId && d.traderId !== selectedTraderId) continue;
      const isRejected = String(d.executionOutcome || '').startsWith('rejected');
      items.push({
        id: d.decisionId,
        tick: d.tick,
        kind: isRejected ? 'REJECTED_ACTION' : 'AGENT_DECISION',
        actor: `${d.traderId} (${d.assignedModel || d.agentType})`,
        badge: d.action,
        summary: d.decisionSummary,
        trace: `Obs: ₹${d.observationSnapshot?.price ?? '-'} (Fund ₹${d.observationSnapshot?.fundamental ?? '-'}) | Qty: ${d.quantity} @ ₹${d.limitPrice} | Outcome: ${d.executionOutcome}`
      });
    }
    for (const tr of (eventBundle.trades || []).slice(-40)) {
      if (selectedTraderId && tr.buyerId !== selectedTraderId && tr.sellerId !== selectedTraderId) {
        continue;
      }
      items.push({
        id: tr.tradeId,
        tick: tr.tick,
        kind: 'EXECUTED_TRADE',
        actor: `${tr.buyerId} ⇄ ${tr.sellerId}`,
        badge: tr.mechanism === 'call_auction' ? 'AUCTION FILL' : 'BOOK FILL',
        summary: `Matched ${tr.quantity} shares at ₹${Number(tr.price).toFixed(2)}`,
        trace: `BuyOrder: ${tr.buyOrderId} | SellOrder: ${tr.sellOrderId}`
      });
    }
    for (const ev of eventBundle.events || []) {
      if (selectedTraderId && ev.details?.traderId && ev.details.traderId !== selectedTraderId) {
        continue;
      }
      if (
        ev.eventType === 'HALT_TRIGGERED' ||
        ev.eventType === 'CALL_AUCTION_REOPEN' ||
        ev.eventType === 'ORDERS_CANCELLED' ||
        ev.eventType === 'ECONOMIC_SHOCK'
      ) {
        items.push({
          id: ev.eventId,
          tick: ev.tick,
          kind: 'REGULATORY_EVENT',
          actor: 'MARKET_ENGINE',
          badge: ev.eventType,
          summary: ev.message,
          trace: JSON.stringify(ev.details || {})
        });
      }
    }
    return items.sort((a, b) => b.tick - a.tick).slice(0, 90);
  }, [eventBundle, selectedTraderId]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="AI Agent & Virtual Trader Observatory"
        badge={sim?.simulationId || 'Loading...'}
        subtitle="Inspect every virtual trader's portfolio state, assigned AI model or scripted status, and audit concise decision summaries and actual tool execution traces."
        rightContent={
          <button
            type="button"
            onClick={loadObservatory}
            className="px-3 py-1.5 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Telemetry</span>
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={loadObservatory} />

      {/* Filter Strip */}
      <div className="rounded-xl bg-[#142238] border border-[#223654] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-[#94A3B8] font-semibold">
            <Filter className="w-3.5 h-3.5 text-[#00D4AA]" />
            <span>Filters:</span>
          </div>

          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="bg-[#080F1E] border border-[#223654] rounded-lg px-2.5 py-1.5 text-[#F1F5F9]"
          >
            {availableModels.map((m) => (
              <option key={m} value={m}>
                Model: {m}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-[#080F1E] border border-[#223654] rounded-lg px-2.5 py-1.5 text-[#F1F5F9]"
          >
            <option value="ALL">Category: ALL</option>
            <option value="momentum">momentum</option>
            <option value="value">value</option>
            <option value="noise">noise</option>
            <option value="panic_sensitive">panic_sensitive</option>
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="bg-[#080F1E] border border-[#223654] rounded-lg px-2.5 py-1.5 text-[#F1F5F9]"
          >
            <option value="ALL">Action: ALL</option>
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
            <option value="HOLD">HOLD</option>
            <option value="CANCEL">CANCEL</option>
          </select>

          {selectedTraderId && (
            <button
              type="button"
              onClick={() => setSelectedTraderId(null)}
              className="px-2.5 py-1 rounded bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/30 font-mono"
            >
              Focused: {selectedTraderId} ×
            </button>
          )}
        </div>

        <div className="font-mono text-[#94A3B8]">
          Showing {filteredTraders.length} of {traders.length} traders
        </div>
      </div>

      {/* Main Split: Trader Grid + Observable Execution Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[680px] overflow-y-auto pr-1">
          {filteredTraders.map((tr) => {
            const isAi = tr.agentType !== 'scripted';
            const focused = selectedTraderId === tr.traderId;
            return (
              <button
                key={tr.traderId}
                type="button"
                onClick={() =>
                  setSelectedTraderId((cur) => (cur === tr.traderId ? null : tr.traderId))
                }
                className={`text-left rounded-xl p-4 border transition-all space-y-2.5 ${
                  focused
                    ? 'bg-[#1B2D48] border-[#00D4AA]'
                    : 'bg-[#142238] border-[#223654] hover:border-[#334F78]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-[#F1F5F9]">
                      {tr.traderId}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                        isAi
                          ? 'bg-[#818CF8]/15 text-[#818CF8] border-[#818CF8]/35'
                          : 'bg-[#101B2D] text-[#94A3B8] border-[#223654]'
                      }`}
                    >
                      {tr.agentType === 'truefoundry_llm'
                        ? 'LIVE LLM'
                        : tr.agentType === 'surrogate'
                          ? 'SURROGATE'
                          : tr.agentType === 'synthetic_profile'
                            ? 'SYNTHETIC AI'
                            : 'SCRIPTED'}
                    </span>
                  </div>

                  <span
                    className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                      tr.latestAction === 'BUY'
                        ? 'bg-[#22C55E]/15 text-[#22C55E]'
                        : tr.latestAction === 'SELL'
                          ? 'bg-[#EF4444]/15 text-[#EF4444]'
                          : tr.latestAction === 'CANCEL'
                            ? 'bg-[#F59E0B]/15 text-[#F59E0B]'
                            : 'bg-[#101B2D] text-[#94A3B8]'
                    }`}
                  >
                    {tr.latestAction}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span>Archetype: {tr.category}</span>
                  <span className="font-mono text-[#00D4AA]">
                    {tr.assignedModel || 'rule_engine'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#223654]/70 font-mono-num text-xs">
                  <div>
                    <div className="text-[10px] text-[#94A3B8]">Cash</div>
                    <div>₹{Number(tr.finalCash).toFixed(0)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#94A3B8]">Holdings</div>
                    <div>{tr.finalShares} sh</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#94A3B8]">P&amp;L</div>
                    <div className={tr.pnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                      {tr.pnl >= 0 ? '+' : ''}₹{Number(tr.pnl).toFixed(1)}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-[#94A3B8] line-clamp-2 bg-[#101B2D] p-2 rounded border border-[#223654]/60">
                  {tr.latestDecisionSummary}
                </div>
              </button>
            );
          })}
        </div>

        {/* Observable Decision & Tool Execution Timeline */}
        <div className="lg:col-span-5 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              Activity &amp; Execution Trace Timeline
            </h2>
            <span className="text-[11px] font-mono text-[#94A3B8]">
              Observable summaries (no hidden CoT)
            </span>
          </div>

          <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
            {unifiedTimeline.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                  item.kind === 'REGULATORY_EVENT'
                    ? 'bg-[#F59E0B]/10 border-[#F59E0B]/35'
                    : item.kind === 'REJECTED_ACTION'
                      ? 'bg-[#EF4444]/10 border-[#EF4444]/35'
                      : item.kind === 'EXECUTED_TRADE'
                        ? 'bg-[#00D4AA]/10 border-[#00D4AA]/30'
                        : 'bg-[#101B2D] border-[#223654]'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-bold text-[#F1F5F9]">{item.actor}</span>
                  <span className="text-[#00D4AA]">
                    {item.badge} &bull; T{item.tick}
                  </span>
                </div>
                <div className="text-[#F1F5F9] leading-snug">{item.summary}</div>
                <div className="font-mono text-[10px] text-[#94A3B8] break-words">
                  {item.trace}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
