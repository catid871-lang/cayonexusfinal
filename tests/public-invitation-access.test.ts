import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
import { createBaseApp, renderInvitationHtmlWithOg } from '../server/createApp.ts';
import {
  buildFallbackOgMetadata,
  isSocialCrawlerUserAgent,
  isValidInvitationOrEventLookupId,
  resolvePublicOrigin,
} from '../server/services/invitationOgService.ts';
import { isPublicInvitationPathname } from '../src/routes/publicRoutes.ts';

function testPublicAndPrivateRouteClassification() {
  // Routes publiques autorisées sans authentification
  assert.equal(isPublicInvitationPathname('/i/cn_gmGlqCmk7Y3XRUNjs8Sx'), true);
  assert.equal(isPublicInvitationPathname('/i/cn_gmGlqCmk7Y3XRUNjs8Sx/'), true);
  assert.equal(isPublicInvitationPathname('/invite/abc123'), true);
  assert.equal(isPublicInvitationPathname('/invite/abc123/'), true);
  assert.equal(isPublicInvitationPathname('/invitation/mariage-elie-alice-2026'), true);
  assert.equal(isPublicInvitationPathname('/invitation/mariage-elie-alice-2026/'), true);
  assert.equal(isPublicInvitationPathname('/animation-demo'), true);

  // Espaces privés strictement exclus de l'accès public
  assert.equal(isPublicInvitationPathname('/admin'), false);
  assert.equal(isPublicInvitationPathname('/admin/evenements'), false);
  assert.equal(isPublicInvitationPathname('/acces-prive'), false);
  assert.equal(isPublicInvitationPathname('/scanner'), false);
  assert.equal(isPublicInvitationPathname('/smart-scan'), false);
  assert.equal(isPublicInvitationPathname('/tableau-de-bord'), false);
  assert.equal(isPublicInvitationPathname('/evenements'), false);
  assert.equal(isPublicInvitationPathname('/invitations'), false);
  assert.equal(isPublicInvitationPathname('/equipe'), false);
  assert.equal(isPublicInvitationPathname('/parametres'), false);

  const routerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/routes/AppRouter.tsx'),
    'utf-8',
  );
  assert.ok(routerSrc.includes('path="/i/:token"'));
  assert.ok(routerSrc.includes('path="/invite/:token"'));
  assert.ok(routerSrc.includes('path="/invitation/:slug"'));
  assert.ok(routerSrc.includes('path="/admin"'));
  assert.ok(routerSrc.includes('path="/acces-prive"'));
  assert.ok(routerSrc.includes('path="/scanner"'));
  assert.ok(
    routerSrc.includes('[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]'),
    'Smart Scan doit être accessible à SUPER_ADMIN, EVENT_MANAGER et GATEKEEPER',
  );
}

function testOriginRewritesDevPreviewToPublicOrigin() {
  const fakeReq = {
    protocol: 'https',
    headers: {
      'x-forwarded-proto': 'https',
      'x-forwarded-host': 'ais-dev-t37qogtcbzdwjyz7zvvgaf-741157430281.europe-west1.run.app',
    },
    get: () => 'ais-dev-t37qogtcbzdwjyz7zvvgaf-741157430281.europe-west1.run.app',
  } as unknown as Request;

  assert.equal(
    resolvePublicOrigin(fakeReq),
    'https://ais-pre-t37qogtcbzdwjyz7zvvgaf-741157430281.europe-west1.run.app',
  );

  assert.equal(isValidInvitationOrEventLookupId('cn_gmGlqCmk7Y3XRUNjs8Sx'), true);
  assert.equal(isValidInvitationOrEventLookupId('mariage-elie-alice-123'), true);
  assert.equal(isValidInvitationOrEventLookupId('../admin'), false);
}

function testSocialCrawlerAndSlugFallbackUrls() {
  assert.equal(isSocialCrawlerUserAgent('WhatsApp/2.23.20.0 A'), true);
  assert.equal(isSocialCrawlerUserAgent('facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'), true);
  assert.equal(isSocialCrawlerUserAgent('Facebot'), true);

  const slugFallback = buildFallbackOgMetadata(
    'https://cayonexusinvitation.vercel.app',
    'mariage-elie-alice',
  );
  assert.equal(
    slugFallback.redirectUrl,
    'https://cayonexusinvitation.vercel.app/i/mariage-elie-alice',
  );
}

async function testExpressServerPublicAndPrivateGuards() {
  const app = createBaseApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    // Les routes API d'authentification / d'administration doivent toujours exiger un Bearer JWT valide
    const authRes = await fetch(`${base}/api/auth/session`);
    assert.equal(authRes.status, 401);

    const schemaRes = await fetch(`${base}/api/architecture/schema`);
    assert.equal(schemaRes.status, 401);

    const mediaSignRes = await fetch(`${base}/api/media/sign-upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(mediaSignRes.status, 401);

    // Le point de terminaison OG public répond sans authentification pour WhatsApp / Facebook
    const ogRes = await fetch(`${base}/api/og`, {
      headers: { 'user-agent': 'WhatsApp/2.23' },
    });
    assert.equal(ogRes.status, 200);
    const ogBody = await ogRes.text();
    assert.ok(ogBody.includes('<meta property="og:title"'));
    assert.equal(ogBody.includes('/connexion'), false);

    // renderInvitationHtmlWithOg fonctionne sans auth pour /i/:token et /invitation/:slug
    const fakeTokenReq = {
      params: { publicToken: 'cn_unknown_test_token_123456' },
      query: {},
      protocol: 'https',
      headers: { host: 'cayonexusinvitation.vercel.app' },
      get: (h: string) => (h.toLowerCase() === 'host' ? 'cayonexusinvitation.vercel.app' : ''),
    } as unknown as Request;
    const htmlToken = await renderInvitationHtmlWithOg(
      fakeTokenReq,
      path.resolve(process.cwd(), 'index.html'),
    );
    assert.ok(htmlToken.includes('og:title'));
    assert.equal(htmlToken.includes('/connexion'), false);

    const fakeSlugReq = {
      params: { slug: 'mariage-demo-2026' },
      query: {},
      protocol: 'https',
      headers: { host: 'cayonexusinvitation.vercel.app' },
      get: (h: string) => (h.toLowerCase() === 'host' ? 'cayonexusinvitation.vercel.app' : ''),
    } as unknown as Request;
    const htmlSlug = await renderInvitationHtmlWithOg(
      fakeSlugReq,
      path.resolve(process.cwd(), 'index.html'),
    );
    assert.ok(htmlSlug.includes('og:title'));
    assert.equal(htmlSlug.includes('/connexion'), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function main() {
  testPublicAndPrivateRouteClassification();
  testOriginRewritesDevPreviewToPublicOrigin();
  testSocialCrawlerAndSlugFallbackUrls();
  await testExpressServerPublicAndPrivateGuards();
  console.log('Tous les tests d’accès public & protection admin ont réussi (4/4).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
