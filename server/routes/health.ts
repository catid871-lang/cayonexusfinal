import { Router } from 'express';
import { loadSupabaseServerConfig } from '../config/supabaseServer.ts';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const supabaseConfig = loadSupabaseServerConfig();
  res.json({
    service: 'cayo-nexus-api',
    status: 'ok',
    timestamp: new Date().toISOString(),
    supabaseConfigured: Boolean(supabaseConfig),
    supabaseProjectRef: supabaseConfig?.projectRef ?? null,
    projectId: supabaseConfig?.projectRef ?? null,
  });
});
