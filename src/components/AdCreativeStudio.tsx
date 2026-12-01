import React, { useMemo, useState } from 'react';
import {
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { IMAGE_MODEL_OPTIONS, VIDEO_MODEL_OPTIONS } from '../data/defaultBrand';
import type {
  AppSettings,
  BrandBrain,
  ContentType,
  Deliverable,
  GeneratedMediaAsset,
} from '../schemas/brandPilot';
import { generateAdImage, generateAdVideo } from '../services/mediaService';
import {
  buildAdImagePrompt,
  buildAdVideoPrompt,
  defaultAspectForContentType,
  type AdImageAspectRatio,
  type AdImageSize,
  type AdVideoAspectRatio,
  type AdVideoDuration,
  type AdVideoResolution,
} from '../utils/mediaPrompts';

interface AdCreativeStudioProps {
  deliverable: Deliverable;
  contentType: ContentType;
  brandBrain: BrandBrain;
  settings: AppSettings;
  mediaAssets: GeneratedMediaAsset[];
  onAddMediaAsset: (asset: GeneratedMediaAsset) => void;
  onRemoveMediaAsset: (assetId: string) => void;
}

const IMAGE_RATIOS: { id: AdImageAspectRatio; label: string }[] = [
  { id: '1:1', label: '1:1 Feed' },
  { id: '3:4', label: '3:4 Portrait' },
  { id: '9:16', label: '9:16 Story / Reel' },
  { id: '16:9', label: '16:9 Banner' },
];

const VIDEO_RATIOS: { id: AdVideoAspectRatio; label: string }[] = [
  { id: '9:16', label: '9:16 Reel' },
  { id: '16:9', label: '16:9 Wide' },
];

const VIDEO_DURATIONS: AdVideoDuration[] = ['5s', '8s', '10s'];
const VIDEO_RESOLUTIONS: AdVideoResolution[] = ['720p', '1080p'];

export const AdCreativeStudio: React.FC<AdCreativeStudioProps> = ({
  deliverable,
  contentType,
  brandBrain,
  settings,
  mediaAssets,
  onAddMediaAsset,
  onRemoveMediaAsset,
}) => {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [imageAspect, setImageAspect] = useState<AdImageAspectRatio>(
    () => defaultAspectForContentType(contentType, 'image') as AdImageAspectRatio
  );
  const [imageSize, setImageSize] = useState<AdImageSize>('1K');
  const [imageModel, setImageModel] = useState<string>(
    settings.imageModel || 'google/gemini-nano-banana-2.1'
  );
  const [videoModel, setVideoModel] = useState<string>(
    settings.videoModel || 'google/gemini-omni-1.2-flash'
  );
  const [videoAspect, setVideoAspect] = useState<AdVideoAspectRatio>(
    () => defaultAspectForContentType(contentType, 'video') as AdVideoAspectRatio
  );
  const [videoDuration, setVideoDuration] = useState<AdVideoDuration>('5s');
  const [videoResolution, setVideoResolution] = useState<AdVideoResolution>('720p');
  const [includeBrandAssets, setIncludeBrandAssets] = useState(true);
  const [customNotes, setCustomNotes] = useState('');

  const [busyKind, setBusyKind] = useState<'image' | 'video' | null>(null);
  const [busyDetail, setBusyDetail] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const compiledImagePrompt = useMemo(
    () =>
      buildAdImagePrompt({
        deliverable,
        brandBrain,
        contentType,
        aspectRatio: imageAspect,
        includeBrandAssets,
        customNotes,
      }),
    [deliverable, brandBrain, contentType, imageAspect, includeBrandAssets, customNotes]
  );

  const handleGenerateImage = async () => {
    if (busyKind) return;
    setError(null);
    setBusyKind('image');
    setBusyDetail(`Rendering ${imageAspect} ad image (${imageModel})…`);
    try {
      const asset = await generateAdImage({
        prompt: compiledImagePrompt,
        model: imageModel,
        aspectRatio: imageAspect,
        imageSize,
        includeBrandAssets,
      });
      onAddMediaAsset(asset);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Ad image generation failed.'
      );
    } finally {
      setBusyKind(null);
      setBusyDetail('');
    }
  };

  const handleGenerateVideo = async (sourceImageAsset?: GeneratedMediaAsset) => {
    if (busyKind) return;
    setError(null);
    setBusyKind('video');

    const chosenAspect: AdVideoAspectRatio =
      sourceImageAsset && sourceImageAsset.aspectRatio === '16:9'
        ? '16:9'
        : sourceImageAsset && sourceImageAsset.aspectRatio === '9:16'
        ? '9:16'
        : videoAspect;

    const prompt = buildAdVideoPrompt({
      deliverable,
      brandBrain,
      contentType,
      aspectRatio: chosenAspect,
      duration: videoDuration,
      includeBrandAssets,
      animateFromImage: Boolean(sourceImageAsset),
      customNotes,
    });

    const activeVideoModel = videoModel || settings.videoModel || 'google/gemini-omni-1.2-flash';
    const baseLabel = sourceImageAsset
      ? `Animating ad creative into ${videoDuration} ${chosenAspect} video (${activeVideoModel})`
      : `Generating ${videoDuration} ${chosenAspect} video ad (${activeVideoModel})`;
    setBusyDetail(`${baseLabel}…`);

    try {
      const asset = await generateAdVideo(
        {
          prompt,
          model: activeVideoModel,
          aspectRatio: chosenAspect,
          duration: videoDuration,
          resolution: videoResolution,
          includeBrandAssets,
          sourceAssetId: sourceImageAsset?.id,
        },
        (elapsed) => {
          setBusyDetail(`${baseLabel} · ${elapsed}s`);
        }
      );
      onAddMediaAsset(asset);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Ad video generation failed.'
      );
    } finally {
      setBusyKind(null);
      setBusyDetail('');
    }
  };

  return (
    <section
      aria-label="Produce Ad Creative"
      className="px-6 py-4 border-b border-white/[0.07] bg-[#1B1C1E]/60"
    >
      {/* Clean Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xs font-medium text-[#E3E3E3]">
            Produce Ad Creative
          </h3>
          <p className="mt-0.5 text-[11px] text-[#8E959C]">
            Send this approved copy & visual direction to Image or Video models.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyKind !== null}
            onClick={handleGenerateImage}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E2B74B] hover:bg-[#F0CA67] px-3.5 py-1.5 text-xs font-medium text-[#131314] transition-colors cursor-pointer disabled:opacity-50"
          >
            {busyKind === 'image' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImageIcon className="h-3.5 w-3.5" />
            )}
            <span>Generate Ad Image</span>
          </button>

          <button
            type="button"
            disabled={busyKind !== null}
            onClick={() => handleGenerateVideo()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#282A2C] hover:bg-[#34373A] border border-white/[0.1] px-3.5 py-1.5 text-xs font-medium text-[#E3E3E3] transition-colors cursor-pointer disabled:opacity-50"
          >
            {busyKind === 'video' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E2B74B]" />
            ) : (
              <Film className="h-3.5 w-3.5 text-[#E2B74B]" />
            )}
            <span>Generate Ad Video</span>
          </button>

          <button
            type="button"
            onClick={() => setOptionsOpen((v) => !v)}
            aria-expanded={optionsOpen}
            aria-label="Creative production options"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors cursor-pointer ${
              optionsOpen
                ? 'bg-[#282A2C] text-white'
                : 'text-[#9AA0A6] hover:bg-white/[0.06] hover:text-[#E3E3E3]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Options</span>
          </button>
        </div>
      </div>

      {/* Collapsible Production Controls */}
      {optionsOpen && (
        <div className="mt-4 rounded-xl bg-[#131314] border border-white/[0.07] p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Image Controls */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-medium text-[#9AA0A6]">
                Static Ad Image Settings
              </div>
              <div className="flex flex-wrap gap-1.5">
                {IMAGE_RATIOS.map((ratio) => (
                  <button
                    key={ratio.id}
                    type="button"
                    aria-pressed={imageAspect === ratio.id}
                    onClick={() => setImageAspect(ratio.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                      imageAspect === ratio.id
                        ? 'bg-[#282A2C] text-[#E2B74B]'
                        : 'bg-[#1E1F20] text-[#9AA0A6] hover:text-[#E3E3E3]'
                    }`}
                  >
                    {ratio.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Image generation model"
                  value={imageModel}
                  onChange={(e) => setImageModel(e.target.value)}
                  className="flex-1 rounded-lg bg-[#1E1F20] border border-white/[0.08] px-2.5 py-1.5 text-xs text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
                >
                  {IMAGE_MODEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {(imageModel.includes('nano-banana-2.1') ||
                  imageModel.includes('3-pro-image')) && (
                  <div className="flex items-center rounded-lg bg-[#1E1F20] p-0.5 border border-white/[0.08]">
                    {(['1K', '2K'] as AdImageSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        aria-pressed={imageSize === sz}
                        onClick={() => setImageSize(sz)}
                        className={`rounded-md px-2 py-1 text-[11px] font-mono cursor-pointer ${
                          imageSize === sz
                            ? 'bg-[#282A2C] text-[#E2B74B]'
                            : 'text-[#8E959C] hover:text-[#E3E3E3]'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Video Controls */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-medium text-[#9AA0A6]">
                Video Ad Settings
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {VIDEO_RATIOS.map((ratio) => (
                  <button
                    key={ratio.id}
                    type="button"
                    aria-pressed={videoAspect === ratio.id}
                    onClick={() => setVideoAspect(ratio.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                      videoAspect === ratio.id
                        ? 'bg-[#282A2C] text-[#E2B74B]'
                        : 'bg-[#1E1F20] text-[#9AA0A6] hover:text-[#E3E3E3]'
                    }`}
                  >
                    {ratio.label}
                  </button>
                ))}
                <span className="text-[#565B61] text-xs px-0.5">·</span>
                {VIDEO_DURATIONS.map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    aria-pressed={videoDuration === dur}
                    onClick={() => setVideoDuration(dur)}
                    className={`rounded-lg px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                      videoDuration === dur
                        ? 'bg-[#282A2C] text-[#E2B74B]'
                        : 'bg-[#1E1F20] text-[#9AA0A6] hover:text-[#E3E3E3]'
                    }`}
                  >
                    {dur}
                  </button>
                ))}
                <span className="text-[#565B61] text-xs px-0.5">·</span>
                {VIDEO_RESOLUTIONS.map((resOpt) => (
                  <button
                    key={resOpt}
                    type="button"
                    aria-pressed={videoResolution === resOpt}
                    onClick={() => setVideoResolution(resOpt)}
                    className={`rounded-lg px-2 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                      videoResolution === resOpt
                        ? 'bg-[#282A2C] text-[#E2B74B]'
                        : 'bg-[#1E1F20] text-[#9AA0A6] hover:text-[#E3E3E3]'
                    }`}
                  >
                    {resOpt}
                  </button>
                ))}
              </div>

              <select
                aria-label="Video generation model"
                value={videoModel}
                onChange={(e) => setVideoModel(e.target.value)}
                className="w-full rounded-lg bg-[#1E1F20] border border-white/[0.08] px-2.5 py-1.5 text-xs text-[#E3E3E3] focus:outline-none focus:border-[#E2B74B]/60"
              >
                {VIDEO_MODEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 text-xs text-[#C4C7C5] pt-0.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeBrandAssets}
                  onChange={(e) => setIncludeBrandAssets(e.target.checked)}
                  className="accent-[#E2B74B] h-3.5 w-3.5 rounded"
                />
                <span>Attach RFE logo & jobsite equipment reference photos</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#8E959C] mb-1">
              Optional visual notes (e.g., “golden hour jobsite”, “tight shot on dual gauges”)
            </label>
            <input
              type="text"
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="Leave blank to use the Brand Brain & Visual Direction automatically..."
              className="w-full rounded-lg bg-[#1E1F20] border border-white/[0.08] px-3 py-2 text-xs text-[#E3E3E3] placeholder:text-[#6E747B] focus:outline-none focus:border-[#E2B74B]/60"
            />
          </div>
        </div>
      )}

      {/* Live Generation Status */}
      {busyKind && (
        <div
          role="status"
          aria-live="polite"
          className="mt-3 flex items-center gap-2.5 rounded-xl bg-[#131314] border border-[#E2B74B]/25 px-3.5 py-2.5 text-xs text-[#E3E3E3]"
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#E2B74B]" />
          <span className="truncate">{busyDetail}</span>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="mt-3 rounded-xl bg-[#261B1C] border border-[#F28B82]/25 px-3.5 py-2.5 text-xs text-[#F2B8B5]"
        >
          {error}
        </div>
      )}

      {/* Generated Ad Media Gallery */}
      {mediaAssets.length > 0 && (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 items-start gap-3.5">
          {mediaAssets.map((asset) => (
            <div
              key={asset.id}
              className="rounded-xl bg-[#131314] border border-white/[0.08] overflow-hidden flex flex-col"
            >
              <div className="relative bg-black/50 flex items-center justify-center max-h-[360px] overflow-hidden">
                {asset.kind === 'image' ? (
                  <img
                    src={asset.url}
                    alt={`Generated ${brandBrain.name} ad creative`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full max-h-[360px] object-contain"
                  />
                ) : (
                  <video
                    src={asset.url}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-[360px] bg-black"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-t border-white/[0.07]">
                <div className="min-w-0 font-mono text-[10px] text-[#8E959C] truncate">
                  {asset.kind === 'image' ? 'Image' : 'Video'} · {asset.aspectRatio}
                  {asset.duration ? ` · ${asset.duration}` : ''}
                  {asset.resolution ? ` · ${asset.resolution}` : ''}
                </div>

                <div className="flex items-center gap-1.5">
                  {asset.kind === 'image' && (
                    <button
                      type="button"
                      disabled={busyKind !== null}
                      onClick={() => handleGenerateVideo(asset)}
                      title="Animate this static ad into a motion video ad"
                      className="inline-flex items-center gap-1 rounded-md bg-[#282A2C] hover:bg-[#34373A] px-2 py-1 text-[11px] text-[#E2B74B] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Animate</span>
                    </button>
                  )}

                  <a
                    href={`${asset.url}?download=1`}
                    download={asset.id}
                    aria-label={`Download generated ${asset.kind}`}
                    className="inline-flex items-center gap-1 rounded-md bg-[#282A2C] hover:bg-[#34373A] px-2 py-1 text-[11px] text-[#E3E3E3] transition-colors"
                  >
                    <Download className="h-3 w-3" />
                    <span>Download</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onRemoveMediaAsset(asset.id)}
                    aria-label={`Remove generated ${asset.kind}`}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#7A8087] hover:bg-white/[0.08] hover:text-[#F28B82] transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
