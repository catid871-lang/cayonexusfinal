import type { NextFunction, Request, Response } from 'express';
import {
  fetchCallerStaffProfileWithRls,
  SupabaseTokenVerificationError,
  verifySupabaseUserToken,
} from '../services/supabaseAccessService.ts';

export interface VerifiedAuthContext {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isBootstrappedSuperAdmin: boolean;
  authTime: number;
}

declare global {
  namespace Express {
    interface Request {
      verifiedAuth?: VerifiedAuthContext;
      verifiedAccessToken?: string;
    }
  }
}

export async function requireSupabaseAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Jeton d’authentification Supabase manquant.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({
      error: 'INVALID_TOKEN_FORMAT',
      message: 'Format de jeton invalide.',
    });
    return;
  }

  try {
    const verifiedUser = await verifySupabaseUserToken(token);

    if (!verifiedUser.emailVerified) {
      res.status(403).json({
        error: 'EMAIL_NOT_VERIFIED',
        message: 'Votre adresse e-mail doit être vérifiée pour accéder à la plateforme.',
      });
      return;
    }

    const staffProfile = await fetchCallerStaffProfileWithRls(token, verifiedUser.id).catch(
      () => null,
    );

    if (!staffProfile || !staffProfile.isActive) {
      res.status(403).json({
        error: 'FORBIDDEN_STAFF_PROFILE',
        message: 'Compte personnel actif requis dans public.staff_users.',
      });
      return;
    }

    req.verifiedAuth = {
      uid: verifiedUser.id,
      email: verifiedUser.email,
      emailVerified: verifiedUser.emailVerified,
      isBootstrappedSuperAdmin: staffProfile.role === 'SUPER_ADMIN',
      authTime: verifiedUser.lastSignInAt,
    };
    req.verifiedAccessToken = token;

    next();
  } catch (error) {
    if (error instanceof SupabaseTokenVerificationError) {
      res.status(error.statusCode).json({
        error: error.code,
        message: error.message,
      });
      return;
    }

    res.status(401).json({
      error: 'INVALID_OR_EXPIRED_TOKEN',
      message: 'Session expirée ou jeton Supabase invalide.',
    });
  }
}

