import { z } from 'zod';

export const verifyTokenBodySchema = z.object({
  clientRoute: z.string().min(1).max(160).optional(),
});

export const safeEntityIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Identifiant invalide.');

export const uuidSchema = z.string().uuid('Identifiant UUID invalide.');

export const staffRoleSchema = z.enum(['SUPER_ADMIN', 'EVENT_MANAGER', 'GATEKEEPER']);
