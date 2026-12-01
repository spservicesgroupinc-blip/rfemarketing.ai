import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Menu, RotateCcw, X } from 'lucide-react';
import { BrandBrainModal } from './components/BrandBrainModal';
import { Composer } from './components/Composer';
import { DeliverableCard } from './components/DeliverableCard';
import { PipelineProgress } from './components/PipelineProgress';
import { ResearchWorkspace, RESEARCH_NAV, type ResearchView } from './components/research/ResearchWorkspace';
import { StrategyWorkspace, STRATEGY_NAV, type StrategyView } from './components/strategy/StrategyWorkspace';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { STARTER_PROMPTS } from './data/defaultBrand';
import {
  CONTENT_TYPE_LABELS,
  FUNNEL_STAGE_LABELS,
  type AppMode,
  type AppSettings,
  type BrandBrain,
  type ChatMessage,
  type ChatSession,
  type ContentType,
  type ExportBundle,
  type FunnelStage,
  type GeneratedMediaAsset,
  type KnowledgeDoc,
} from './schemas/brandPilot';
import {
  runGenerationPipeline,
  type PipelineProgressEvent,
} from './services/pipelineService';
import {
  deleteKnowledgeDocRemote,
  deleteSessionRemote,
  loadLocalState,
  persistBrandBrain,
  persistGeneratedContentRemote,
  persistSessionRemote,
  rateGeneratedContentRemote,
  saveLocalBrandBrain,
  saveLocalKnowledgeDocs,
  saveLocalSessions,
  saveLocalSettings,
  syncStateFromGas,
  uploadKnowledgeDocRemote,
} from './services/storageService';

function createSessionTitle(topic: string): string {
  const cleaned = topic.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 54) return cleaned;
  return `${cleaned.slice(0, 51)}…`;
}

const MODE_KEY = 'brandpilot:mode:v1';

function loadMode(): AppMode {
  const raw = window.localStorage.getItem(MODE_KEY);
  return raw === 'research' || raw === 'strategy' ? raw : 'create';
}

