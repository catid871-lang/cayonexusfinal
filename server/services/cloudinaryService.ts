import crypto from 'node:crypto';

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];
export type MediaUploadSlot = 'cover' | 'gallery' | 'story';

export const MAX_MEDIA_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 Mo
export const CLOUDINARY_ALLOWED_FORMATS = 'jpg,jpeg,png,webp,avif';

export interface CloudinaryServerConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface SignedUploadPayload {
  cloudName: string;
  apiKey: string;
  uploadUrl: string;
  timestamp: number;
  signature: string;
  folder: string;
  publicId: string;
  allowedFormats: string;
  maxFileSizeBytes: number;
}

export function getCloudinaryConfig(): CloudinaryServerConfig {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME ?? '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY ?? '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET ?? '').trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('CLOUDINARY_NOT_CONFIGURED');
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(cloudName)) {
    throw new Error('CLOUDINARY_INVALID_CLOUD_NAME');
  }

  return { cloudName, apiKey, apiSecret };
}

export function buildCloudinarySignature(
  paramsToSign: Record<string, string | number>,
  apiSecret: string,
): string {
  const canonical = Object.keys(paramsToSign)
    .sort()
    .map((key) => `${key}=${paramsToSign[key]}`)
    .join('&');

  return crypto
    .createHash('sha1')
    .update(`${canonical}${apiSecret}`)
    .digest('hex');
}

export function createSignedCloudinaryUpload(input: {
  uid: string;
  slot: MediaUploadSlot;
  eventId?: string;
}): SignedUploadPayload {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();

  const safeUid = input.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'staff';
  const safeEventId = input.eventId
    ? input.eventId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
    : '';

  const folder = safeEventId
    ? `cayo-nexus/events/${safeEventId}`
    : `cayo-nexus/events/drafts/${safeUid}`;

  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const publicId = `${input.slot}_${suffix}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const signedParams: Record<string, string | number> = {
    allowed_formats: CLOUDINARY_ALLOWED_FORMATS,
    folder,
    public_id: publicId,
    timestamp,
  };

  const signature = buildCloudinarySignature(signedParams, apiSecret);

  return {
    cloudName,
    apiKey,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    timestamp,
    signature,
    folder,
    publicId,
    allowedFormats: CLOUDINARY_ALLOWED_FORMATS,
    maxFileSizeBytes: MAX_MEDIA_FILE_SIZE_BYTES,
  };
}
