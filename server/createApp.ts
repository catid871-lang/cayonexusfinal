import express, { type Express } from 'express';
import fs from 'fs';
import { architectureRouter } from './routes/architecture.ts';
import { authRouter } from './routes/auth.ts';
import { healthRouter } from './routes/health.ts';
import { mediaRouter } from './routes/media.ts';
import { ogRouter } from './routes/og.ts';
import { createRateLimiter, securityHeaders } from './middleware/security.ts';
import {
  buildFallbackOgMetadata,
  buildInvitationOgMetadata,
  injectInvitationOgTagsIntoHtml,
  isValidInvitationOrEventLookupId,
  resolvePublicOrigin,
} from './services/invitationOgService.ts';

export function createBaseApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '100kb' }));

  const apiLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 120,
  });
  app.use('/api', apiLimiter);

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/architecture', architectureRouter);
  app.use('/api/og', ogRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'Point de terminaison API introuvable.',
    });
  });

  return app;
}

export async function renderInvitationHtmlWithOg(
  req: express.Request,
  templatePath: string,
): Promise<string> {
  const rawQueryToken =
    typeof req.query.token === 'string'
      ? req.query.token
      : typeof req.query.slug === 'string'
        ? req.query.slug
        : typeof req.query.id === 'string'
          ? req.query.id
          : '';
  const token = String(req.params.publicToken ?? req.params.slug ?? rawQueryToken).trim();
  const versionParam = typeof req.query.v === 'string' ? req.query.v.trim() : undefined;
  let html = await fs.promises.readFile(templatePath, 'utf-8');

  if (isValidInvitationOrEventLookupId(token)) {
    const origin = resolvePublicOrigin(req);
    const ogMeta =
      (await buildInvitationOgMetadata(token, origin, { versionParam })) ??
      buildFallbackOgMetadata(origin, token, versionParam);
    html = injectInvitationOgTagsIntoHtml(html, ogMeta);
  }

  return html;
}
