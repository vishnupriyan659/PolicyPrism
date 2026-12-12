import React, { useState } from 'react';
import { HelpCircle, AlertTriangle, CheckCircle2, ShieldAlert, Clock } from 'lucide-react';

export function VerdictBadge({ verdict, size = 'md' }) {
  const norm = String(verdict || 'PENDING').toUpperCase();
  let classes = 'bg-[#142238] text-[#94A3B8] border-[#223654]';
  let Icon = Clock;

  if (norm === 'ROBUST') {
    classes = 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40';
    Icon = CheckCircle2;
  } else if (norm === 'MODEL-DEPENDENT') {
    classes = 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/40';
    Icon = AlertTriangle;
  } else if (norm === 'UNDERPOWERED') {
    classes = 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/40';
    Icon = ShieldAlert;
  }

  const sizeCls =
    size === 'lg'
      ? 'px-3.5 py-1.5 text-sm font-bold gap-2'
      : size === 'sm'
        ? 'px-2 py-0.5 text-[11px] font-semibold gap-1'
        : 'px-2.5 py-1 text-xs font-semibold gap-1.5';

  return (
    <span
      className={`inline-flex items-center rounded-md border font-mono tracking-wide ${classes} ${sizeCls}`}
    >
      <Icon className={size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
      {norm}
    </span>
  );
}

export function ProvenanceBadge({ provenance, mode }) {
  const norm = String(
    provenance || (mode === 'live_agentic' ? 'LIVE_AI' : 'SYNTHETIC')
  ).toUpperCase();

  let cls = 'bg-[#142238] text-[#94A3B8] border-[#223654]';
  let label = 'SYNTHETIC';

  if (norm === 'LIVE_AI') {
    cls = 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40';
    label = 'LIVE AI';
  } else if (norm === 'CACHED_LIVE_AI') {
    cls = 'bg-[#00D4AA]/15 text-[#00D4AA] border-[#00D4AA]/40';
    label = 'CACHED LIVE AI';
  } else if (norm === 'HISTORICAL_DEMO') {
    cls = 'bg-[#818CF8]/15 text-[#818CF8] border-[#818CF8]/40';
    label = 'HISTORICAL DEMO';
  } else {
    cls = 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35';
    label = 'SYNTHETIC';
  }

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${cls}`}
    >
      {label}
    </span>
  );
}

export function InfoTooltip({ text }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;

  return (
    <span
      className="relative inline-flex items-center ml-1.5"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Metric explanation"
        className="text-[#94A3B8] hover:text-[#00D4AA] transition-colors focus:outline-none"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 p-2.5 rounded-lg bg-[#080F1E] border border-[#223654] text-[11px] leading-relaxed text-[#F1F5F9] shadow-xl z-50 pointer-events-none">
          {text}
        </span>
      )}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  subtext,
  tooltip,
  accent = 'default',
  icon: Icon = null
}) {
  const borderAccent =
    accent === 'teal'
      ? 'border-[#00D4AA]/35'
      : accent === 'indigo'
        ? 'border-[#818CF8]/35'
        : accent === 'warning'
          ? 'border-[#F59E0B]/35'
          : 'border-[#223654]';

  return (
    <div
      className={`rounded-xl bg-[#142238] border ${borderAccent} p-4 flex flex-col justify-between transition-colors hover:border-[#334F78]`}
    >
      <div className="flex items-center justify-between text-xs font-medium text-[#94A3B8]">
        <span className="flex items-center">
          {label}
          {tooltip && <InfoTooltip text={tooltip} />}
        </span>
        {Icon && <Icon className="w-4 h-4 text-[#00D4AA]" />}
      </div>
      <div className="mt-2 font-mono-num text-2xl font-bold text-[#F1F5F9] tracking-tight">
        {value}
      </div>
      {subtext && <div className="mt-1 text-[11px] text-[#94A3B8] truncate">{subtext}</div>}
    </div>
  );
}

export function SectionHeader({ title, subtitle, badge, rightContent }) {
  return (
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[#223654]">
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-xl md:text-2xl font-bold text-[#F1F5F9] tracking-tight">
            {title}
          </h1>
          {badge && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#142238] border border-[#223654] text-[#00D4AA]">
              {badge}
            </span>
          )}
        </div>
        {subtitle && <p className="text-sm text-[#94A3B8] mt-1">{subtitle}</p>}
      </div>
      {rightContent && <div className="flex items-center gap-2.5 flex-wrap">{rightContent}</div>}
    </div>
  );
}

export function SkeletonGrid({ count = 4 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-28 rounded-xl bg-[#142238] border border-[#223654] p-4 space-y-3"
        >
          <div className="h-3 w-24 bg-[#223654] rounded" />
          <div className="h-6 w-20 bg-[#223654] rounded" />
          <div className="h-2.5 w-32 bg-[#223654] rounded" />
        </div>
      ))}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 p-4 flex items-center justify-between gap-4 text-sm text-[#F1F5F9]">
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="w-5 h-5 text-[#EF4444] shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded-lg bg-[#142238] border border-[#223654] text-xs font-semibold hover:border-[#00D4AA] transition-colors shrink-0"
        >
          Retry
        </button>
      )}
    </div>
  );
}
