import { Router } from 'express';
import { requireSupabaseAuth } from '../middleware/auth.ts';
import { verifyTokenBodySchema } from '../validators/common.ts';

export const authRouter = Router();

authRouter.get('/session', requireSupabaseAuth, (req, res) => {
  res.json({
    authenticated: true,
    user: req.verifiedAuth,
    serverVerifiedAt: new Date().toISOString(),
  });
});

authRouter.post('/verify-token', requireSupabaseAuth, (req, res) => {
  const parsed = verifyTokenBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      issues: parsed.error.flatten(),
    });
    return;
  }

  res.json({
    authenticated: true,
    user: req.verifiedAuth,
    clientRoute: parsed.data.clientRoute ?? null,
    serverVerifiedAt: new Date().toISOString(),
  });
});