export default function App() {
  const initial = useMemo(() => loadLocalState(), []);

  const [brandBrain, setBrandBrain] = useState<BrandBrain>(initial.brandBrain);
  const [brandCustomized, setBrandCustomized] = useState<boolean>(
    initial.brandCustomized
  );
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDoc[]>(
    initial.knowledgeDocs
  );
  const [sessions, setSessions] = useState<ChatSession[]>(initial.sessions);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [mode, setMode] = useState<AppMode>(loadMode);
  const [researchView, setResearchView] = useState<ResearchView>('overview');
  const [strategyView, setStrategyView] = useState<StrategyView>('venture');

  const handleModeChange = (next: AppMode) => {
    setMode(next);
    window.localStorage.setItem(MODE_KEY, next);
  };

  const [promptInput, setPromptInput] = useState<string>('');
  const [contentType, setContentType] = useState<ContentType>('reel');
  const [funnelStage, setFunnelStage] = useState<FunnelStage>('awareness');

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [pipelineProgress, setPipelineProgress] =
    useState<PipelineProgressEvent | null>(null);

  const [brandModalOpen, setBrandModalOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages.length, pipelineProgress?.currentStep]);

  const handleNewChat = () => {
    setActiveSessionId(null);
    setPromptInput('');
  };

  const handleSelectSession = (id: string) => {
    setActiveSessionId(id);
    const found = sessions.find((s) => s.id === id);
    if (found) {
      setContentType(found.contentType);
      setFunnelStage(found.funnelStage);
    }
  };

  const updateAndPersistSessions = (
    updater: (prev: ChatSession[]) => ChatSession[],
    sessionToSync?: ChatSession
  ) => {
    setSessions((prev) => {
      const next = updater(prev);
      saveLocalSessions(next);
      return next;
    });
    if (sessionToSync) {
      persistSessionRemote(settings, sessionToSync).catch(() => {
        // Remote sync error stays non-blocking; localStorage remains source of truth
      });
    }
  };

  const handleToggleStar = (id: string) => {
    let updatedTarget: ChatSession | undefined;
    updateAndPersistSessions((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        updatedTarget = { ...s, starred: !s.starred };
        return updatedTarget;
      })
    );
    if (updatedTarget) {
      persistSessionRemote(settings, updatedTarget).catch(() => {});
    }
  };

  const handleDeleteSession = (id: string) => {
    updateAndPersistSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
    }
    deleteSessionRemote(settings, id).catch(() => {});
  };

  const handleSaveBrandBrain = async (updated: BrandBrain) => {
    await persistBrandBrain(settings, updated);
    setBrandBrain(updated);
    setBrandCustomized(true);
  };

  const handleUploadDoc = async (
    doc: KnowledgeDoc & { base64Content?: string }
  ) => {
    const savedDoc = await uploadKnowledgeDocRemote(settings, doc);
    setKnowledgeDocs((prev) => {
      const next = [savedDoc, ...prev];
      saveLocalKnowledgeDocs(next);
      return next;
    });
  };

  const handleDeleteDoc = async (id: string) => {
    await deleteKnowledgeDocRemote(settings, id).catch(() => {});
    setKnowledgeDocs((prev) => {
      const next = prev.filter((d) => d.id !== id);
      saveLocalKnowledgeDocs(next);
      return next;
    });
  };

  const handleSaveSettings = (updated: AppSettings) => {
    setSettings(updated);
    saveLocalSettings(updated);
  };

  const handleSyncFromGas = async (targetSettings: AppSettings) => {
    const remote = await syncStateFromGas(targetSettings);
    if (remote.brandBrain) {
      setBrandBrain(remote.brandBrain);
      setBrandCustomized(true);
      saveLocalBrandBrain(remote.brandBrain, true);
    }
    if (remote.knowledgeDocs.length > 0) {
      setKnowledgeDocs(remote.knowledgeDocs);
      saveLocalKnowledgeDocs(remote.knowledgeDocs);
    }
    if (remote.sessions.length > 0) {
      setSessions(remote.sessions);
      saveLocalSessions(remote.sessions);
    }
  };

  const handleImportBundle = (bundle: ExportBundle) => {
    setBrandBrain(bundle.brandBrain);
    setBrandCustomized(true);
    saveLocalBrandBrain(bundle.brandBrain, true);

    setKnowledgeDocs(bundle.knowledgeDocs);
    saveLocalKnowledgeDocs(bundle.knowledgeDocs);

    setSessions(bundle.sessions);
    saveLocalSessions(bundle.sessions);
    setActiveSessionId(null);
  };

  const handleRateMessage = (
    sessionId: string,
    messageId: string,
    rating: 'up' | 'down'
  ) => {
    let targetSession: ChatSession | undefined;
    let nextRating: 'up' | 'down' | undefined;

    updateAndPersistSessions((prev) =>
      prev.map((session) => {
        if (session.id !== sessionId) return session;
        const messages = session.messages.map((msg) => {
          if (msg.id !== messageId) return msg;
          nextRating = msg.rating === rating ? undefined : rating;
          return { ...msg, rating: nextRating };
        });
        targetSession = { ...session, messages, updatedAt: new Date().toISOString() };
        return targetSession;
      })
    );

    if (targetSession) {
      persistSessionRemote(settings, targetSession).catch(() => {});
    }
    rateGeneratedContentRemote(settings, messageId, nextRating || '').catch(() => {});
  };

  const handleAddMediaAsset = (
    sessionId: string,
    messageId: string,
    asset: GeneratedMediaAsset
  ) => {
    let targetSession: ChatSession | undefined;
    updateAndPersistSessions((prev) =>
      prev.map((session) => {
        if (session.id !== sessionId) return session;
        const messages = session.messages.map((msg) => {
          if (msg.id !== messageId) return msg;
          return {
            ...msg,
            mediaAssets: [asset, ...(msg.mediaAssets ?? [])],
          };
        });
        targetSession = { ...session, messages, updatedAt: new Date().toISOString() };
        return targetSession;
      })
    );
    if (targetSession) {
      persistSessionRemote(settings, targetSession).catch(() => {});
    }
  };

  const handleRemoveMediaAsset = (
    sessionId: string,
    messageId: string,
    assetId: string
  ) => {
    let targetSession: ChatSession | undefined;
    updateAndPersistSessions((prev) =>
      prev.map((session) => {
        if (session.id !== sessionId) return session;
        const messages = session.messages.map((msg) => {
          if (msg.id !== messageId) return msg;
          return {
            ...msg,
            mediaAssets: (msg.mediaAssets ?? []).filter((a) => a.id !== assetId),
          };
        });
        targetSession = { ...session, messages, updatedAt: new Date().toISOString() };
        return targetSession;
      })
    );
    if (targetSession) {
      persistSessionRemote(settings, targetSession).catch(() => {});
    }
  };

  const executePrompt = async (
    rawPrompt: string,
    overrideType?: ContentType,
    overrideFunnel?: FunnelStage
  ) => {
    const topic = rawPrompt.trim();
    if (!topic || isGenerating) return;

    const chosenType = overrideType ?? contentType;
    const chosenFunnel = overrideFunnel ?? funnelStage;
    const now = new Date().toISOString();

    const userMsg: ChatMessage = {
      id: `msg-user-${Date.now()}`,
      role: 'user',
      text: topic,
      contentType: chosenType,
      funnelStage: chosenFunnel,
      createdAt: now,
    };

    // Determine target session & latest deliverable for follow-up refinement
    let sessionId = activeSessionId;
    let baseSession = sessions.find((s) => s.id === sessionId) ?? null;

    const previousDeliverable = baseSession
      ? [...baseSession.messages]
          .reverse()
          .find((m) => m.role === 'assistant' && m.deliverable)?.deliverable
      : undefined;

    if (!baseSession) {
      sessionId = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      baseSession = {
        id: sessionId,
        title: createSessionTitle(topic),
        contentType: chosenType,
        funnelStage: chosenFunnel,
        starred: false,
        messages: [userMsg],
        createdAt: now,
        updatedAt: now,
      };
      const createdSession = baseSession;
      updateAndPersistSessions((prev) => [createdSession, ...prev], createdSession);
      setActiveSessionId(sessionId);
    } else {
      const updatedSession: ChatSession = {
        ...baseSession,
        contentType: chosenType,
        funnelStage: chosenFunnel,
        messages: [...baseSession.messages, userMsg],
        updatedAt: now,
      };
      baseSession = updatedSession;
      updateAndPersistSessions(
        (prev) => prev.map((s) => (s.id === updatedSession.id ? updatedSession : s)),
        updatedSession
      );
    }

    setPromptInput('');
    setContentType(chosenType);
    setFunnelStage(chosenFunnel);
    setIsGenerating(true);
    setPipelineProgress({
      currentStep: 'hooks',
      completedSteps: [],
      detail: 'Brainstorming 5 hook angles',
    });

    try {
      const result = await runGenerationPipeline({
        topic,
        contentType: chosenType,
        funnelStage: chosenFunnel,
        brandBrain,
        knowledgeDocs,
        settings,
        previousDeliverable,
        onProgress: (ev) => setPipelineProgress(ev),
      });

      const assistantMsgId = `msg-asst-${Date.now()}`;
      const uniqueSources = Array.from(
        new Set(result.retrievedChunks.map((c) => c.filename))
      );

      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        text: result.deliverable.hook,
        contentType: chosenType,
        funnelStage: chosenFunnel,
        deliverable: result.deliverable,
        modelUsed: result.modelUsed,
        retrievedSources: uniqueSources,
        createdAt: new Date().toISOString(),
      };

      const completedSession: ChatSession = {
        ...baseSession,
        messages: [...baseSession.messages, assistantMsg],
        updatedAt: new Date().toISOString(),
      };

      updateAndPersistSessions(
        (prev) => prev.map((s) => (s.id === completedSession.id ? completedSession : s)),
        completedSession
      );

      persistGeneratedContentRemote(settings, {
        id: assistantMsgId,
        sessionId: completedSession.id,
        type: chosenType,
        topic,
        funnelStage: chosenFunnel,
        content: result.deliverable,
        modelUsed: result.modelUsed,
        criticScore: result.deliverable.critic.score,
        rating: '',
        createdAt: assistantMsg.createdAt,
      }).catch(() => {});
    } catch (err) {
      const errorText =
        err instanceof Error ? err.message : 'Generation failed unexpectedly.';
      const errorMsg: ChatMessage = {
        id: `msg-err-${Date.now()}`,
        role: 'assistant',
        text: '',
        contentType: chosenType,
        funnelStage: chosenFunnel,
        error: errorText,
        createdAt: new Date().toISOString(),
      };
      const failedSession: ChatSession = {
        ...baseSession,
        messages: [...baseSession.messages, errorMsg],
        updatedAt: new Date().toISOString(),
      };
      updateAndPersistSessions(
        (prev) => prev.map((s) => (s.id === failedSession.id ? failedSession : s)),
        failedSession
      );
    } finally {
      setIsGenerating(false);
      setPipelineProgress(null);
    }
  };

  const hasThread = Boolean(activeSession && activeSession.messages.length > 0);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#131314] text-[#E3E3E3]">
      {/* Left Collapsible Sidebar */}
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNewChat={handleNewChat}
        onSelectSession={handleSelectSession}
        onToggleStar={handleToggleStar}
        onDeleteSession={handleDeleteSession}
        onOpenBrandBrain={() => setBrandModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
        mode={mode}
        onModeChange={handleModeChange}
        workspaceNav={mode === 'research' ? RESEARCH_NAV : mode === 'strategy' ? STRATEGY_NAV : undefined}
        activeWorkspaceNav={mode === 'research' ? researchView : mode === 'strategy' ? strategyView : undefined}
        onWorkspaceNav={(id) => {
          if (mode === 'research') setResearchView(id as ResearchView);
          if (mode === 'strategy') setStrategyView(id as StrategyView);
        }}
      />

      {/* Main Centered Chat Canvas */}
      <div className="flex flex-1 flex-col min-w-0 h-full">
        {/* Minimal Gemini-style Top Strip with RFE Mark */}
        <header className="flex h-14 shrink-0 items-center justify-between px-4 md:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#9AA0A6] hover:bg-white/[0.08] hover:text-white md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                handleModeChange('create');
                handleNewChat();
              }}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer group"
              aria-label="RFE BrandPilot home"
            >
              <svg
                viewBox="0 0 36 28"
                className="h-6 w-7 shrink-0"
                aria-hidden="true"
              >
                <polygon
                  points="5,1 35,1 31,27 1,27"
                  fill="#D91E26"
                />
                <text
                  x="18"
                  y="18.5"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontFamily="Outfit, sans-serif"
                  fontWeight="800"
                  fontSize="11.5"
                  letterSpacing="0.4"
                >
                  RFE
                </text>
              </svg>
              <span className="font-display text-[15px] font-semibold tracking-tight text-white">
                BrandPilot
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 min-w-0 text-xs text-[#8E959C]">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              aria-label={`Change OpenRouter model (${settings.premiumModel})`}
              className="hidden sm:inline font-mono text-[11px] text-[#8E959C] hover:text-[#E2B74B] transition-colors truncate max-w-[200px] cursor-pointer"
            >
              {settings.premiumModel.split('/').pop() || settings.premiumModel}
            </button>
            <span aria-hidden="true" className="hidden sm:inline text-[#565B61]">
              ·
            </span>
            <button
              type="button"
              onClick={() => setBrandModalOpen(true)}
              className="text-xs text-[#E2B74B]/90 hover:text-[#E2B74B] transition-colors truncate max-w-[180px] cursor-pointer"
            >
              {brandBrain.name}
            </button>
          </div>
        </header>

        {/* Scrollable Thread, Research workspace, or Strategy workspace */}
        <main className="flex-1 overflow-y-auto">
          {mode === 'research' ? (
            <ResearchWorkspace view={researchView} onViewChange={setResearchView} />
          ) : mode === 'strategy' ? (
            <StrategyWorkspace view={strategyView} onViewChange={setStrategyView} />
          ) : !hasThread ? (
            <div className="mx-auto flex min-h-full max-w-[800px] flex-col items-center justify-center px-5 sm:px-6 pt-6 pb-10">
              {/* RFE Foam Equipment Official Logo Lockup */}
              <div className="mb-6 flex flex-col items-center">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_a3tfyqa3tfyqa3tf_f912190e.jpg"
                  alt="RFE Foam Equipment — Innovative Equipment Solutions"
                  referrerPolicy="no-referrer"
                  className="h-20 sm:h-24 w-auto max-w-[340px] object-contain rounded-lg select-none"
                />
                <div className="rfe-hairline mt-4 w-48 sm:w-64" aria-hidden="true" />
              </div>

              <h1
                className="text-center text-3xl sm:text-[38px] font-medium tracking-tight text-[#E3E3E3] max-w-xl"
                style={{ textWrap: 'balance' }}
              >
                What are we creating today?
              </h1>

              {!brandCustomized && !bannerDismissed && (
                <div className="mt-3 flex items-center gap-2 text-xs text-[#8E959C]">
                  <button
                    type="button"
                    onClick={() => setBrandModalOpen(true)}
                    className="text-[#E2B74B] hover:text-[#F0CA67] underline underline-offset-4 cursor-pointer"
                  >
                    Configure Brand Brain
                  </button>
                  <button
                    type="button"
                    onClick={() => setBannerDismissed(true)}
                    aria-label="Dismiss Brand Brain configuration link"
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[#7A8087] hover:bg-white/[0.08] hover:text-[#E3E3E3] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}

              {/* 3 Subtle Starter Chips (1 Reel, 1 Ad, 1 Caption) */}
              <div className="mt-9 grid w-full grid-cols-1 sm:grid-cols-3 gap-3">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    disabled={isGenerating}
                    onClick={() =>
                      executePrompt(
                        starter.prompt,
                        starter.contentType,
                        starter.funnelStage
                      )
                    }
                    className="group flex flex-col justify-between rounded-2xl bg-[#1E1F20] border border-white/[0.07] hover:bg-[#252629] hover:border-[#E2B74B]/30 p-4 text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span className="text-[11px] font-medium text-[#8E959C] group-hover:text-[#E2B74B] transition-colors">
                      {starter.label}
                    </span>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#D2D5D8] line-clamp-3">
                      {starter.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[800px] px-4 sm:px-6 pt-4 pb-10 space-y-8">
              {activeSession?.messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex flex-col items-end">
                      <div className="max-w-[85%] rounded-2xl bg-[#282A2C] px-4 py-3 text-[15px] leading-relaxed text-[#E3E3E3]">
                        {msg.text}
                      </div>
                      {msg.contentType && msg.funnelStage && (
                        <div className="mt-1.5 text-[11px] text-[#7A8087]">
                          {CONTENT_TYPE_LABELS[msg.contentType]} ·{' '}
                          {FUNNEL_STAGE_LABELS[msg.funnelStage]}
                        </div>
                      )}
                    </div>
                  );
                }

                if (msg.error) {
                  const lastUserPrompt = activeSession.messages
                    .slice(
                      0,
                      activeSession.messages.findIndex((m) => m.id === msg.id)
                    )
                    .reverse()
                    .find((m) => m.role === 'user');

                  return (
                    <div
                      key={msg.id}
                      role="alert"
                      className="rounded-2xl bg-[#261B1C] border border-[#F28B82]/25 px-5 py-4 text-sm text-[#F2B8B5]"
                    >
                      <p className="font-medium text-[#F28B82]">
                        Generation could not be completed
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#E8C5C3]">
                        {msg.error}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {lastUserPrompt && (
                          <button
                            type="button"
                            onClick={() =>
                              executePrompt(
                                lastUserPrompt.text,
                                msg.contentType,
                                msg.funnelStage
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] px-3.5 py-1.5 text-xs text-white transition-colors cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Retry</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSettingsModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] hover:bg-white/[0.08] px-3.5 py-1.5 text-xs text-[#E2B74B] transition-colors cursor-pointer"
                        >
                          <span>Change Model in Settings</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                if (msg.deliverable) {
                  return (
                    <DeliverableCard
                      key={msg.id}
                      deliverable={msg.deliverable}
                      contentType={msg.contentType ?? activeSession.contentType}
                      brandBrain={brandBrain}
                      settings={settings}
                      mediaAssets={msg.mediaAssets ?? []}
                      modelUsed={msg.modelUsed}
                      rating={msg.rating}
                      retrievedSources={msg.retrievedSources}
                      onRate={(r) =>
                        handleRateMessage(activeSession.id, msg.id, r)
                      }
                      onAddMediaAsset={(asset) =>
                        handleAddMediaAsset(activeSession.id, msg.id, asset)
                      }
                      onRemoveMediaAsset={(assetId) =>
                        handleRemoveMediaAsset(activeSession.id, msg.id, assetId)
                      }
                    />
                  );
                }

                return null;
              })}

              {isGenerating && pipelineProgress && (
                <PipelineProgress progress={pipelineProgress} />
              )}

              <div ref={threadEndRef} />
            </div>
          )}
        </main>

        {/* Bottom Gemini-Style Floating Composer (Create mode only) */}
        {mode === 'create' && (
          <Composer
            value={promptInput}
            onChange={setPromptInput}
            contentType={contentType}
            onContentTypeChange={setContentType}
            funnelStage={funnelStage}
            onFunnelStageChange={setFunnelStage}
            onSubmit={() => executePrompt(promptInput)}
            disabled={isGenerating}
            isFollowUp={hasThread}
          />
        )}
      </div>

      {/* Brand Brain Modal */}
      <BrandBrainModal
        open={brandModalOpen}
        brandBrain={brandBrain}
        knowledgeDocs={knowledgeDocs}
        hasGasBackend={Boolean(settings.gasUrl.trim())}
        onClose={() => setBrandModalOpen(false)}
        onSaveBrandBrain={handleSaveBrandBrain}
        onUploadDoc={handleUploadDoc}
        onDeleteDoc={handleDeleteDoc}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsModalOpen}
        settings={settings}
        brandBrain={brandBrain}
        knowledgeDocs={knowledgeDocs}
        sessions={sessions}
        onClose={() => setSettingsModalOpen(false)}
        onSaveSettings={handleSaveSettings}
        onSyncFromGas={handleSyncFromGas}
        onImportBundle={handleImportBundle}
      />
    </div>
  );
}
