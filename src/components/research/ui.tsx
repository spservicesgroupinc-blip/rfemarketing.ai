import React from 'react';

export const Panel: React.FC<{
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, actions, children }) => (
  <section className="rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-5">
    {(title || actions) && (
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {title && <h2 className="font-display text-[15px] font-semibold text-white">{title}</h2>}
          {subtitle && <p className="mt-1 text-xs leading-relaxed text-[#8E959C]">{subtitle}</p>}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const Badge: React.FC<{ children: React.ReactNode; tone?: 'gold' | 'red' | 'muted' }> = ({
  children,
  tone = 'muted',
}) => (
  <span
    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide ${
      tone === 'gold'
        ? 'bg-[#E2B74B]/15 text-[#E2B74B]'
        : tone === 'red'
          ? 'bg-[#D91E26]/15 text-[#F28B82]'
          : 'bg-white/[0.06] text-[#9AA0A6]'
    }`}
  >
    {children}
  </span>
);

export const ScoreBar: React.FC<{ value: number; max?: number; highlight?: boolean }> = ({
  value,
  max = 100,
  highlight = false,
}) => (
  <div className="flex items-center gap-2">
    <div
      className="h-1.5 w-20 overflow-hidden rounded-full bg-white/[0.08]"
      role="img"
      aria-label={`Score ${value.toFixed(1)} out of ${max}`}
    >
      <div
        className={`h-full rounded-full ${highlight ? 'bg-[#E2B74B]' : 'bg-[#8E959C]'}`}
        style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
      />
    </div>
    <span className={`text-xs tabular-nums ${highlight ? 'text-[#E2B74B]' : 'text-[#C4C7C5]'}`}>
      {value.toFixed(1)}
    </span>
  </div>
);

export const ActionButton: React.FC<{
  children: React.ReactNode;
  onClick: () => void;
  variant?: 'primary' | 'ghost';
  title?: string;
}> = ({ children, onClick, variant = 'ghost', title }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition-colors cursor-pointer ${
      variant === 'primary'
        ? 'bg-[#E2B74B] text-[#131314] font-medium hover:bg-[#F0CA67]'
        : 'border border-white/[0.12] text-[#C4C7C5] hover:bg-white/[0.08] hover:text-white'
    }`}
  >
    {children}
  </button>
);

export const KpiCard: React.FC<{ label: string; value: string; note?: string }> = ({
  label,
  value,
  note,
}) => (
  <div className="rounded-2xl border border-white/[0.07] bg-[#1E1F20] p-4">
    <div className="text-[11px] uppercase tracking-wider text-[#8E959C]">{label}</div>
    <div className="mt-2 font-display text-2xl font-semibold text-white tabular-nums">{value}</div>
    {note && <div className="mt-1 text-[11px] leading-snug text-[#7A8087]">{note}</div>}
  </div>
);
