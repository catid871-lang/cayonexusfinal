import { z } from 'zod';

export const staffLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(5, 'Adresse e-mail trop courte.')
    .max(160, 'Adresse e-mail trop longue (160 caractères max).')
    .email('Veuillez saisir une adresse e-mail valide.'),
  password: z
    .string()
    .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
    .max(128, 'Le mot de passe ne doit pas dépasser 128 caractères.'),
});

export type StaffLoginInput = z.infer<typeof staffLoginSchema>;

export const safeEntityIdRegex = /^[a-zA-Z0-9_-]+$/;
