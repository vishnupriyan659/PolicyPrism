import React from 'react';

export function PrismLogo({ size = 34, showWordmark = true, collapsed = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-label="PolicyPrism Logo"
      >
        <rect
          x="2"
          y="2"
          width="40"
          height="40"
          rx="10"
          fill="#101B2D"
          stroke="#223654"
          strokeWidth="1.5"
        />
        {/* Incoming unified policy beam */}
        <line
          x1="5"
          y1="23"
          x2="17"
          y2="21.5"
          stroke="#F1F5F9"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Central optical prism */}
        <polygon
          points="22,9 12,33 32,33"
          fill="#142238"
          stroke="#00D4AA"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <polygon
          points="22,9 22,33 32,33"
          fill="#00D4AA"
          fillOpacity="0.14"
        />
        {/* Refracted multi-model perspective rays */}
        <line
          x1="27.5"
          y1="19"
          x2="39"
          y2="13.5"
          stroke="#00D4AA"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1="28.8"
          y1="22.5"
          x2="39.5"
          y2="22.5"
          stroke="#818CF8"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1="29.8"
          y1="26"
          x2="39"
          y2="31"
          stroke="#F59E0B"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      {showWordmark && !collapsed && (
        <div className="leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="font-bold tracking-tight text-base text-[#F1F5F9]">
              Policy<span className="text-[#00D4AA]">Prism</span>
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/30">
              AURA
            </span>
          </div>
          <div className="text-[11px] text-[#94A3B8]">Regulatory Verdict Lab</div>
        </div>
      )}
    </div>
  );
}
