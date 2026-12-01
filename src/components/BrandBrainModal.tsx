import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileText,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BRAND_REFERENCE_ASSETS } from '../data/defaultBrand';
import type { BrandBrain, KnowledgeDoc } from '../schemas/brandPilot';
import { chunkText } from '../utils/retrieval';

interface BrandBrainModalProps {
  open: boolean;
  brandBrain: BrandBrain;
  knowledgeDocs: KnowledgeDoc[];
  hasGasBackend: boolean;
  onClose: () => void;
  onSaveBrandBrain: (updated: BrandBrain) => Promise<void>;
  onUploadDoc: (doc: KnowledgeDoc & { base64Content?: string }) => Promise<void>;
  onDeleteDoc: (id: string) => Promise<void>;
}

type ModalTab = 'profile' | 'knowledge';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export const BrandBrainModal: React.FC<BrandBrainModalProps> = ({
  open,
  brandBrain,
  knowledgeDocs,
  hasGasBackend,
  onClose,
  onSaveBrandBrain,
  onUploadDoc,
  onDeleteDoc,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('profile');
  const [form, setForm] = useState<BrandBrain>(brandBrain);
  const [toneInput, setToneInput] = useState('');
  const [neverSayInput, setNeverSayInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Knowledge Base state
  const [kbSearch, setKbSearch] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteBody, setPasteBody] = useState('');
  const [uploading, setUploading] = useState(false);
  const [kbFeedback, setKbFeedback] = useState<string | null>(null);
  const [kbError, setKbError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(brandBrain);
      setSaveMessage(null);
      setSaveError(null);
      setKbFeedback(null);
      setKbError(null);
    }
  }, [open, brandBrain]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredDocs = useMemo(() => {
    const q = kbSearch.trim().toLowerCase();
    if (!q) return knowledgeDocs;
    return knowledgeDocs.filter(
      (doc) =>
        doc.filename.toLowerCase().includes(q) ||
        doc.extractedText.toLowerCase().includes(q)
    );
  }, [knowledgeDocs, kbSearch]);

  if (!open) return null;

  const addTag = (field: 'toneAdjectives' | 'neverSayWords', raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setForm((prev) => {
      if (prev[field].some((v) => v.toLowerCase() === cleaned.toLowerCase())) {
        return prev;
      }
      return { ...prev, [field]: [...prev[field], cleaned] };
    });
    if (field === 'toneAdjectives') setToneInput('');
    else setNeverSayInput('');
  };

  const removeTag = (field: 'toneAdjectives' | 'neverSayWords', idx: number) => {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== idx),
    }));
  };

  const updatePillar = (
    idx: number,
    key: 'name' | 'description',
    val: string
  ) => {
    setForm((prev) => ({
      ...prev,
      contentPillars: prev.contentPillars.map((p, i) =>
        i === idx ? { ...p, [key]: val } : p
      ),
    }));
  };

  const addPillar = () => {
    setForm((prev) => ({
      ...prev,
      contentPillars: [...prev.contentPillars, { name: '', description: '' }],
    }));
  };

  const removePillar = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      contentPillars: prev.contentPillars.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaveMessage(null);

    if (!form.name.trim()) {
      setSaveError('Brand name is required.');
      return;
    }

    const cleanedPillars = form.contentPillars
      .map((p) => ({ name: p.name.trim(), description: p.description.trim() }))
      .filter((p) => p.name.length > 0);

    setSaving(true);
    try {
      await onSaveBrandBrain({
        ...form,
        name: form.name.trim(),
        contentPillars: cleanedPillars,
        updatedAt: new Date().toISOString(),
      });
      setSaveMessage(
        hasGasBackend
          ? 'Saved to Brand Brain and synced to Google Sheets.'
          : 'Saved to local Brand Brain.'
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save Brand Brain.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setKbError(null);
    setKbFeedback(null);
    setUploading(true);

    try {
      const isPlainText =
        file.type === 'text/plain' ||
        file.type === 'text/markdown' ||
        /\.(txt|md)$/i.test(file.name);

      const base64Content = await fileToBase64(file);
      let extractedText = '';

      if (isPlainText) {
        extractedText = await file.text();
      } else if (!hasGasBackend) {
        // Best-effort client preview note for binary PDF/DOCX in local browser mode
        const rawFallback = await file.text().catch(() => '');
        const readableLines = rawFallback
          .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
          .replace(/\s{2,}/g, ' ')
          .trim();
        extractedText =
          readableLines.length > 80
            ? readableLines.slice(0, 8000)
            : `Uploaded file "${file.name}". Connect Google Apps Script (with Drive conversion) or paste the document text directly below for full retrieval.`;
      }

      const newDoc: KnowledgeDoc & { base64Content?: string } = {
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        driveFileId: '',
        filename: file.name,
        mimeType: file.type || 'text/plain',
        extractedText,
        createdAt: new Date().toISOString(),
        base64Content,
      };

      await onUploadDoc(newDoc);
      setKbFeedback(
        hasGasBackend
          ? `Uploaded "${file.name}" to Google Drive and indexed for retrieval.`
          : `Added "${file.name}" to local Knowledge Base.`
      );
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Failed to upload document.');
    } finally {
      setUploading(false);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setKbError(null);
    setKbFeedback(null);

    const title = pasteTitle.trim();
    const body = pasteBody.trim();
    if (!title || !body) {
      setKbError('Enter both a document title and text content to add a note.');
      return;
    }

    setUploading(true);
    try {
      const filename = /\.(txt|md)$/i.test(title) ? title : `${title}.md`;
      await onUploadDoc({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        driveFileId: '',
        filename,
        mimeType: 'text/markdown',
        extractedText: body,
        createdAt: new Date().toISOString(),
      });
      setPasteTitle('');
      setPasteBody('');
      setKbFeedback(`Added "${filename}" to Knowledge Base.`);
    } catch (err) {
      setKbError(err instanceof Error ? err.message : 'Failed to save knowledge note.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="brand-brain-title"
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
              id="brand-brain-title"
              className="text-lg font-medium text-white whitespace-nowrap"
            >
              Brand Brain
            </h2>

            <div role="tablist" aria-label="Brand Brain sections" className="flex items-center gap-1 rounded-lg bg-[#131314]/80 p-0.5">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'profile'}
                onClick={() => setActiveTab('profile')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'profile'
                    ? 'bg-[#282A2C] text-white'
                    : 'text-[#9AA0A6] hover:text-[#E3E3E3]'
                }`}
              >
                Brand Profile
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'knowledge'}
                onClick={() => setActiveTab('knowledge')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'knowledge'
                    ? 'bg-[#282A2C] text-white'
                    : 'text-[#9AA0A6] hover:text-[#E3E3E3]'
                }`}
              >
                Knowledge Base ({knowledgeDocs.length})
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Brand Brain modal"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#9AA0A6] hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {activeTab === 'profile' ? (
          <form onSubmit={handleSave} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <div>
                <label
                  htmlFor="bb-name"
                  className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                >
                  Brand Name
                </label>
                <input
                  id="bb-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="bb-mission"
                    className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                  >
                    Mission
                  </label>
                  <textarea
                    id="bb-mission"
                    rows={3}
                    value={form.mission}
                    onChange={(e) => setForm({ ...form, mission: e.target.value })}
                    className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#E3E3E3] leading-relaxed focus:outline-none focus:border-[#E2B74B]/60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="bb-positioning"
                    className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                  >
                    Positioning Statement
                  </label>
                  <textarea
                    id="bb-positioning"
                    rows={3}
                    value={form.positioningStatement}
                    onChange={(e) =>
                      setForm({ ...form, positioningStatement: e.target.value })
                    }
                    className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#E3E3E3] leading-relaxed focus:outline-none focus:border-[#E2B74B]/60"
                  />
                </div>
              </div>

              {/* Tone Adjectives & Never-Say Words */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label
                    htmlFor="bb-tone-input"
                    className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                  >
                    Tone Adjectives
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      id="bb-tone-input"
                      type="text"
                      value={toneInput}
                      onChange={(e) => setToneInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag('toneAdjectives', toneInput);
                        }
                      }}
                      placeholder="Add adjective and press Enter"
                      className="flex-1 rounded-xl bg-[#131314] border border-white/[0.1] px-3 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:outline-none focus:border-[#E2B74B]/60"
                    />
                    <button
                      type="button"
                      onClick={() => addTag('toneAdjectives', toneInput)}
                      aria-label="Add tone adjective"
                      className="rounded-xl bg-[#282A2C] hover:bg-[#323538] px-3 text-xs text-[#E3E3E3] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {form.toneAdjectives.map((tag, idx) => (
                      <span
                        key={`${tag}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#282A2C] px-2.5 py-1 text-xs text-[#E3E3E3]"
                      >
                        {tag}
                        <button
                          type="button"
                          onClick={() => removeTag('toneAdjectives', idx)}
                          aria-label={`Remove tone adjective ${tag}`}
                          className="text-[#9AA0A6] hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="bb-neversay-input"
                    className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                  >
                    Never-Say Words (Strict Ban)
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      id="bb-neversay-input"
                      type="text"
                      value={neverSayInput}
                      onChange={(e) => setNeverSayInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTag('neverSayWords', neverSayInput);
                        }
                      }}
                      placeholder="Add forbidden word and press Enter"
                      className="flex-1 rounded-xl bg-[#131314] border border-white/[0.1] px-3 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:outline-none focus:border-[#E2B74B]/60"
                    />
                    <button
                      type="button"
                      onClick={() => addTag('neverSayWords', neverSayInput)}
                      aria-label="Add never-say word"
                      className="rounded-xl bg-[#282A2C] hover:bg-[#323538] px-3 text-xs text-[#E3E3E3] cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {form.neverSayWords.map((word, idx) => (
                      <span
                        key={`${word}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D1F21] px-2.5 py-1 text-xs text-[#F2B8B5]"
                      >
                        {word}
                        <button
                          type="button"
                          onClick={() => removeTag('neverSayWords', idx)}
                          aria-label={`Remove never-say word ${word}`}
                          className="text-[#F28B82] hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="bb-audience"
                  className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                >
                  Audience Persona
                </label>
                <textarea
                  id="bb-audience"
                  rows={2}
                  value={form.audiencePersona}
                  onChange={(e) =>
                    setForm({ ...form, audiencePersona: e.target.value })
                  }
                  className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                />
              </div>

              <div>
                <label
                  htmlFor="bb-truth"
                  className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                >
                  Product Truth Sheet (Verified Facts Only)
                </label>
                <textarea
                  id="bb-truth"
                  rows={4}
                  value={form.productTruthSheet}
                  onChange={(e) =>
                    setForm({ ...form, productTruthSheet: e.target.value })
                  }
                  className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#E3E3E3] leading-relaxed focus:outline-none focus:border-[#E2B74B]/60"
                />
              </div>

              {/* Content Pillars */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#9AA0A6]">
                    Content Pillars
                  </span>
                  <button
                    type="button"
                    onClick={addPillar}
                    className="flex items-center gap-1 text-xs text-[#E2B74B] hover:text-[#F0CA67] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add pillar</span>
                  </button>
                </div>
                <div className="space-y-2.5">
                  {form.contentPillars.map((pillar, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-[200px_1fr_auto] gap-2 items-start"
                    >
                      <input
                        type="text"
                        value={pillar.name}
                        onChange={(e) => updatePillar(idx, 'name', e.target.value)}
                        placeholder="Pillar name"
                        aria-label={`Content pillar ${idx + 1} name`}
                        className="rounded-xl bg-[#131314] border border-white/[0.1] px-3 py-2 text-xs text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                      />
                      <input
                        type="text"
                        value={pillar.description}
                        onChange={(e) =>
                          updatePillar(idx, 'description', e.target.value)
                        }
                        placeholder="Angle & focus"
                        aria-label={`Content pillar ${idx + 1} description`}
                        className="rounded-xl bg-[#131314] border border-white/[0.1] px-3 py-2 text-xs text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                      />
                      <button
                        type="button"
                        onClick={() => removePillar(idx)}
                        aria-label={`Remove pillar ${pillar.name || idx + 1}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9AA0A6] hover:bg-white/[0.08] hover:text-[#F28B82] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Visual Style + Reference Assets */}
              <div>
                <label
                  htmlFor="bb-visual"
                  className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                >
                  Visual Style (Colors Hex, Fonts, Editing Vibe)
                </label>
                <textarea
                  id="bb-visual"
                  rows={3}
                  value={form.visualStyle}
                  onChange={(e) =>
                    setForm({ ...form, visualStyle: e.target.value })
                  }
                  className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                />

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BRAND_REFERENCE_ASSETS.map((asset) => (
                    <figure
                      key={asset.id}
                      className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#131314]"
                    >
                      <div className="h-28 w-full overflow-hidden bg-[#18191A] flex items-center justify-center">
                        <img
                          src={asset.src}
                          alt={asset.alt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <figcaption className="px-3 py-2 text-[11px] text-[#9AA0A6]">
                        {asset.label}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="bb-examples"
                  className="block text-xs font-medium text-[#9AA0A6] mb-1.5"
                >
                  Gold-Standard Examples
                </label>
                <textarea
                  id="bb-examples"
                  rows={3}
                  value={form.goldStandardExamples}
                  onChange={(e) =>
                    setForm({ ...form, goldStandardExamples: e.target.value })
                  }
                  className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2.5 text-sm text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-white/[0.08] bg-[#191A1B]">
              <div className="text-xs">
                {saveError && <span className="text-[#F28B82]">{saveError}</span>}
                {saveMessage && (
                  <span className="inline-flex items-center gap-1.5 text-[#81C995]">
                    <Check className="h-3.5 w-3.5" />
                    {saveMessage}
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
                  disabled={saving}
                  className="rounded-full bg-[#E2B74B] px-5 py-2 text-xs font-medium text-[#131314] hover:bg-[#F0CA67] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {saving ? 'Saving…' : 'Save Brand Brain'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {/* Upload & Paste Panel */}
              <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4 pb-5 border-b border-white/[0.08]">
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.16] bg-[#131314]/70 p-5 text-center hover:border-[#E2B74B]/50 transition-colors cursor-pointer">
                  <Upload className="h-5 w-5 text-[#E2B74B]" />
                  <span className="text-xs font-medium text-[#E3E3E3]">
                    {uploading ? 'Uploading…' : 'Upload file'}
                  </span>
                  <span className="text-[11px] text-[#8E959C]">
                    .txt, .md, .pdf, or .docx
                  </span>
                  <input
                    type="file"
                    accept=".txt,.md,.pdf,.docx"
                    disabled={uploading}
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>

                <form onSubmit={handlePasteSubmit} className="space-y-2.5">
                  <input
                    type="text"
                    value={pasteTitle}
                    onChange={(e) => setPasteTitle(e.target.value)}
                    placeholder="Document title (e.g., Q4_Product_Specs.md)"
                    aria-label="Paste document title"
                    className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:outline-none focus:border-[#E2B74B]/60"
                  />
                  <textarea
                    rows={3}
                    value={pasteBody}
                    onChange={(e) => setPasteBody(e.target.value)}
                    placeholder="Or paste verified product specs, FAQs, pricing rules, or campaign briefs directly..."
                    aria-label="Paste knowledge text"
                    className="w-full rounded-xl bg-[#131314] border border-white/[0.1] px-3.5 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:outline-none focus:border-[#E2B74B]/60"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8E959C]">
                      {hasGasBackend
                        ? 'Files save to Google Drive (BrandPilot_KnowledgeBase).'
                        : 'Stored locally in browser preview mode.'}
                    </span>
                    <button
                      type="submit"
                      disabled={uploading}
                      className="rounded-full bg-[#282A2C] hover:bg-[#34373A] px-4 py-1.5 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Add text note
                    </button>
                  </div>
                </form>
              </div>

              {kbError && <p className="text-xs text-[#F28B82]">{kbError}</p>}
              {kbFeedback && <p className="text-xs text-[#81C995]">{kbFeedback}</p>}

              {/* Search & Document List */}
              <div className="space-y-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA0A6]" />
                  <input
                    type="text"
                    value={kbSearch}
                    onChange={(e) => setKbSearch(e.target.value)}
                    placeholder="Search knowledge base documents..."
                    aria-label="Search knowledge base"
                    className="w-full rounded-xl bg-[#131314] border border-white/[0.1] pl-9 pr-3.5 py-2 text-xs text-[#E3E3E3] placeholder:text-[#7A8087] focus:outline-none focus:border-[#E2B74B]/60"
                  />
                </div>

                {filteredDocs.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#8E959C]">
                    No knowledge documents found.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
                    {filteredDocs.map((doc) => {
                      const chunks = chunkText(doc.extractedText).length;
                      return (
                        <li
                          key={doc.id}
                          className="flex items-start justify-between gap-4 py-3.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 shrink-0 text-[#E2B74B]" />
                              <span className="truncate text-sm font-medium text-[#E3E3E3]">
                                {doc.filename}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-[#8E959C] font-mono tabular-nums">
                              {doc.extractedText.length.toLocaleString()} chars · {chunks}{' '}
                              {chunks === 1 ? 'chunk' : 'chunks'}
                              {doc.driveFileId ? ' · Synced to Drive' : ' · Local'}
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-xs text-[#9AA0A6] leading-relaxed">
                              {doc.extractedText}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteDoc(doc.id)}
                            aria-label={`Delete ${doc.filename}`}
                            className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-[#9AA0A6] hover:bg-white/[0.08] hover:text-[#F28B82] transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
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
