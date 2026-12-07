import { Router } from 'express';
import { requireSupabaseAuth } from '../middleware/auth.ts';
import { getBlueprintSummary } from '../services/blueprintService.ts';

export const architectureRouter = Router();

architectureRouter.get('/schema', requireSupabaseAuth, (_req, res) => {
  try {
    const summary = getBlueprintSummary();
    res.json(summary);
  } catch (error) {
    res.status(500).json({
      error: 'BLUEPRINT_READ_ERROR',
      message:
        error instanceof Error ? error.message : 'Impossible de lire le schéma Supabase.',
    });
  }
});
