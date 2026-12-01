import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import gasCodeRaw from '../../gas/Code.gs?raw';
import {
  DEFAULT_FAST_MODEL,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_PREMIUM_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODEL_OPTIONS,
  MODEL_PRESETS,
  VIDEO_MODEL_OPTIONS,
  normalizeOpenRouterModelId,
} from '../data/defaultBrand';
import {
  ExportBundleSchema,
  type AiGateway,
  type AppSettings,
  type BrandBrain,
  type ChatSession,
  type ExportBundle,
  type KnowledgeDoc,
} from '../schemas/brandPilot';
import {
  initializeGasWorkspace,
  testGasConnection,
} from '../services/storageService';
import { ModelSelector, type OpenRouterModelInfo } from './ModelSelector';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  brandBrain: BrandBrain;
  knowledgeDocs: KnowledgeDoc[];
  sessions: ChatSession[];
  onClose: () => void;
  onSaveSettings: (updated: AppSettings) => void;
  onSyncFromGas: (settings: AppSettings) => Promise<void>;
  onImportBundle: (bundle: ExportBundle) => void;
}

type SettingsTab = 'connection' | 'backend';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  brandBrain,
  knowledgeDocs,
  sessions,
  onClose,
  onSaveSettings,
  onSyncFromGas,
  onImportBundle,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('connection');
  const [form, setForm] = useState<AppSettings>(settings);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [dataMessage, setDataMessage] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  const [hasServerOpenRouterSecret, setHasServerOpenRouterSecret] = useState<
    boolean | null
  >(null);
  const [modelCatalog, setModelCatalog] = useState<OpenRouterModelInfo[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(settings);
    setStatusMessage(null);
    setStatusError(null);
    setDataMessage(null);
    setDataError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) {
          setHasServerOpenRouterSecret(Boolean(data?.hasOpenRouterSecret));
        }
      })
      .catch(() => {
        if (!cancelled) setHasServerOpenRouterSecret(null);
      });

    if (modelCatalog.length === 0) {
      setLoadingModels(true);
      fetch('/api/openrouter/models')
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled && data?.ok && Array.isArray(data.models)) {
            setModelCatalog(data.models);
          }
        })
        .catch(() => {
          // Falls back silently to curated presets
        })
        .finally(() => {
          if (!cancelled) setLoadingModels(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [open, modelCatalog.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    const fastModel = normalizeOpenRouterModelId(form.fastModel, DEFAULT_FAST_MODEL);
    const premiumModel = normalizeOpenRouterModelId(
      form.premiumModel,
      DEFAULT_PREMIUM_MODEL
    );
    const criticModel = normalizeOpenRouterModelId(form.criticModel, premiumModel);
    const cleaned: AppSettings = {
      gasUrl: form.gasUrl.trim(),
      aiGateway: form.aiGateway,
      fastModel,
      premiumModel,
      criticModel,
      imageModel: form.imageModel || DEFAULT_IMAGE_MODEL,
      videoModel: form.videoModel || DEFAULT_VIDEO_MODEL,
    };
    setForm(cleaned);
    onSaveSettings(cleaned);
    setStatusMessage('Settings saved.');
  };

  const handleTestConnection = async () => {
    setStatusError(null);
    setStatusMessage(null);
    if (!form.gasUrl.trim()) {
      setStatusError('Enter your deployed GAS Web App URL first.');
      return;
    }
    setBusyAction('test');
    try {
      const res = await testGasConnection(form);
      setStatusMessage(
        `${res.message}${
          res.hasOpenRouterKey
            ? ' GAS Script Property OPENROUTER_API_KEY detected.'
            : ' Note: OPENROUTER_API_KEY is not set in GAS Script Properties.'
        }`
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleInitWorkspace = async () => {
    setStatusError(null);
    setStatusMessage(null);
    if (!form.gasUrl.trim()) {
      setStatusError('Enter your deployed GAS Web App URL first.');
      return;
    }
    setBusyAction('init');
    try {
      onSaveSettings(form);
      const res = await initializeGasWorkspace(form);
      setStatusMessage(
        `Initialized Google Sheets tabs & Drive folder (${res.folderName || 'BrandPilot_KnowledgeBase'}).`
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Initialization failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePullFromSheets = async () => {
    setStatusError(null);
    setStatusMessage(null);
    if (!form.gasUrl.trim()) {
      setStatusError('Enter your deployed GAS Web App URL first.');
      return;
    }
    setBusyAction('sync');
    try {
      onSaveSettings(form);
      await onSyncFromGas(form);
      setStatusMessage('Synced Brand Brain, Knowledge Base, and History from Google Sheets.');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(gasCodeRaw);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([gasCodeRaw], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    setDataError(null);
    const bundle: ExportBundle = {
      version: 1,
      exportedAt: new Date().toISOString(),
      brandBrain,
      knowledgeDocs,
      sessions,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brandpilot-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setDataMessage('Exported Brand Brain, Knowledge Base, and History as JSON.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDataError(null);
    setDataMessage(null);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = ExportBundleSchema.safeParse(parsed);
      if (!validated.success) {
        setDataError('Invalid BrandPilot JSON backup format.');
        return;
      }
      onImportBundle(validated.data);
      setDataMessage(
        `Imported "${validated.data.brandBrain.name}", ${validated.data.knowledgeDocs.length} docs, and ${validated.data.sessions.length} chats.`
      );
    } catch {
      setDataError('Could not parse JSON file.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-[780px] flex-col rounded-2xl bg-[#1E1F20] border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-6">
            <h2
              id="settings-modal-title"
              className="text-lg font-medium text-white whitespace-nowrap"
            >
              Settings
            </h2>

            <div
              role="tablist"
              aria-label="Settings sections"
              className="flex items-center gap-1 rounded-lg bg-[#131314]/80 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'connection'}
                onClick={() => setActiveTab('connection')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'connection'
                    ? 'bg-[#282A2C] text-white'
                    : 'text-[#9AA0A6] hover:text-[#E3E3E3]'
                }`}
              >
                Connection & Models
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'backend'}
                onClick={() => setActiveTab('backend')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'backend'
                    ? 'bg-[#282A2C] text-white'
                    : 'text-[#9AA0A6] hover:text-[#E3E3E3]'
                }`}
              >
                Backend Code & Data
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings modal"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#9AA0A6] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {activeTab === 'connection' ? (
          <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* OpenRouter Model Routing */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-white">
                      OpenRouter Model Routing
                    </h3>
                    <p className="mt-0.5 text-xs text-[#8E959C]">
                      All AI stages route through OpenRouter. Search any model or type a custom OpenRouter slug.
                    </p>
                  </div>
                  <span className="text-[11px] text-[#8E959C] font-mono tabular-nums">
                    {loadingModels
                      ? 'Loading catalog…'
                      : modelCatalog.length > 0
                      ? `${modelCatalog.length} models loaded`
                      : 'Preset catalog'}
                  </span>
                </div>

                {/* Gateway selector + Server secret status */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#131314] border border-white/[0.07] px-3.5 py-3">
                  <div>
                    <div className="text-xs font-medium text-[#E3E3E3]">
                      OpenRouter AI Gateway
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#8E959C]">
                      {form.aiGateway === 'server'
                        ? hasServerOpenRouterSecret === true
                          ? 'Using server secret OPENROUTER_API_KEY (configured).'
                          : 'Add OPENROUTER_API_KEY in Settings → Secrets to activate.'
                        : 'Routing OpenRouter calls through your Apps Script OPENROUTER_API_KEY Script Property.'}
                    </div>
                  </div>

                  <div
                    role="group"
                    aria-label="OpenRouter AI gateway"
                    className="flex items-center rounded-lg bg-[#1E1F20] p-0.5 border border-white/[0.07]"
                  >
                    {(
                      [
                        { id: 'server', label: 'Server Secret' },
                        { id: 'gas', label: 'Apps Script' },
                      ] as { id: AiGateway; label: string }[]
                    ).map((opt) => {
                      const active = form.aiGateway === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setForm({ ...form, aiGateway: opt.id })}
                          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[#282A2C] text-[#E2B74B]'
                              : 'text-[#8E959C] hover:text-[#E3E3E3]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3.5">
                  <ModelSelector
                    id="set-fast-model"
                    label="Stage 1 — Hook Brainstorming (Fast)"
                    helperText="5 hook angles + selection"
                    value={form.fastModel}
                    presets={MODEL_PRESETS.fast}
                    catalog={modelCatalog}
                    onChange={(modelId) => setForm({ ...form, fastModel: modelId })}
                  />

                  <ModelSelector
                    id="set-premium-model"
                    label="Stage 2 — Script & Copy Writing (Premium)"
                    helperText="Full structured deliverable"
                    value={form.premiumModel}
                    presets={MODEL_PRESETS.premium}
                    catalog={modelCatalog}
                    onChange={(modelId) =>
                      setForm({ ...form, premiumModel: modelId })
                    }
                  />

                  <ModelSelector
                    id="set-critic-model"
                    label="Stage 3 — Brand Critic & Revision"
                    helperText="1–10 audit + auto-revision"
                    value={form.criticModel}
                    presets={MODEL_PRESETS.premium}
                    catalog={modelCatalog}
                    onChange={(modelId) =>
                      setForm({ ...form, criticModel: modelId })
                    }
                  />
                </div>
              </section>

              {/* Ad Creative Media Models (Gemini Image & Video) */}
              <section className="pt-5 border-t border-white/[0.08] space-y-3.5">
                <div>
                  <h3 className="text-sm font-medium text-white">
                    Ad Creative Production Models (Image & Video)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#8E959C]">
                    Default Gemini media models used when turning approved copy into downloadable ad images and video clips.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="set-image-model"
                      className="block text-xs font-medium text-[#C4C7C5] mb-1.5"
                    >
                      Ad Image Model
                    </label>
                    <select
                      id="set-image-model"
                      value={form.imageModel || DEFAULT_IMAGE_MODEL}
                      onChange={(e) =>
                        setForm({ ...form, imageModel: e.target.value })
                      }
                      className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3 py-2.5 text-xs text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                    >
                      {IMAGE_MODEL_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="set-video-model"
                      className="block text-xs font-medium text-[#C4C7C5] mb-1.5"
                    >
                      Ad Video Model
                    </label>
                    <select
                      id="set-video-model"
                      value={form.videoModel || DEFAULT_VIDEO_MODEL}
                      onChange={(e) =>
                        setForm({ ...form, videoModel: e.target.value })
                      }
                      className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3 py-2.5 text-xs text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                    >
                      {VIDEO_MODEL_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </section>

              {/* Google Apps Script Connection */}
              <section className="pt-5 border-t border-white/[0.08] space-y-4">
                <div>
                  <h3 className="text-sm font-medium text-white">
                    Google Apps Script Backend (Sheets & Drive)
                  </h3>
                  <p className="mt-0.5 text-xs text-[#8E959C]">
                    Syncs Brand Brain, Knowledge Base files in Google Drive, and Chat History to Google Sheets.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="set-gas-url"
                    className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                  >
                    GAS Web App URL
                  </label>
                  <input
                    id="set-gas-url"
                    type="url"
                    value={form.gasUrl}
                    onChange={(e) => setForm({ ...form, gasUrl: e.target.value })}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 font-mono text-xs text-[#E3E3E3] placeholder:text-[#6E747B] focus:outline-none focus:border-[#E2B74B]/60"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleTestConnection}
                    className="rounded-full bg-[#282A2C] hover:bg-[#34373A] px-4 py-2 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'test' ? 'Testing…' : 'Test Connection'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleInitWorkspace}
                    className="rounded-full bg-[#282A2C] hover:bg-[#34373A] px-4 py-2 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busyAction === 'init'
                      ? 'Initializing…'
                      : 'Initialize Sheet & Drive'}
                  </button>
                  {form.gasUrl.trim() && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handlePullFromSheets}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#282A2C] hover:bg-[#34373A] px-4 py-2 text-xs font-medium text-[#E2B74B] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>
                        {busyAction === 'sync' ? 'Syncing…' : 'Sync from Sheets'}
                      </span>
                    </button>
                  )}
                </div>
              </section>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-white/[0.08] bg-[#191A1B]">
              <div className="text-xs max-w-[460px]">
                {statusError && <span className="text-[#F28B82]">{statusError}</span>}
                {statusMessage && (
                  <span className="inline-flex items-center gap-1.5 text-[#81C995]">
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>{statusMessage}</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-4 py-2 text-xs font-medium text-[#C4C7C5] hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-[#E2B74B] px-5 py-2 text-xs font-medium text-[#131314] hover:bg-[#F0CA67] transition-colors cursor-pointer"
                >
                  Save Settings
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* 4-Step Deployment Guide */}
              <section>
                <h3 className="text-sm font-medium text-white mb-2.5">
                  Google Apps Script 4-Step Deployment
                </h3>
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#C4C7C5]">
                  <li className="rounded-xl bg-[#131314] border border-white/[0.07] p-3">
                    <span className="font-mono text-[#E2B74B] mr-1.5">01.</span>
                    Open a Google Sheet → <span className="text-white">Extensions → Apps Script</span> and paste <span className="font-mono">Code.gs</span>.
                  </li>
                  <li className="rounded-xl bg-[#131314] border border-white/[0.07] p-3">
                    <span className="font-mono text-[#E2B74B] mr-1.5">02.</span>
                    (Optional) Only if routing AI via Apps Script, add <span className="font-mono">OPENROUTER_API_KEY</span> in <span className="text-white">Script Properties</span>.
                  </li>
                  <li className="rounded-xl bg-[#131314] border border-white/[0.07] p-3">
                    <span className="font-mono text-[#E2B74B] mr-1.5">03.</span>
                    Click <span className="text-white">Deploy → New deployment → Web app</span> (Execute as: Me, Access: Anyone).
                  </li>
                  <li className="rounded-xl bg-[#131314] border border-white/[0.07] p-3">
                    <span className="font-mono text-[#E2B74B] mr-1.5">04.</span>
                    Paste your Web App URL in <span className="text-white">Connection & Models</span>, then click <span className="text-white">Initialize Sheet & Drive</span>.
                  </li>
                </ol>
              </section>

              {/* Code.gs Viewer */}
              <section>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-mono text-xs text-[#C4C7C5]">
                    gas/Code.gs
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadCode}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#282A2C] hover:bg-[#34373A] px-3 py-1.5 text-xs text-[#E3E3E3] transition-colors cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E2B74B] hover:bg-[#F0CA67] px-3 py-1.5 text-xs font-medium text-[#131314] transition-colors cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Copied Code.gs</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Code.gs</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <pre className="max-h-[240px] overflow-auto rounded-xl bg-[#131314] border border-white/[0.08] p-4 font-mono text-[11px] leading-relaxed text-[#C4C7C5]">
                  <code>{gasCodeRaw}</code>
                </pre>
              </section>

              {/* Export / Import JSON */}
              <section className="pt-4 border-t border-white/[0.08]">
                <h3 className="text-sm font-medium text-white mb-1">
                  Export & Import Workspace Data
                </h3>
                <p className="text-xs text-[#8E959C] mb-3">
                  Back up or migrate your Brand Brain, Knowledge Base documents, and full chat history as a single JSON file.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#282A2C] hover:bg-[#34373A] px-4 py-2 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 rounded-full bg-[#282A2C] hover:bg-[#34373A] px-4 py-2 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Import JSON</span>
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportJson}
                      className="sr-only"
                    />
                  </label>
                </div>

                {dataError && (
                  <p className="mt-2.5 text-xs text-[#F28B82]">{dataError}</p>
                )}
                {dataMessage && (
                  <p className="mt-2.5 text-xs text-[#81C995]">{dataMessage}</p>
                )}
              </section>
            </div>

            <div className="flex justify-end px-6 py-3.5 border-t border-white/[0.08] bg-[#191A1B]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-[#282A2C] hover:bg-[#323538] px-5 py-2 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
