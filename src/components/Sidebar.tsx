import React, { useMemo, useState } from 'react';
import {
  Brain,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  CONTENT_TYPE_LABELS,
  type ChatSession,
  type ContentType,
} from '../schemas/brandPilot';

type HistoryFilter = 'all' | ContentType | 'starred';

interface SidebarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onToggleStar: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenBrandBrain: () => void;
  onOpenSettings: () => void;
}

const FILTERS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'reel', label: 'Reel' },
  { id: 'ad', label: 'Ad' },
  { id: 'caption', label: 'Caption' },
  { id: 'starred', label: 'Starred' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  sessions,
  activeSessionId,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  onNewChat,
  onSelectSession,
  onToggleStar,
  onDeleteSession,
  onOpenBrandBrain,
  onOpenSettings,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...sessions]
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .filter((s) => {
        if (filter === 'starred' && !s.starred) return false;
        if (filter !== 'all' && filter !== 'starred' && s.contentType !== filter) {
          return false;
        }
        if (!q) return true;
        const inTitle = s.title.toLowerCase().includes(q);
        const inMessages = s.messages.some((m) => m.text.toLowerCase().includes(q));
        return inTitle || inMessages;
      });
  }, [sessions, searchQuery, filter]);

  const sidebarContent = (isMobileDrawer: boolean) => {
    const isExpanded = isMobileDrawer || !collapsed;

    return (
      <div className="flex h-full flex-col bg-[#1E1F20] text-[#E3E3E3] border-r border-white/[0.07]">
        {/* Top bar: RFE mark + Collapse toggle + New Chat */}
        <div className={`flex flex-col gap-3 p-3 ${isExpanded ? '' : 'items-center'}`}>
          <div className={`flex items-center ${isExpanded ? 'justify-between' : 'justify-center'} w-full`}>
            {isExpanded && (
              <div className="flex items-center gap-2 pl-1 min-w-0">
                <span className="font-display text-xs font-bold tracking-wider text-[#E2B74B] whitespace-nowrap">
                  RFE
                </span>
                <span className="text-[11px] text-[#9AA0A6] truncate">
                  Foam Equipment
                </span>
              </div>
            )}
            {isMobileDrawer ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#9AA0A6] hover:bg-white/[0.08] hover:text-[#E3E3E3] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#9AA0A6] hover:bg-white/[0.08] hover:text-[#E3E3E3] transition-colors cursor-pointer"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-5 w-5" />
                ) : (
                  <PanelLeftClose className="h-5 w-5" />
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onNewChat();
              if (isMobileDrawer) onCloseMobile();
            }}
            aria-label="New Chat"
            title="New Chat"
            className={`flex items-center justify-center gap-2.5 rounded-full bg-[#282A2C] hover:bg-[#323538] text-[#E3E3E3] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isExpanded ? 'h-10 px-4 w-full justify-start' : 'h-10 w-10'
            }`}
          >
            <Plus className="h-4 w-4 shrink-0 text-[#E2B74B]" />
            {isExpanded && <span>New Chat</span>}
          </button>
        </div>

        {/* Middle: History search, filter, and list */}
        {isExpanded ? (
          <div className="flex flex-1 flex-col overflow-hidden px-3 pt-1">
            <div className="relative mb-2.5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA0A6]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search history..."
                aria-label="Search chat history"
                className="w-full rounded-xl bg-[#131314]/80 border border-white/[0.07] pl-8 pr-3 py-1.5 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:outline-none focus:border-[#E2B74B]/50 transition-colors"
              />
            </div>

            <div
              role="tablist"
              aria-label="Filter history by type"
              className="mb-3 flex items-center gap-0.5 rounded-lg bg-[#131314]/60 p-0.5"
            >
              {FILTERS.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(f.id)}
                    className={`flex-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#282A2C] text-[#E3E3E3]'
                        : 'text-[#8E959C] hover:text-[#E3E3E3]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="px-1 pb-1.5 text-[11px] font-medium text-[#8E959C]">
              Recent
            </div>

            <nav
              aria-label="Chat history"
              className="flex-1 overflow-y-auto space-y-0.5 pr-0.5"
            >
              {filteredSessions.length === 0 ? (
                <p className="px-2 py-6 text-xs text-[#7A8087] leading-relaxed">
                  {sessions.length === 0
                    ? 'Your generated Reels, ad copy, and caption sets will appear here.'
                    : 'No sessions match this filter.'}
                </p>
              ) : (
                filteredSessions.map((session) => {
                  const isActive = session.id === activeSessionId;
                  return (
                    <div
                      key={session.id}
                      className={`group relative flex items-center rounded-xl transition-colors ${
                        isActive
                          ? 'bg-[#282A2C] text-white'
                          : 'text-[#C4C7C5] hover:bg-white/[0.05] hover:text-[#E3E3E3]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSession(session.id);
                          if (isMobileDrawer) onCloseMobile();
                        }}
                        className="flex-1 min-w-0 text-left px-2.5 py-2 pr-14 cursor-pointer"
                      >
                        <div className="truncate text-[13px] font-normal leading-snug">
                          {session.title}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#8E959C]">
                          {CONTENT_TYPE_LABELS[session.contentType]} ·{' '}
                          <span className="capitalize">{session.funnelStage}</span>
                        </div>
                      </button>

                      <div
                        className={`absolute right-1.5 flex items-center gap-0.5 transition-opacity ${
                          session.starred
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleStar(session.id);
                          }}
                          aria-label={
                            session.starred
                              ? `Unstar ${session.title}`
                              : `Star ${session.title}`
                          }
                          className={`flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/[0.1] transition-colors cursor-pointer ${
                            session.starred ? 'text-[#FDE293]' : 'text-[#8E959C]'
                          }`}
                        >
                          <Star
                            className="h-3.5 w-3.5"
                            fill={session.starred ? 'currentColor' : 'none'}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSession(session.id);
                          }}
                          aria-label={`Delete ${session.title}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E959C] hover:bg-white/[0.1] hover:text-[#F28B82] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </nav>
          </div>
        ) : (
          <div className="flex-1" />
        )}

        {/* Bottom pinned: Brand Brain & Settings */}
        <div
          className={`border-t border-white/[0.07] p-3 flex flex-col gap-1 ${
            isExpanded ? '' : 'items-center'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onOpenBrandBrain();
              if (isMobileDrawer) onCloseMobile();
            }}
            aria-label="Brand Brain"
            title="Brand Brain"
            className={`flex items-center gap-3 rounded-xl text-sm text-[#C4C7C5] hover:bg-white/[0.07] hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
              isExpanded ? 'px-3 py-2.5 w-full' : 'h-10 w-10 justify-center'
            }`}
          >
            <Brain className="h-4 w-4 shrink-0 text-[#9AA0A6]" />
            {isExpanded && <span>Brand Brain</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              if (isMobileDrawer) onCloseMobile();
            }}
            aria-label="Settings"
            title="Settings"
            className={`flex items-center gap-3 rounded-xl text-sm text-[#C4C7C5] hover:bg-white/[0.07] hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
              isExpanded ? 'px-3 py-2.5 w-full' : 'h-10 w-10 justify-center'
            }`}
          >
            <Settings className="h-4 w-4 shrink-0 text-[#9AA0A6]" />
            {isExpanded && <span>Settings</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop persistent collapsible rail */}
      <aside
        aria-label="Sidebar navigation"
        className={`hidden md:block shrink-0 h-full transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[260px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile overlay drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative z-10 w-[272px] max-w-[82vw] h-full shadow-2xl"
          >
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
