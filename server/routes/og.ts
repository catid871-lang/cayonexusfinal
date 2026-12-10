import { Router, type Request, type Response } from 'express';
import {
  buildEventOgMetadataByEventId,
  buildFallbackOgMetadata,
  buildInvitationOgMetadata,
  fetchAndCropCoverImageToBanner,
  isSocialCrawlerUserAgent,
  renderNotFoundOgHtml,
  renderOgRedirectHtml,
  resolveDefaultCoverOgUrl,
  resolvePublicOrigin,
} from '../services/invitationOgService.ts';

function extractInvitationIdFromRequest(req: Request): string {
  if (typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  if (typeof req.query.slug === 'string' && req.query.slug.trim()) {
    return req.query.slug.trim();
  }
  if (typeof req.query.id === 'string' && req.query.id.trim()) {
    return req.query.id.trim();
  }
  const pathTarget = `${req.path || ''} ${req.originalUrl || ''}`;
  const pathMatch = pathTarget.match(/\/(?:i|invite|invitation)\/([a-zA-Z0-9_-]{3,128})/i);
  return pathMatch ? pathMatch[1].trim() : '';
}

export async function handleOgRequest(req: Request, res: Response): Promise<void> {
  const origin = resolvePublicOrigin(req);
  const rawEventId = typeof req.query.event_id === 'string' ? req.query.event_id.trim() : '';
  const versionParam = typeof req.query.v === 'string' ? req.query.v.trim() : undefined;
  const rawId = extractInvitationIdFromRequest(req);
  const isImageMode = String(req.query.mode ?? '').trim().toLowerCase() === 'image';
  const isCrawler = isSocialCrawlerUserAgent(req.get('user-agent'));

  let metadata = null;
  if (rawId) {
    metadata = await buildInvitationOgMetadata(rawId, origin, {
      versionParam,
      preserveRawImageUrl: isImageMode,
    });
  }
  if (!metadata && rawEventId) {
    metadata = await buildEventOgMetadataByEventId(rawEventId, origin, {
      invitationIdOrToken: rawId || undefined,
      versionParam,
      preserveRawImageUrl: isImageMode,
    });
  }

  if (isImageMode) {
    const rawCoverUrl = metadata?.imageUrl ?? '';
    if (rawCoverUrl) {
      const croppedBuffer = await fetchAndCropCoverImageToBanner(rawCoverUrl);
      if (croppedBuffer) {
        res
          .status(200)
          .set({
            'Content-Type': 'image/jpeg',
            'Content-Length': String(croppedBuffer.byteLength),
            'Cache-Control': 'public, max-age=3600, s-maxage=86400',
            'Access-Control-Allow-Origin': '*',
            'Cross-Origin-Resource-Policy': 'cross-origin',
          })
          .end(croppedBuffer);
        return;
      }
      res.redirect(302, resolveDefaultCoverOgUrl(origin, versionParam));
      return;
    }

    res.redirect(302, resolveDefaultCoverOgUrl(origin, versionParam));
    return;
  }

  if (!metadata && (rawId || rawEventId)) {
    const notFoundHtml = renderNotFoundOgHtml(origin);
    res
      .status(404)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      .end(notFoundHtml);
    return;
  }

  const finalMeta = metadata ?? buildFallbackOgMetadata(origin, rawId, versionParam);
  const html = renderOgRedirectHtml(finalMeta, { isCrawler });

  res
    .status(200)
    .set({
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    .end(html);
}

export const ogRouter = Router();

ogRouter.get('*', (req, res, next) => {
  handleOgRequest(req, res).catch(next);
});
