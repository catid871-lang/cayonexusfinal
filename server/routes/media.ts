import { Router } from 'express';
import { z } from 'zod';
import { requireSupabaseAuth } from '../middleware/auth.ts';
import { createRateLimiter } from '../middleware/security.ts';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MAX_MEDIA_FILE_SIZE_BYTES,
  createSignedCloudinaryUpload,
} from '../services/cloudinaryService.ts';
import {
  MediaAuthorizationError,
  verifySupabaseMediaUploadPermission,
} from '../services/supabaseAccessService.ts';
import { uuidSchema } from '../validators/common.ts';

export const mediaRouter = Router();

const signUploadLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
});

const signUploadBodySchema = z.object({
  slot: z.enum(['cover', 'gallery', 'story']),
  eventId: uuidSchema.optional(),
  mimeType: z.enum(ALLOWED_MEDIA_MIME_TYPES),
  fileSizeBytes: z.number().int().min(100).max(MAX_MEDIA_FILE_SIZE_BYTES),
  fileName: z.string().min(1).max(160).optional(),
});

mediaRouter.post(
  '/sign-upload',
  signUploadLimiter,
  requireSupabaseAuth,
  async (req, res) => {
    const parsed = signUploadBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message:
          'Paramètres de fichier invalides (formats autorisés : JPG, PNG, WebP, AVIF ; taille max : 10 Mo).',
        issues: parsed.error.flatten(),
      });
      return;
    }

    if (!req.verifiedAuth || !req.verifiedAccessToken) {
      res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Authentification requise.',
      });
      return;
    }

    try {
      await verifySupabaseMediaUploadPermission({
        authContext: req.verifiedAuth,
        accessToken: req.verifiedAccessToken,
        eventId: parsed.data.eventId,
      });

      const signed = createSignedCloudinaryUpload({
        uid: req.verifiedAuth.uid,
        slot: parsed.data.slot,
        eventId: parsed.data.eventId,
      });

      res.json(signed);
    } catch (error) {
      if (error instanceof MediaAuthorizationError) {
        res.status(error.statusCode).json({
          error: error.code,
          message: error.message,
        });
        return;
      }

      if (error instanceof Error && error.message === 'CLOUDINARY_NOT_CONFIGURED') {
        res.status(503).json({
          error: 'CLOUDINARY_NOT_CONFIGURED',
          message:
            'Les variables Cloudinary (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) ne sont pas configurées sur le serveur.',
        });
        return;
      }

      if (error instanceof Error && error.message === 'CLOUDINARY_INVALID_CLOUD_NAME') {
        res.status(500).json({
          error: 'CLOUDINARY_CONFIGURATION_ERROR',
          message: 'Identifiant Cloudinary invalide côté serveur.',
        });
        return;
      }

      res.status(500).json({
        error: 'MEDIA_SIGN_FAILED',
        message: 'Impossible de générer la signature d’envoi média.',
      });
    }
  },
);
