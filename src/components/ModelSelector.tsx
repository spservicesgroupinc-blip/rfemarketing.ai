import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface OpenRouterModelInfo {
  id: string;
  name: string;
  contextLength: number;
  promptPricePerMillion: number | null;
  completionPricePerMillion: number | null;
}

interface ModelSelectorProps {
  id: string;
  label: string;
  helperText: string;
  value: string;
  presets: string[];
  catalog: OpenRouterModelInfo[];
  onChange: (modelId: string) => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  id,
  label,
  helperText,
  value,
  presets,
  catalog,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selectedMeta = useMemo(
    () => catalog.find((m) => m.id === value) ?? null,
    [catalog, value]
  );

  const isUnavailableInCatalog = catalog.length > 0 && !selectedMeta;

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hasLiveCatalog = catalog.length > 0;
    const base = hasLiveCatalog
      ? catalog
      : presets.map((p) => ({
          id: p,
          name: p,
          contextLength: 0,
          promptPricePerMillion: null,
          completionPricePerMillion: null,
        }));

    if (!q) {
      const priority: OpenRouterModelInfo[] = [];
      const seen = new Set<string>();
      for (const pid of presets) {
        const match = base.find((m) => m.id === pid);
        if (match) {
          priority.push(match);
          seen.add(match.id);
        } else if (!hasLiveCatalog) {
          priority.push({
            id: pid,
            name: pid,
            contextLength: 0,
            promptPricePerMillion: null,
            completionPricePerMillion: null,
          });
          seen.add(pid);
        }
      }
      const others = base.filter((m) => !seen.has(m.id)).slice(0, 40);
      return [...priority, ...others];
    }

    return base
      .filter(
        (m) =>
          m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [catalog, presets, query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = filteredCatalog.some(
    (m) => m.id.toLowerCase() === trimmedQuery.toLowerCase()
  );

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <label htmlFor={id} className="text-xs font-medium text-[#C4C7C5]">
          {label}
        </label>
        <span className="text-[11px] text-[#7E858C]">{helperText}</span>
      </div>

      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl bg-[#131314] border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
          isUnavailableInCatalog
            ? 'border-[#F28B82]/50 hover:border-[#F28B82]/75'
            : 'border-white/[0.1] hover:border-white/[0.2]'
        }`}
      >
        <div className="min-w-0">
          <div className="truncate font-mono text-xs text-[#E3E3E3]">
            {value}
          </div>
          {selectedMeta ? (
            <div className="mt-0.5 truncate text-[11px] text-[#8E959C] font-mono tabular-nums">
              {selectedMeta.name}
              {selectedMeta.promptPricePerMillion !== null && (
                <span>
                  {' '}
                  · ${selectedMeta.promptPricePerMillion}/M in
                </span>
              )}
            </div>
          ) : isUnavailableInCatalog ? (
            <div className="mt-0.5 truncate text-[11px] text-[#F28B82]">
              Not found in live OpenRouter catalog — pick an available model
            </div>
          ) : null}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#9AA0A6] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 rounded-xl bg-[#191A1B] border border-white/[0.12] shadow-2xl overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#8E959C]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery) {
                  e.preventDefault();
                  onChange(
                    filteredCatalog.length > 0 && !trimmedQuery.includes('/')
                      ? filteredCatalog[0].id
                      : trimmedQuery
                  );
                  setOpen(false);
                }
              }}
              placeholder="Search OpenRouter models or type slug (e.g., openai/gpt-4.1)..."
              aria-label={`Search models for ${label}`}
              className="w-full bg-transparent text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:outline-none"
            />
          </div>

          <ul
            role="listbox"
            aria-label={label}
            className="max-h-56 overflow-y-auto divide-y divide-white/[0.04] p-1"
          >
            {trimmedQuery && trimmedQuery.includes('/') && !hasExactMatch && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onChange(trimmedQuery);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#E2B74B] hover:bg-white/[0.06] cursor-pointer"
                >
                  <span className="font-mono truncate">
                    Use custom model: {trimmedQuery}
                  </span>
                </button>
              </li>
            )}

            {filteredCatalog.map((item) => {
              const selected = item.id === value;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(item.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#282A2C] text-white'
                        : 'text-[#D2D5D8] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs">{item.id}</div>
                      {item.name !== item.id && (
                        <div className="truncate text-[11px] text-[#8E959C]">
                          {item.name}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.promptPricePerMillion !== null && (
                        <span className="font-mono text-[10px] tabular-nums text-[#8E959C]">
                          ${item.promptPricePerMillion}/M
                        </span>
                      )}
                      {selected && (
                        <Check className="h-3.5 w-3.5 text-[#E2B74B]" />
                      )}
                    </div>
                  </button>
                </li>
              );
            })}

            {filteredCatalog.length === 0 && !trimmedQuery && (
              <li className="px-3 py-4 text-center text-xs text-[#8E959C]">
                No models available.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
