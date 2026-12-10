import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Request } from 'express';
import jpegJs from 'jpeg-js';
import { loadSupabaseServerConfig } from '../config/supabaseServer.ts';

const PUBLIC_TOKEN_RE = /^[a-zA-Z0-9_-]{12,128}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_OR_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;
const CACHE_VERSION_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const COVER_STORAGE_PATH_RE =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/cover\/[a-zA-Z0-9_.-]{8,128}\.(jpg|jpeg|png|webp|gif)$/i;
const EVENT_MEDIA_STORAGE_PATH_RE =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(cover|carousel|background|story)\/[a-zA-Z0-9_.-]{8,128}\.(jpg|jpeg|png|webp|gif)$/i;
const HOST_HEADER_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

export const EVENT_MEDIA_BUCKET = 'event-media';
export const EVENT_COVERS_PUBLIC_BUCKET = 'event-covers';
export const DEFAULT_EVENT_COVER_OG_PATH = '/default-event-cover.jpg';
export const DEFAULT_EVENT_COVER_OG_WIDTH = 1200;
export const DEFAULT_EVENT_COVER_OG_HEIGHT = 630;
export const MIN_WHATSAPP_OG_WIDTH = 1200;
export const MIN_WHATSAPP_OG_HEIGHT = 630;

const APP_LOGO_PATH_RE = /\/(?:icon\.svg|apple-touch-icon\.png|pwa-\d+x\d+\.png|pwa-maskable-\d+x\d+\.png)(?:$|\?)/i;
const SOCIAL_CRAWLER_UA_RE =
  /WhatsApp|facebookexternalhit|Facebot|facebookcatalog|Meta-ExternalAgent|Meta-ExternalFetcher|Twitterbot|TelegramBot|Slackbot|Discordbot|LinkedInBot|Applebot|Pinterest|Snapchat|Signal|Viber|Line|Instagram/i;

export function isSocialCrawlerUserAgent(userAgent?: string): boolean {
  return Boolean(userAgent && SOCIAL_CRAWLER_UA_RE.test(userAgent));
}

export function inferImageMimeType(url: string): string {
  try {
    const pathname = new URL(url, 'https://example.com').pathname.toLowerCase();
    if (pathname.endsWith('.png')) return 'image/png';
    if (pathname.endsWith('.webp')) return 'image/webp';
    if (pathname.endsWith('.gif')) return 'image/gif';
  } catch {
    // Repli par défaut sur image/jpeg
  }
  return 'image/jpeg';
}

export interface InvitationOgMetadata {
  title: string;
  description: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
  pageUrl: string;
  redirectUrl: string;
  siteName: string;
}

export function isValidPublicTokenFormat(token: string): boolean {
  return PUBLIC_TOKEN_RE.test(token.trim());
}

export function isValidInvitationOrEventLookupId(rawId: string): boolean {
  const clean = rawId.trim();
  return PUBLIC_TOKEN_RE.test(clean) || UUID_RE.test(clean) || SLUG_OR_ID_RE.test(clean);
}

export function sanitizeCacheVersionParam(rawVersion: unknown): string {
  if (typeof rawVersion !== 'string') return '';
  const clean = rawVersion.trim();
  return CACHE_VERSION_RE.test(clean) ? clean : '';
}

export function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function rewriteDevPreviewOrigin(rawOrigin: string): string {
  const clean = rawOrigin.trim().replace(/\/+$/, '');
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.hostname.startsWith('ais-dev-')) {
      return `${parsed.protocol}//${parsed.host.replace(/^ais-dev-/, 'ais-pre-')}`;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return clean;
  }
}

