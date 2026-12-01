import type { GeneratedMediaAsset } from '../schemas/brandPilot';
import type {
  AdImageAspectRatio,
  AdImageSize,
  AdVideoAspectRatio,
  AdVideoDuration,
  AdVideoResolution,
} from '../utils/mediaPrompts';

export interface GenerateAdImageRequest {
  prompt: string;
  model: string;
  aspectRatio: AdImageAspectRatio;
  imageSize: AdImageSize;
  includeBrandAssets: boolean;
}

export interface GenerateAdVideoRequest {
  prompt: string;
  model: string;
  aspectRatio: AdVideoAspectRatio;
  duration: AdVideoDuration;
  resolution: AdVideoResolution;
  includeBrandAssets: boolean;
  sourceAssetId?: string;
}

export async function generateAdImage(
  req: GenerateAdImageRequest
): Promise<GeneratedMediaAsset> {
  const response = await fetch('/api/media/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  const data = await response
    .json()
    .catch(() => ({ ok: false, error: 'Invalid server response while generating image.' }));

  if (!response.ok || !data.ok || !data.asset) {
    throw new Error(
      data.error || `Ad image generation failed (HTTP ${response.status}).`
    );
  }

  return data.asset as GeneratedMediaAsset;
}

export async function generateAdVideo(
  req: GenerateAdVideoRequest,
  onStatus?: (elapsedSec: number) => void
): Promise<GeneratedMediaAsset> {
  const startRes = await fetch('/api/media/video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });

  const startData = await startRes
    .json()
    .catch(() => ({ ok: false, error: 'Invalid server response starting video job.' }));

  if (!startRes.ok || !startData.ok || !startData.jobId) {
    throw new Error(
      startData.error || `Failed to start video generation (HTTP ${startRes.status}).`
    );
  }

  const jobId = String(startData.jobId);
  const startedAt = Date.now();
  const maxWaitMs = 6 * 60 * 1000;

  while (Date.now() - startedAt < maxWaitMs) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    onStatus?.(Math.round((Date.now() - startedAt) / 1000));

    const pollRes = await fetch(`/api/media/jobs/${encodeURIComponent(jobId)}`);
    const pollData = await pollRes
      .json()
      .catch(() => ({ ok: false, error: 'Invalid job poll response.' }));

    if (!pollRes.ok || !pollData.ok) {
      throw new Error(
        pollData.error || `Video generation status check failed (HTTP ${pollRes.status}).`
      );
    }

    if (pollData.status === 'completed' && pollData.asset) {
      return pollData.asset as GeneratedMediaAsset;
    }
    if (pollData.status === 'failed') {
      throw new Error(pollData.error || 'Video generation failed.');
    }
  }

  throw new Error('Video generation timed out after 6 minutes. Please retry with a shorter clip.');
}