export function resolvePublicOrigin(req: Request): string {
  const configuredAppUrl = (process.env.APP_URL ?? '').trim();
  if (configuredAppUrl) {
    try {
      const parsed = new URL(configuredAppUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return rewriteDevPreviewOrigin(`${parsed.protocol}//${parsed.host}`);
      }
    } catch {
      // Ignore malformed APP_URL and fall back to request headers.
    }
  }

  const forwardedProto = String(req.headers['x-forwarded-proto'] ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = forwardedProto === 'https' || forwardedProto === 'http'
    ? forwardedProto
    : req.protocol === 'https'
      ? 'https'
      : 'http';

  const forwardedHost = String(req.headers['x-forwarded-host'] ?? '')
    .split(',')[0]
    .trim();
  const rawHost = forwardedHost || String(req.get('host') ?? '').trim();
  if (rawHost && HOST_HEADER_RE.test(rawHost)) {
    return rewriteDevPreviewOrigin(`${proto}://${rawHost}`);
  }

  return 'http://localhost:3000';
}

function appendVersionQueryIfPublicUrl(rawUrl: string, version: string): string {
  const cleanVersion = sanitizeCacheVersionParam(version);
  if (!cleanVersion || !rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    // Ne jamais modifier une URL signée Supabase (?token=...) pour ne pas invalider sa signature JWT.
    if (parsed.pathname.includes('/storage/v1/object/sign/') || parsed.searchParams.has('token')) {
      return rawUrl;
    }
    if (!parsed.searchParams.has('v')) {
      parsed.searchParams.set('v', cleanVersion);
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function appendVersionToPageUrl(baseUrl: string, versionParam?: string): string {
  const cleanVersion = sanitizeCacheVersionParam(versionParam);
  if (!cleanVersion) return baseUrl;
  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}v=${encodeURIComponent(cleanVersion)}`;
}

export function buildWhatsappCroppedOgImageUrl(
  origin: string,
  params: {
    token?: string;
    slug?: string;
    eventId?: string;
    versionParam?: string;
  },
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const search = new URLSearchParams();
  search.set('mode', 'image');
  if (params.token?.trim()) {
    search.set('token', params.token.trim());
  } else if (params.slug?.trim()) {
    search.set('slug', params.slug.trim());
  } else if (params.eventId?.trim()) {
    search.set('event_id', params.eventId.trim());
  }
  const cleanVersion = sanitizeCacheVersionParam(params.versionParam);
  if (cleanVersion) {
    search.set('v', cleanVersion);
  }
  return `${cleanOrigin}/api/og?${search.toString()}`;
}

const MAX_REMOTE_COVER_BYTES = 12 * 1024 * 1024;

function computeLandscapeBannerCropRect(
  srcWidth: number,
  srcHeight: number,
): { left: number; top: number; width: number; height: number } {
  const aspectRatio = srcWidth / Math.max(1, srcHeight);
  // Pour les photos verticales ou carrées, on cadre sur le tiers supérieur/central
  // afin de préserver les visages et les têtes sans jamais couper le haut du portrait.
  if (aspectRatio < 1.35) {
    const cropWidth = srcWidth;
    const cropHeight = Math.min(
      srcHeight,
      Math.max(1, Math.round((srcWidth * MIN_WHATSAPP_OG_HEIGHT) / MIN_WHATSAPP_OG_WIDTH)),
    );
    const slack = Math.max(0, srcHeight - cropHeight);
    const topRatio = aspectRatio < 0.72 ? 0.14 : aspectRatio < 1.05 ? 0.15 : 0.22;
    const cropTop = Math.min(slack, Math.max(0, Math.round(slack * topRatio)));
    return { left: 0, top: cropTop, width: cropWidth, height: cropHeight };
  }

  // Photo déjà paysage : centrage horizontal exact vers le ratio 1200:630
  const cropHeight = srcHeight;
  const cropWidth = Math.min(
    srcWidth,
    Math.max(1, Math.round((srcHeight * MIN_WHATSAPP_OG_WIDTH) / MIN_WHATSAPP_OG_HEIGHT)),
  );
  const cropLeft = Math.max(0, Math.round((srcWidth - cropWidth) / 2));
  return { left: cropLeft, top: 0, width: cropWidth, height: cropHeight };
}

function cropJpegBufferPureJs(inputBuffer: Buffer): Buffer {
  const decoded = jpegJs.decode(inputBuffer, { useTArray: true, formatAsRGBA: true });
  const srcW = decoded.width;
  const srcH = decoded.height;
  if (!srcW || !srcH) {
    throw new Error('Dimensions JPEG invalides');
  }

  const crop = computeLandscapeBannerCropRect(srcW, srcH);
  const dstW = MIN_WHATSAPP_OG_WIDTH;
  const dstH = MIN_WHATSAPP_OG_HEIGHT;
  const dstRgba = new Uint8Array(dstW * dstH * 4);
  const srcData = decoded.data;

  for (let y = 0; y < dstH; y++) {
    const sy = crop.top + ((y + 0.5) * crop.height) / dstH - 0.5;
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(sy)));
    const y1 = Math.max(0, Math.min(srcH - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, sy - y0));

    for (let x = 0; x < dstW; x++) {
      const sx = crop.left + ((x + 0.5) * crop.width) / dstW - 0.5;
      const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(sx)));
      const x1 = Math.max(0, Math.min(srcW - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, sx - x0));

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const outIdx = (y * dstW + x) * 4;
      dstRgba[outIdx] = Math.round(
        srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11,
      );
      dstRgba[outIdx + 1] = Math.round(
        srcData[i00 + 1] * w00 +
          srcData[i10 + 1] * w10 +
          srcData[i01 + 1] * w01 +
          srcData[i11 + 1] * w11,
      );
      dstRgba[outIdx + 2] = Math.round(
        srcData[i00 + 2] * w00 +
          srcData[i10 + 2] * w10 +
          srcData[i01 + 2] * w01 +
          srcData[i11 + 2] * w11,
      );
      dstRgba[outIdx + 3] = 255;
    }
  }

  const encoded = jpegJs.encode({ data: dstRgba, width: dstW, height: dstH }, 84);
  return Buffer.from(encoded.data);
}

export async function cropCoverImageToWhatsAppBanner(
  inputBuffer: Buffer,
): Promise<Buffer> {
  try {
    const { default: sharp } = await import('sharp');
    const orientedBuffer = await sharp(inputBuffer, { failOn: 'none' })
      .rotate()
      .toBuffer();
    const meta = await sharp(orientedBuffer, { failOn: 'none' }).metadata();
    const srcWidth = meta.width ?? 0;
    const srcHeight = meta.height ?? 0;

    if (srcWidth > 0 && srcHeight > 0) {
      const crop = computeLandscapeBannerCropRect(srcWidth, srcHeight);
      return await sharp(orientedBuffer, { failOn: 'none' })
        .extract(crop)
        .resize(MIN_WHATSAPP_OG_WIDTH, MIN_WHATSAPP_OG_HEIGHT, { fit: 'fill' })
        .jpeg({
          quality: 84,
          mozjpeg: true,
          progressive: true,
        })
        .toBuffer();
    }

    return await sharp(orientedBuffer, { failOn: 'none' })
      .resize({
        width: MIN_WHATSAPP_OG_WIDTH,
        height: MIN_WHATSAPP_OG_HEIGHT,
        fit: 'cover',
        position: 'top',
        withoutEnlargement: false,
      })
      .jpeg({
        quality: 84,
        mozjpeg: true,
        progressive: true,
      })
      .toBuffer();
  } catch {
    return cropJpegBufferPureJs(inputBuffer);
  }
}

function isSafePublicHttpsFetchUrl(rawUrl: string, supabaseBaseUrl?: string): boolean {
  const cleanUrl = rawUrl.trim();
  if (isAllowedDirectCoverUrl(rawUrl as unknown, supabaseBaseUrl)) return true;
  if (!cleanUrl.startsWith('https://') || APP_LOGO_PATH_RE.test(cleanUrl)) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '::1' ||
      /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function buildSupabaseRenderTransformCandidate(sourceUrl: string): string {
  try {
    const parsed = new URL(sourceUrl);
    const marker = '/storage/v1/object/public/';
    if (!parsed.pathname.includes(marker)) return '';
    const renderPath = parsed.pathname.replace(marker, '/storage/v1/render/image/public/');
    const target = new URL(`${parsed.origin}${renderPath}`);
    target.searchParams.set('width', String(MIN_WHATSAPP_OG_WIDTH));
    target.searchParams.set('height', String(MIN_WHATSAPP_OG_HEIGHT));
    target.searchParams.set('resize', 'cover');
    return target.toString();
  } catch {
    return '';
  }
}

export async function fetchAndCropCoverImageToBanner(
  sourceUrl: string,
): Promise<Buffer | null> {
  const supaConfig = loadSupabaseServerConfig();
  if (!isSafePublicHttpsFetchUrl(sourceUrl, supaConfig?.url)) {
    return null;
  }

  try {
    const response = await fetch(sourceUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
      headers: {
        Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
      },
    });
    if (response.ok) {
      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      const declaredLength = Number(response.headers.get('content-length') ?? '0');
      if (
        (!contentType || contentType.startsWith('image/')) &&
        (!Number.isFinite(declaredLength) || declaredLength <= MAX_REMOTE_COVER_BYTES)
      ) {
        const arrayBuf = await response.arrayBuffer();
        if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= MAX_REMOTE_COVER_BYTES) {
          try {
            return await cropCoverImageToWhatsAppBanner(Buffer.from(arrayBuf));
          } catch {
            // Poursuit vers la transformation Supabase si disponible (ex. PNG sans sharp)
          }
        }
      }
    }
  } catch {
    // Poursuit vers le repli transformation Supabase ci-dessous
  }

  const supaRenderUrl = buildSupabaseRenderTransformCandidate(sourceUrl);
  if (supaRenderUrl) {
    try {
      const renderRes = await fetch(supaRenderUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(5000),
        headers: { Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8' },
      });
      if (renderRes.ok) {
        const ct = (renderRes.headers.get('content-type') ?? '').toLowerCase();
        if (!ct || ct.startsWith('image/')) {
          const buf = await renderRes.arrayBuffer();
          if (buf.byteLength > 0 && buf.byteLength <= MAX_REMOTE_COVER_BYTES) {
            return Buffer.from(buf);
          }
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

function sanitizeLegacyCloudinaryOgUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://res.cloudinary.com/')) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') {
      return '';
    }
    const marker = '/image/upload/';
    if (trimmed.includes(marker)) {
      const idx = trimmed.indexOf(marker);
      const prefix = trimmed.slice(0, idx + marker.length);
      const suffix = trimmed.slice(idx + marker.length);
      if (!suffix.includes('f_auto') || !suffix.includes('q_auto')) {
        return `${prefix}f_auto,q_auto,w_1200,h_630,c_fill,g_auto/${suffix}`;
      }
    }
    return trimmed;
  } catch {
    return '';
  }
}

function isValidSupabaseCoverSignedUrl(
  rawUrl: unknown,
  coverPath: string,
  supabaseBaseUrl: string,
): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const candidate = new URL(trimmed);
    const supa = new URL(supabaseBaseUrl);
    if (candidate.protocol !== 'https:' || candidate.hostname !== supa.hostname) {
      return false;
    }
    if (coverPath) {
      const expectedPrefix = `/storage/v1/object/sign/${EVENT_MEDIA_BUCKET}/${coverPath}`;
      if (candidate.pathname.startsWith(expectedPrefix)) {
        return true;
      }
    }
    return candidate.pathname.startsWith('/storage/v1/object/');
  } catch {
    return false;
  }
}

export function isAllowedDirectCoverUrl(rawUrl: unknown, supabaseBaseUrl?: string): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://')) return false;
  if (APP_LOGO_PATH_RE.test(trimmed)) return false;

  try {
    const candidate = new URL(trimmed);
    if (candidate.protocol !== 'https:') return false;

    if (candidate.hostname.toLowerCase() === 'res.cloudinary.com') {
      return true;
    }

    const isSupabaseStoragePath =
      candidate.pathname.startsWith('/storage/v1/object/') ||
      candidate.pathname.startsWith('/storage/v1/render/image/');

    if (supabaseBaseUrl) {
      const supa = new URL(supabaseBaseUrl);
      if (
        candidate.hostname.toLowerCase() === supa.hostname.toLowerCase() &&
        isSupabaseStoragePath
      ) {
        return true;
      }
    } else if (
      candidate.hostname.toLowerCase().endsWith('.supabase.co') &&
      isSupabaseStoragePath
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export function resolveDefaultCoverOgUrl(origin: string, versionParam?: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const baseUrl = `${cleanOrigin}${DEFAULT_EVENT_COVER_OG_PATH}`;
  return appendVersionToPageUrl(baseUrl, versionParam);
}

function extractCoverCacheVersion(
  ev: Record<string, unknown>,
  invCfg: Record<string, unknown>,
  explicitVersion?: string,
): string {
  const candidates = [
    explicitVersion,
    invCfg.coverVersion,
    ev.cover_version,
    ev.updated_at,
  ];
  for (const cand of candidates) {
    if (typeof cand === 'string' && cand.trim()) {
      const normalized = cand
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 32);
      if (normalized) return normalized;
    }
  }
  return '';
}

async function verifyPublicStorageObjectExists(publicUrl: string): Promise<boolean> {
  try {
    const res = await fetch(publicUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return false;
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    return !ct || ct.startsWith('image/');
  } catch {
    return false;
  }
}

async function resolveStorageOrCloudinaryCandidate(input: {
  rawCandidate: unknown;
  eventId: string;
  supaConfig: ReturnType<typeof loadSupabaseServerConfig>;
  coverVersion: string;
  allowPublicCoverBucketProbe?: boolean;
}): Promise<string> {
  const { rawCandidate, eventId, supaConfig, coverVersion, allowPublicCoverBucketProbe } = input;
  const trimmed = typeof rawCandidate === 'string' ? rawCandidate.trim() : '';
  if (!trimmed) return '';

  if (isAllowedDirectCoverUrl(rawCandidate, supaConfig?.url)) {
    const optimizedCloudinary = sanitizeLegacyCloudinaryOgUrl(trimmed);
    return appendVersionQueryIfPublicUrl(optimizedCloudinary || trimmed, coverVersion);
  }

  const cloudinaryUrl = sanitizeLegacyCloudinaryOgUrl(trimmed);
  if (cloudinaryUrl) {
    return appendVersionQueryIfPublicUrl(cloudinaryUrl, coverVersion);
  }

  const mediaMatch = trimmed.match(EVENT_MEDIA_STORAGE_PATH_RE);
  if (
    !mediaMatch ||
    (UUID_RE.test(eventId) && mediaMatch[1].toLowerCase() !== eventId.toLowerCase()) ||
    !supaConfig
  ) {
    return '';
  }

  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const serverKey = serviceKey || supaConfig.publishableKey;
  const signedTtlSeconds = serviceKey ? 60 * 60 * 24 * 7 : 3600;
  const supabaseClient = createClient(supaConfig.url, serverKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (allowPublicCoverBucketProbe && COVER_STORAGE_PATH_RE.test(trimmed)) {
    const { data: pubData } = supabaseClient.storage
      .from(EVENT_COVERS_PUBLIC_BUCKET)
      .getPublicUrl(trimmed);
    const candidatePubUrl = appendVersionQueryIfPublicUrl(pubData?.publicUrl ?? '', coverVersion);
    if (
      candidatePubUrl &&
      isAllowedDirectCoverUrl(candidatePubUrl, supaConfig.url) &&
      (await verifyPublicStorageObjectExists(candidatePubUrl))
    ) {
      return candidatePubUrl;
    }
  }

  try {
    const { data, error } = await supabaseClient.storage
      .from(EVENT_MEDIA_BUCKET)
      .createSignedUrl(trimmed, signedTtlSeconds);
    if (
      !error &&
      data?.signedUrl &&
      isValidSupabaseCoverSignedUrl(data.signedUrl, trimmed, supaConfig.url)
    ) {
      return data.signedUrl;
    }
  } catch {
    // Repli ci-dessous
  }

  return '';
}

async function resolveCoverOgImageInfo(input: {
  rawCoverUrl?: unknown;
  rawCoverPath?: unknown;
  precomputedCoverOgSignedUrl?: unknown;
  designConfig?: unknown;
  coverVersion?: string;
  eventId: string;
  origin: string;
}): Promise<{ url: string; width: number; height: number; isDefault: boolean }> {
  const {
    rawCoverUrl,
    rawCoverPath,
    precomputedCoverOgSignedUrl,
    designConfig,
    coverVersion = '',
    eventId,
    origin,
  } = input;
  const supaConfig = loadSupabaseServerConfig();

  const directCoverUrl = typeof rawCoverUrl === 'string' ? rawCoverUrl.trim() : '';
  if (isAllowedDirectCoverUrl(directCoverUrl, supaConfig?.url)) {
    const optimizedCloudinary = sanitizeLegacyCloudinaryOgUrl(directCoverUrl);
    const resolved = appendVersionQueryIfPublicUrl(
      optimizedCloudinary || directCoverUrl,
      coverVersion,
    );
    return {
      url: resolved,
      width: MIN_WHATSAPP_OG_WIDTH,
      height: MIN_WHATSAPP_OG_HEIGHT,
      isDefault: false,
    };
  }

  if (isAllowedDirectCoverUrl(precomputedCoverOgSignedUrl, supaConfig?.url)) {
    const resolved = appendVersionQueryIfPublicUrl(
      String(precomputedCoverOgSignedUrl).trim(),
      coverVersion,
    );
    return {
      url: resolved,
      width: MIN_WHATSAPP_OG_WIDTH,
      height: MIN_WHATSAPP_OG_HEIGHT,
      isDefault: false,
    };
  }

  const rawCover =
    typeof rawCoverPath === 'string' && rawCoverPath.trim()
      ? rawCoverPath.trim()
      : COVER_STORAGE_PATH_RE.test(directCoverUrl)
        ? directCoverUrl
        : '';
  if (rawCover) {
    const resolvedCover = await resolveStorageOrCloudinaryCandidate({
      rawCandidate: rawCover,
      eventId,
      supaConfig,
      coverVersion,
      allowPublicCoverBucketProbe: true,
    });
    if (resolvedCover) {
      return {
        url: resolvedCover,
        width: MIN_WHATSAPP_OG_WIDTH,
        height: MIN_WHATSAPP_OG_HEIGHT,
        isDefault: false,
      };
    }
  }

  // Repli compatible tous styles (Classique Cayo, Prestige Wedding, etc.)
  // si seule une photo story/arrière-plan/galerie a été téléversée
  const designCfg = isPlainRecord(designConfig) ? designConfig : {};
  const galleryList = Array.isArray(designCfg.galleryPhotos) ? designCfg.galleryPhotos : [];
  const stylePhotoFallbacks = [
    designCfg.storyPhoto,
    designCfg.backgroundImagePath,
    ...galleryList.slice(0, 2),
  ];
  for (const fallbackCandidate of stylePhotoFallbacks) {
    const resolvedFallback = await resolveStorageOrCloudinaryCandidate({
      rawCandidate: fallbackCandidate,
      eventId,
      supaConfig,
      coverVersion,
    });
    if (resolvedFallback) {
      return {
        url: resolvedFallback,
        width: MIN_WHATSAPP_OG_WIDTH,
        height: MIN_WHATSAPP_OG_HEIGHT,
        isDefault: false,
      };
    }
  }

  return {
    url: resolveDefaultCoverOgUrl(origin, coverVersion),
    width: DEFAULT_EVENT_COVER_OG_WIDTH,
    height: DEFAULT_EVENT_COVER_OG_HEIGHT,
    isDefault: true,
  };
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function formatFrenchDateShort(rawStartsAt: unknown): string {
  if (typeof rawStartsAt !== 'string' || !rawStartsAt.trim()) return '';
  const d = new Date(rawStartsAt);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return '';
  }
}

async function fetchEventRowForOg(
  supabaseClient: SupabaseClient,
  eventIdOrSlug: string,
): Promise<Record<string, unknown> | null> {
  const cleanRef = eventIdOrSlug.trim();
  const isUuid = UUID_RE.test(cleanRef);

  const selectFull =
    'id, name, event_type, starts_at, venue_name, cover_image_url, cover_image_path, invitation_config, design_config, updated_at, public_slug';
  const selectFallback =
    'id, name, event_type, starts_at, venue_name, cover_image_path, invitation_config, design_config, updated_at, public_slug';
  const selectMinimal =
    'id, name, event_type, starts_at, venue_name, cover_image_path, invitation_config, updated_at, public_slug';

  const queryColumn = isUuid ? 'id' : 'public_slug';
  const withUrlRes = await supabaseClient
    .from('events')
    .select(selectFull)
    .eq(queryColumn, cleanRef)
    .maybeSingle();

  if (!withUrlRes.error && withUrlRes.data) {
    return withUrlRes.data as Record<string, unknown>;
  }

  const errCode = String(withUrlRes.error?.code ?? '');
  const errMsg = String(withUrlRes.error?.message ?? '').toLowerCase();
  if (
    errCode === '42703' ||
    errCode === 'PGRST204' ||
    errMsg.includes('cover_image_url') ||
    errMsg.includes('design_config')
  ) {
    if (!errMsg.includes('design_config')) {
      const fallbackRes = await supabaseClient
        .from('events')
        .select(selectFallback)
        .eq(queryColumn, cleanRef)
        .maybeSingle();
      if (!fallbackRes.error && fallbackRes.data) {
        return fallbackRes.data as Record<string, unknown>;
      }
    }
    const minRes = await supabaseClient
      .from('events')
      .select(selectMinimal)
      .eq(queryColumn, cleanRef)
      .maybeSingle();
    if (!minRes.error && minRes.data) {
      return minRes.data as Record<string, unknown>;
    }
  }

  if (isUuid) {
    const rpcRes = await supabaseClient.rpc('get_public_invitation_og', {
      p_token: null,
      p_event_id: cleanRef,
    });
    if (!rpcRes.error && isPlainRecord(rpcRes.data) && isPlainRecord(rpcRes.data.event)) {
      return rpcRes.data.event;
    }
  } else if (SLUG_OR_ID_RE.test(cleanRef)) {
    const slugRpcRes = await supabaseClient.rpc('get_public_invitation_by_slug', {
      p_slug: cleanRef,
    });
    if (
      !slugRpcRes.error &&
      isPlainRecord(slugRpcRes.data) &&
      isPlainRecord(slugRpcRes.data.event)
    ) {
      return slugRpcRes.data.event;
    }
  }

  return null;
}

export function normalizeRpcInvitationBundle(
  rawData: unknown,
): { ev: Record<string, unknown>; inv: Record<string, unknown> | null } | null {
  const payload = Array.isArray(rawData) ? rawData[0] : rawData;
  if (!isPlainRecord(payload)) return null;

  // Format 1: { event: {...}, invitation: {...} } (get_public_invitation_og)
  if (isPlainRecord(payload.event)) {
    return {
      ev: payload.event,
      inv: isPlainRecord(payload.invitation) ? payload.invitation : null,
    };
  }

  // Format 2: { event_snapshot: {...}, ... } ou { invitation: {...}, event_snapshot: {...} }
  if (isPlainRecord(payload.event_snapshot) || isPlainRecord(payload.eventSnapshot)) {
    const snap = isPlainRecord(payload.event_snapshot)
      ? payload.event_snapshot
      : (payload.eventSnapshot as Record<string, unknown>);
    const evObj: Record<string, unknown> = {
      id: payload.event_id ?? payload.eventId ?? snap.id ?? '',
      name: snap.title ?? snap.name ?? payload.event_name ?? '',
      event_type: snap.eventType ?? snap.event_type ?? 'WEDDING',
      starts_at: snap.eventDate ?? snap.starts_at ?? payload.starts_at ?? null,
      venue_name: snap.venueName ?? snap.venue_name ?? snap.receptionVenue ?? '',
      cover_image_url:
        payload.cover_image_url ??
        snap.coverImageUrl ??
        snap.cover_image_url ??
        snap.coverOgSignedUrl ??
        null,
      cover_image_path:
        payload.cover_image_path ?? snap.coverPhoto ?? snap.cover_image_path ?? null,
      updated_at: payload.updated_at ?? snap.updated_at ?? null,
      design_config: isPlainRecord(payload.design_config)
        ? payload.design_config
        : {
            templateKey: snap.templateKey ?? 'classic_cayo',
            storyPhoto: snap.storyPhoto ?? '',
            backgroundImagePath: snap.backgroundImagePath ?? '',
            galleryPhotos: Array.isArray(snap.galleryPhotos) ? snap.galleryPhotos : [],
          },
      invitation_config: {
        coupleNames: snap.coupleNames ?? snap.title ?? '',
        eventDateLabel: snap.eventDateLabel ?? '',
        venueCity: snap.venueCity ?? '',
        coverOgSignedUrl: snap.coverOgSignedUrl ?? '',
        coverVersion: snap.coverVersion ?? '',
      },
    };
    const invObj = isPlainRecord(payload.invitation) ? payload.invitation : payload;
    return { ev: evObj, inv: invObj };
  }

  // Format 3: ligne plate renvoyée par get_public_invitation_by_token(p_token)
  const hasEventOrGuestHints =
    typeof payload.event_id === 'string' ||
    typeof payload.event_name === 'string' ||
    typeof payload.couple_names === 'string' ||
    typeof payload.guest_name === 'string' ||
    typeof payload.cover_image_url === 'string' ||
    typeof payload.cover_image_path === 'string' ||
    isPlainRecord(payload.invitation_config);

  if (!hasEventOrGuestHints) return null;

  const invCfg = isPlainRecord(payload.invitation_config)
    ? payload.invitation_config
    : {
        coupleNames: payload.couple_names ?? payload.event_name ?? payload.title ?? '',
        eventDateLabel: payload.event_date_label ?? '',
        venueCity: payload.venue_city ?? '',
        coverOgSignedUrl: payload.cover_og_signed_url ?? '',
        coverVersion: payload.cover_version ?? '',
      };

  const evObj: Record<string, unknown> = {
    id: payload.event_id ?? '',
    name: payload.event_name ?? payload.title ?? payload.name ?? '',
    event_type: payload.event_type ?? 'WEDDING',
    starts_at: payload.starts_at ?? payload.event_date ?? null,
    venue_name: payload.venue_name ?? '',
    cover_image_url: payload.cover_image_url ?? null,
    cover_image_path: payload.cover_image_path ?? null,
    updated_at: payload.event_updated_at ?? payload.updated_at ?? null,
    design_config: isPlainRecord(payload.design_config) ? payload.design_config : {},
    invitation_config: invCfg,
  };

  const invObj: Record<string, unknown> = {
    id: payload.invitation_id ?? payload.id ?? '',
    event_id: payload.event_id ?? '',
    public_token: payload.public_token ?? '',
    guest_name: payload.guest_name ?? payload.guest_display_name ?? '',
    max_entries: payload.max_entries ?? 1,
    status: payload.status ?? 'active',
    seating_table_id: payload.seating_table_id ?? null,
    table_name: payload.table_name ?? '',
    metadata: isPlainRecord(payload.metadata) ? payload.metadata : {},
  };

  return { ev: evObj, inv: invObj };
}

async function fetchInvitationBundleViaRpc(
  supabaseClient: SupabaseClient,
  tokenOrId: string,
): Promise<{ ev: Record<string, unknown>; inv: Record<string, unknown> | null } | null> {
  const ogRpcRes = await supabaseClient.rpc('get_public_invitation_og', {
    p_token: tokenOrId,
    p_event_id: null,
  });
  if (!ogRpcRes.error && ogRpcRes.data) {
    const normalized = normalizeRpcInvitationBundle(ogRpcRes.data);
    if (normalized) return normalized;
  }

  // Fallback sur le RPC historique déployé dans Supabase: get_public_invitation_by_token(p_token)
  const legacyRpcRes = await supabaseClient.rpc('get_public_invitation_by_token', {
    p_token: tokenOrId,
  });
  if (!legacyRpcRes.error && legacyRpcRes.data) {
    const normalized = normalizeRpcInvitationBundle(legacyRpcRes.data);
    if (normalized) {
      const evId = String(normalized.ev.id ?? '').trim();
      const invCfg = isPlainRecord(normalized.ev.invitation_config)
        ? normalized.ev.invitation_config
        : {};
      const hasDirectCoverUrl =
        Boolean(normalized.ev.cover_image_url) || Boolean(invCfg.coverOgSignedUrl);
      if (evId && !hasDirectCoverUrl) {
        const enrichedEv = await fetchEventRowForOg(supabaseClient, evId).catch(() => null);
        if (enrichedEv) {
          normalized.ev = enrichedEv;
        }
      }
      return normalized;
    }
  }

  // Fallback sur le RPC dédié aux slugs (/invitation/:slug)
  const slugRpcRes = await supabaseClient.rpc('get_public_invitation_by_slug', {
    p_slug: tokenOrId,
  });
  if (!slugRpcRes.error && slugRpcRes.data) {
    const normalized = normalizeRpcInvitationBundle(slugRpcRes.data);
    if (normalized) {
      const evId = String(normalized.ev.id ?? '').trim();
      const invCfg = isPlainRecord(normalized.ev.invitation_config)
        ? normalized.ev.invitation_config
        : {};
      const hasDirectCoverUrl =
        Boolean(normalized.ev.cover_image_url) || Boolean(invCfg.coverOgSignedUrl);
      if (evId && !hasDirectCoverUrl) {
        const enrichedEv = await fetchEventRowForOg(supabaseClient, evId).catch(() => null);
        if (enrichedEv) {
          normalized.ev = enrichedEv;
        }
      }
      return normalized;
    }
  }

  return null;
}

export function buildEventDescriptionText(
  _ev: Record<string, unknown>,
  _invCfg: Record<string, unknown>,
  _guestSuffix?: string,
): string {
  return '';
}

export function buildEventOgTitle(
  _ev: Record<string, unknown>,
  _invCfg: Record<string, unknown>,
): string {
  return 'Invitation';
}

export async function buildEventOgMetadataByEventId(
  eventIdOrSlug: string,
  origin: string,
  options?: { invitationIdOrToken?: string; versionParam?: string; preserveRawImageUrl?: boolean },
): Promise<InvitationOgMetadata | null> {
  const cleanEventId = eventIdOrSlug.trim();
  if (!UUID_RE.test(cleanEventId) && !SLUG_OR_ID_RE.test(cleanEventId)) return null;

  const supaConfig = loadSupabaseServerConfig();
  if (!supaConfig) return null;

  const apiKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim() || supaConfig.publishableKey;
  const supabaseClient = createClient(supaConfig.url, apiKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanInviteRef = options?.invitationIdOrToken?.trim() ?? '';

  try {
    const ev = await fetchEventRowForOg(supabaseClient, cleanEventId);
    if (!ev) return null;

    const resolvedEventId = String(ev.id ?? cleanEventId);
    const invCfg = isPlainRecord(ev.invitation_config) ? ev.invitation_config : {};
    const coupleNames = String(invCfg.coupleNames ?? ev.name ?? '').trim() || 'Invitation Personnelle';
    const ogTitle = buildEventOgTitle(ev, invCfg);
    const coverVersion = extractCoverCacheVersion(ev, invCfg, options?.versionParam);

    const imageInfo = await resolveCoverOgImageInfo({
      rawCoverUrl: ev.cover_image_url,
      rawCoverPath: ev.cover_image_path,
      precomputedCoverOgSignedUrl: invCfg.coverOgSignedUrl,
      designConfig: ev.design_config,
      coverVersion,
      eventId: resolvedEventId,
      origin: cleanOrigin,
    });

    const resolvedSlug = String(ev.public_slug ?? (!isValidPublicTokenFormat(cleanEventId) && !UUID_RE.test(cleanEventId) ? cleanEventId : '')).trim();
    const ogImageUrl =
      !imageInfo.isDefault && !options?.preserveRawImageUrl
        ? buildWhatsappCroppedOgImageUrl(cleanOrigin, {
            token: cleanInviteRef || undefined,
            slug: !cleanInviteRef ? resolvedSlug || undefined : undefined,
            eventId: resolvedEventId,
            versionParam: options?.versionParam || coverVersion,
          })
        : imageInfo.url;
    const baseTargetUrl =
      cleanInviteRef && isValidPublicTokenFormat(cleanInviteRef)
        ? `${cleanOrigin}/i/${encodeURIComponent(cleanInviteRef)}`
        : resolvedSlug
          ? `${cleanOrigin}/invitation/${encodeURIComponent(resolvedSlug)}`
          : cleanInviteRef && isValidInvitationOrEventLookupId(cleanInviteRef)
            ? `${cleanOrigin}/i/${encodeURIComponent(cleanInviteRef)}`
            : `${cleanOrigin}/`;
    const targetUrl = appendVersionToPageUrl(baseTargetUrl, options?.versionParam || coverVersion);

    return {
      title: ogTitle,
      description: buildEventDescriptionText(ev, invCfg),
      imageUrl: ogImageUrl,
      imageWidth: imageInfo.width,
      imageHeight: imageInfo.height,
      imageAlt: `Photo de couverture — ${coupleNames}`.slice(0, 120),
      pageUrl: targetUrl,
      redirectUrl: targetUrl,
      siteName: 'Maison des Invitations · Cayo Nexus',
    };
  } catch {
    return null;
  }
}

export async function buildInvitationOgMetadata(
  publicTokenOrId: string,
  origin: string,
  options?: { versionParam?: string; preserveRawImageUrl?: boolean },
): Promise<InvitationOgMetadata | null> {
  const cleanRef = publicTokenOrId.trim();
  if (!isValidInvitationOrEventLookupId(cleanRef)) return null;

  const supaConfig = loadSupabaseServerConfig();
  if (!supaConfig) {
    return null;
  }

  const apiKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim() || supaConfig.publishableKey;
  const supabaseClient = createClient(supaConfig.url, apiKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const cleanOrigin = origin.replace(/\/+$/, '');

  try {
    let query = supabaseClient
      .from('invitations')
      .select('id, event_id, public_token, guest_name, max_entries, status, seating_table_id, metadata');

    if (UUID_RE.test(cleanRef) && !PUBLIC_TOKEN_RE.test(cleanRef)) {
      query = query.eq('id', cleanRef);
    } else if (UUID_RE.test(cleanRef)) {
      query = query.or(`public_token.ilike.${cleanRef},id.eq.${cleanRef}`);
    } else {
      query = query.or(`public_token.ilike.${cleanRef},short_code.ilike.${cleanRef}`);
    }

    const { data: invRow, error: invErr } = await query.maybeSingle();

    let row: Record<string, unknown> | null = invRow ? (invRow as Record<string, unknown>) : null;
    let ev: Record<string, unknown> | null = null;
    let rpcTableName = '';

    if (invErr || !row) {
      const rpcBundle = await fetchInvitationBundleViaRpc(supabaseClient, cleanRef);
      if (rpcBundle) {
        ev = rpcBundle.ev;
        if (rpcBundle.inv) {
          row = rpcBundle.inv;
          rpcTableName =
            typeof rpcBundle.inv.table_name === 'string' ? rpcBundle.inv.table_name.trim() : '';
        }
      } else if (UUID_RE.test(cleanRef) || SLUG_OR_ID_RE.test(cleanRef)) {
        return await buildEventOgMetadataByEventId(cleanRef, cleanOrigin, {
          versionParam: options?.versionParam,
          preserveRawImageUrl: options?.preserveRawImageUrl,
        });
      } else {
        return null;
      }
    }

    if (!row && ev) {
      const evId = String(ev.id ?? cleanRef);
      const invCfg = isPlainRecord(ev.invitation_config) ? ev.invitation_config : {};
      const coupleNames = String(invCfg.coupleNames ?? ev.name ?? '').trim() || 'Invitation Personnelle';
      const coverVersion = extractCoverCacheVersion(ev, invCfg, options?.versionParam);
      const imageInfo = await resolveCoverOgImageInfo({
        rawCoverUrl: ev.cover_image_url,
        rawCoverPath: ev.cover_image_path,
        precomputedCoverOgSignedUrl: invCfg.coverOgSignedUrl,
        designConfig: ev.design_config,
        coverVersion,
        eventId: evId,
        origin: cleanOrigin,
      });
      const resolvedSlug = String(ev.public_slug ?? cleanRef).trim();
      const ogImageUrl =
        !imageInfo.isDefault && !options?.preserveRawImageUrl
          ? buildWhatsappCroppedOgImageUrl(cleanOrigin, {
              slug: resolvedSlug || cleanRef,
              eventId: evId,
              versionParam: options?.versionParam || coverVersion,
            })
          : imageInfo.url;
      const targetPath = resolvedSlug
        ? `${cleanOrigin}/invitation/${encodeURIComponent(resolvedSlug)}`
        : `${cleanOrigin}/`;
      const fallbackUrl = appendVersionToPageUrl(
        targetPath,
        options?.versionParam || coverVersion,
      );
      return {
        title: buildEventOgTitle(ev, invCfg),
        description: buildEventDescriptionText(ev, invCfg),
        imageUrl: ogImageUrl,
        imageWidth: imageInfo.width,
        imageHeight: imageInfo.height,
        imageAlt: `Photo de couverture — ${coupleNames}`.slice(0, 120),
        pageUrl: fallbackUrl,
        redirectUrl: fallbackUrl,
        siteName: 'Maison des Invitations · Cayo Nexus',
      };
    }

    if (!row) return null;

    const resolvedToken = String(row.public_token ?? '').trim() || cleanRef;
    const status = String(row.status ?? 'active');
    const siteName = 'Maison des Invitations · Cayo Nexus';

    if (status === 'revoked') {
      const revokedUrl = appendVersionToPageUrl(
        `${cleanOrigin}/i/${encodeURIComponent(resolvedToken)}`,
        options?.versionParam,
      );
      return {
        title: 'Invitation indisponible — Cayo Nexus',
        description: 'Cette invitation a été désactivée par l’agence organisatrice.',
        imageUrl: resolveDefaultCoverOgUrl(cleanOrigin, options?.versionParam),
        imageWidth: DEFAULT_EVENT_COVER_OG_WIDTH,
        imageHeight: DEFAULT_EVENT_COVER_OG_HEIGHT,
        imageAlt: 'Invitation indisponible',
        pageUrl: revokedUrl,
        redirectUrl: revokedUrl,
        siteName,
      };
    }

    const eventId = String(row.event_id ?? ev?.id ?? '');
    if (!eventId && !ev) return null;

    const invMeta = isPlainRecord(row.metadata) ? row.metadata : {};
    const seatingTableId = typeof row.seating_table_id === 'string' ? row.seating_table_id : '';

    let tableResData: { name?: unknown } | null = null;
    if (!ev && eventId) {
      const [fetchedEv, tableRes] = await Promise.all([
        fetchEventRowForOg(supabaseClient, eventId),
        seatingTableId
          ? supabaseClient
              .from('seating_tables')
              .select('name')
              .eq('id', seatingTableId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      ev = fetchedEv;
      tableResData = tableRes.data as { name?: unknown } | null;
    }

    if (!ev) {
      return null;
    }

    const invCfg = isPlainRecord(ev.invitation_config) ? ev.invitation_config : {};
    const coverVersion = extractCoverCacheVersion(ev, invCfg, options?.versionParam);
    const pageUrl = appendVersionToPageUrl(
      `${cleanOrigin}/i/${encodeURIComponent(resolvedToken)}`,
      options?.versionParam || coverVersion,
    );

    const guestDisplayName = String(row.guest_name ?? '').trim() || 'Invité d’honneur';
    const tableName =
      rpcTableName ||
      (typeof tableResData?.name === 'string'
        ? tableResData.name.trim()
        : typeof invMeta.tableName === 'string'
          ? invMeta.tableName.trim()
          : '');
    const maxEntries =
      typeof row.max_entries === 'number' && Number.isFinite(row.max_entries)
        ? Math.max(1, Math.round(row.max_entries))
        : 1;

    const coupleNames = String(invCfg.coupleNames ?? ev.name ?? '').trim() || 'Invitation Personnelle';
    const ogTitle = buildEventOgTitle(ev, invCfg);

    const guestSummary = [
      `Invitation pour ${guestDisplayName}`,
      tableName ? `Table : ${tableName}` : '',
      `${maxEntries} ${maxEntries > 1 ? 'places autorisées' : 'place autorisée'}`,
    ]
      .filter(Boolean)
      .join(' · ');

    const imageInfo = await resolveCoverOgImageInfo({
      rawCoverUrl: ev.cover_image_url,
      rawCoverPath: ev.cover_image_path,
      precomputedCoverOgSignedUrl: invCfg.coverOgSignedUrl,
      designConfig: ev.design_config,
      coverVersion,
      eventId: String(ev.id ?? eventId),
      origin: cleanOrigin,
    });
    const ogImageUrl =
      !imageInfo.isDefault && !options?.preserveRawImageUrl
        ? buildWhatsappCroppedOgImageUrl(cleanOrigin, {
            token: resolvedToken,
            eventId: String(ev.id ?? eventId),
            versionParam: options?.versionParam || coverVersion,
          })
        : imageInfo.url;

    return {
      title: ogTitle.slice(0, 140),
      description: buildEventDescriptionText(ev, invCfg, guestSummary),
      imageUrl: ogImageUrl,
      imageWidth: imageInfo.width,
      imageHeight: imageInfo.height,
      imageAlt: `Photo de couverture — ${coupleNames}`.slice(0, 120),
      pageUrl,
      redirectUrl: pageUrl,
      siteName,
    };
  } catch {
    return null;
  }
}

export function buildFallbackOgMetadata(
  origin: string,
  invitationIdOrToken?: string,
  versionParam?: string,
): InvitationOgMetadata {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanRef = (invitationIdOrToken ?? '').trim();
  const baseRedirect =
    cleanRef && isValidInvitationOrEventLookupId(cleanRef)
      ? `${cleanOrigin}/i/${encodeURIComponent(cleanRef)}`
      : `${cleanOrigin}/`;
  const redirectUrl = appendVersionToPageUrl(baseRedirect, versionParam);

  return {
    title: 'Invitation',
    description: '',
    imageUrl: resolveDefaultCoverOgUrl(cleanOrigin, versionParam),
    imageWidth: DEFAULT_EVENT_COVER_OG_WIDTH,
    imageHeight: DEFAULT_EVENT_COVER_OG_HEIGHT,
    imageAlt: 'Photo de couverture de l’événement',
    pageUrl: redirectUrl,
    redirectUrl,
    siteName: 'Maison des Invitations · Cayo Nexus',
  };
}

export function renderOgRedirectHtml(
  meta: InvitationOgMetadata,
  options?: { isCrawler?: boolean },
): string {
  const safeTitle = escapeHtmlText(meta.title);
  const safeDescription = escapeHtmlText(meta.description);
  const safeUrl = escapeHtmlText(meta.pageUrl);
  const safeRedirectUrl = escapeHtmlText(meta.redirectUrl);
  const safeSiteName = escapeHtmlText(meta.siteName);
  const safeImage = escapeHtmlText(meta.imageUrl);
  const safeImageType = escapeHtmlText(inferImageMimeType(meta.imageUrl));
  const safeImageAlt = escapeHtmlText(meta.imageAlt);
  const safeJsRedirect = JSON.stringify(meta.redirectUrl).replace(/</g, '\\u003c');
  const isCrawler = options?.isCrawler === true;

  const humanJsRedirect = isCrawler
    ? ''
    : `\n    <script>window.location.replace(${safeJsRedirect});</script>`;

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${safeSiteName}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDescription}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:image:secure_url" content="${safeImage}" />
    <meta property="og:image:type" content="${safeImageType}" />
    <meta property="og:image:width" content="${meta.imageWidth}" />
    <meta property="og:image:height" content="${meta.imageHeight}" />
    <meta property="og:image:alt" content="${safeImageAlt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDescription}" />
    <meta name="twitter:image" content="${safeImage}" />
    <link rel="canonical" href="${safeRedirectUrl}" />
    <meta http-equiv="refresh" content="0;url=${safeRedirectUrl}" />${humanJsRedirect}
  </head>
  <body>
    <main style="font-family:system-ui,sans-serif;padding:24px;text-align:center;">
      <p>Redirection vers votre invitation… <a href="${safeRedirectUrl}">Ouvrir l’invitation</a></p>
    </main>
  </body>
</html>
`;
}

export function renderNotFoundOgHtml(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const safeHomeUrl = escapeHtmlText(`${cleanOrigin}/`);
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Invitation introuvable – Maison des Invitations</title>
    <meta name="robots" content="noindex, nofollow" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="Invitation introuvable" />
    <meta property="og:description" content="Ce lien d’invitation est introuvable ou a expiré." />
  </head>
  <body>
    <main style="font-family:system-ui,sans-serif;padding:32px;text-align:center;">
      <h1>Invitation introuvable</h1>
      <p>Ce lien d’invitation n’existe pas ou n’est plus actif.</p>
      <p><a href="${safeHomeUrl}">Retour à l’accueil</a></p>
    </main>
  </body>
</html>
`;
}

export function injectInvitationOgTagsIntoHtml(
  html: string,
  meta: InvitationOgMetadata,
): string {
  const safeTitle = escapeHtmlText(meta.title);
  const safeDescription = escapeHtmlText(meta.description);
  const safeUrl = escapeHtmlText(meta.pageUrl);
  const safeSiteName = escapeHtmlText(meta.siteName);
  const safeImage = meta.imageUrl ? escapeHtmlText(meta.imageUrl) : '';
  const safeImageType = meta.imageUrl ? escapeHtmlText(inferImageMimeType(meta.imageUrl)) : '';
  const safeImageAlt = escapeHtmlText(meta.imageAlt);

  const updated = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name=["']?description["']?[^>]*>/i,
      `<meta name="description" content="${safeDescription}" />`,
    )
    .replace(
      /<meta\s+property=["']?og:title["']?[^>]*>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+property=["']?og:description["']?[^>]*>/i,
      `<meta property="og:description" content="${safeDescription}" />`,
    )
    .replace(
      /<meta\s+(?:property|name)=["']?(?:og:url|og:site_name|og:image(?::secure_url|:type|:alt|:width|:height)?|twitter:title|twitter:description|twitter:image)["']?[^>]*>\s*/gi,
      '',
    );

  const extraTags = [
    `    <meta property="og:url" content="${safeUrl}" />`,
    `    <meta property="og:site_name" content="${safeSiteName}" />`,
    `    <meta name="twitter:title" content="${safeTitle}" />`,
    `    <meta name="twitter:description" content="${safeDescription}" />`,
    ...(safeImage
      ? [
          `    <meta property="og:image" content="${safeImage}" />`,
          `    <meta property="og:image:secure_url" content="${safeImage}" />`,
          `    <meta property="og:image:type" content="${safeImageType}" />`,
          `    <meta property="og:image:width" content="${meta.imageWidth}" />`,
          `    <meta property="og:image:height" content="${meta.imageHeight}" />`,
          `    <meta property="og:image:alt" content="${safeImageAlt}" />`,
          `    <meta name="twitter:image" content="${safeImage}" />`,
        ]
      : []),
  ].join('\n');

  const ogTypeTagRe = /(<meta\s+property=["']?og:type["']?[^>]*>)/i;
  if (ogTypeTagRe.test(updated)) {
    return updated.replace(ogTypeTagRe, `$1\n${extraTags}`);
  }

  return updated.replace(/<\/head>/i, `${extraTags}\n  </head>`);
}
