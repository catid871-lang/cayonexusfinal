import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildInvitationMessage,
  buildInvitationShareUrl,
  buildWhatsAppShareUrl,
  checkInvitationMessageReadiness,
  normalizeWhatsAppPhone,
  resolveShareableAppOrigin,
} from '../src/lib/whatsappInvitation.ts';
import { assertAbsoluteHttpsCoverUrl } from '../src/services/eventPatchUtils.ts';
import sharp from 'sharp';
import {
  DEFAULT_EVENT_COVER_OG_HEIGHT,
  DEFAULT_EVENT_COVER_OG_PATH,
  DEFAULT_EVENT_COVER_OG_WIDTH,
  MIN_WHATSAPP_OG_HEIGHT,
  MIN_WHATSAPP_OG_WIDTH,
  buildEventDescriptionText,
  buildEventOgTitle,
  buildFallbackOgMetadata,
  buildWhatsappCroppedOgImageUrl,
  cropCoverImageToWhatsAppBanner,
  escapeHtmlText,
  inferImageMimeType,
  injectInvitationOgTagsIntoHtml,
  isAllowedDirectCoverUrl,
  isSocialCrawlerUserAgent,
  isValidPublicTokenFormat,
  normalizeRpcInvitationBundle,
  renderOgRedirectHtml,
} from '../server/services/invitationOgService.ts';
import type { CayoEventRecord } from '../src/types/domain.ts';

function readJpegDimensions(filePath: string): { width: number; height: number } {
  const data = fs.readFileSync(filePath);
  let i = 2;
  while (i < data.length) {
    if (data[i] !== 0xff) break;
    const marker = data[i + 1];
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = data.readUInt16BE(i + 5);
      const width = data.readUInt16BE(i + 7);
      return { width, height };
    }
    const segmentLength = data.readUInt16BE(i + 2);
    i += 2 + segmentLength;
  }
  throw new Error(`Impossible de lire les dimensions JPEG de ${filePath}`);
}

function makeSampleEvent(overrides: Partial<CayoEventRecord> = {}): CayoEventRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    organizationId: '33333333-3333-4333-8333-333333333333',
    ownerUid: '44444444-4444-4444-8444-444444444444',
    assignedStaffUids: ['44444444-4444-4444-8444-444444444444'],
    title: 'Mariage Moïse & Florence',
    publicSlug: 'mariage-moise-florence-123456',
    eventType: 'WEDDING',
    eventDate: '2026-11-27T15:00:00.000Z',
    venueName: 'Salle Royale',
    venueAddress: 'Commune de Kintambo Ref: Pont Makelele',
    venueCity: 'Kinshasa',
    status: 'published',
    coupleNames: 'Moïse Tshisekedi & Florence Nzinga',
    eventDateLabel: 'Le vendredi 27 novembre 2026',
    eventTimeLabel: '15h00',
    receptionVenue: 'Salle Royale',
    receptionAddress: 'Commune de Kintambo Ref: Pont Makelele',
    receptionTime: '15h00',
    ceremonyVenue: 'Paroisse Saint-Luc',
    ceremonyTime: '11h00',
    coverPhoto: '11111111-1111-4111-8111-111111111111/cover/cover-photo-01.jpg',
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

function testPersonalizedWhatsAppMessagesAreUniqueAndCacheBusted() {
  const event = makeSampleEvent({ coverVersion: 'v1001' });

  const linkA = buildInvitationShareUrl({
    origin: 'https://cayo.example.com',
    publicToken: 'cn_aaaaaaaaaaaaaaaaaaaaaaaaaaaa1111',
    event,
  });
  const linkB = buildInvitationShareUrl({
    origin: 'https://cayo.example.com',
    publicToken: 'cn_bbbbbbbbbbbbbbbbbbbbbbbbbbbb2222',
    event,
  });

  const msgA = buildInvitationMessage({
    guestName: '  Couple Mariam  ',
    coupleNames: `  ${event.coupleNames}  `,
    link: ` ${linkA} `,
  });

  const msgB = buildInvitationMessage({
    guestName: 'M. Kabasele',
    coupleNames: event.coupleNames,
    link: linkB,
  });

  assert.notEqual(msgA, msgB);
  assert.equal(
    msgA,
    [
      'Bonjour *Couple Mariam* 🌹,',
      '',
      'Ceci est votre invitation au mariage de *Moïse Tshisekedi & Florence Nzinga* 💍',
      '',
      'Cliquez sur le lien ci-dessous pour y accéder et confirmer votre présence.',
      '',
      '👇👇👇',
      'https://cayo.example.com/i/cn_aaaaaaaaaaaaaaaaaaaaaaaaaaaa1111?v=v1001',
    ].join('\n'),
  );
  assert.ok(msgB.startsWith('Bonjour *M. Kabasele* 🌹,'));
  assert.ok(msgB.endsWith('https://cayo.example.com/i/cn_bbbbbbbbbbbbbbbbbbbbbbbbbbbb2222?v=v1001'));

  // Quand le marié change la photo, le lien partagé doit changer automatiquement (cache-busting)
  const linkBefore = buildInvitationShareUrl({
    origin: 'https://cayonexusinvitation.vercel.app',
    publicToken: 'cn_gmGlqCmk7Y3XRUNjs8Sx',
    event: makeSampleEvent({ coverVersion: '1700000111' }),
  });
  const linkAfter = buildInvitationShareUrl({
    origin: 'https://cayonexusinvitation.vercel.app',
    publicToken: 'cn_gmGlqCmk7Y3XRUNjs8Sx',
    event: makeSampleEvent({ coverVersion: '1700000999' }),
  });
  assert.notEqual(linkBefore, linkAfter);
  assert.equal(linkBefore, 'https://cayonexusinvitation.vercel.app/i/cn_gmGlqCmk7Y3XRUNjs8Sx?v=1700000111');
  assert.equal(linkAfter, 'https://cayonexusinvitation.vercel.app/i/cn_gmGlqCmk7Y3XRUNjs8Sx?v=1700000999');

  assert.equal(
    resolveShareableAppOrigin('https://ais-dev-example123.us-west2.run.app/'),
    'https://ais-pre-example123.us-west2.run.app',
  );
  assert.equal(
    resolveShareableAppOrigin('https://cayo.example.com'),
    'https://cayo.example.com',
  );
}

function testEventTypeVariantsAndPhoneFormatting() {
  // Nom d'invité vide ou manquant -> "Bonjour," sans astérisques vides ni undefined
  const emptyGuestMsg = buildInvitationMessage({
    guestName: '   ',
    coupleNames: "Élodie & Jean-Luc d'Or",
    link: 'https://cayo.example.com/i/cn_cccccccccccccccccccccccccccc3333',
  });
  assert.ok(emptyGuestMsg.startsWith('Bonjour,\n\n'));
  assert.equal(emptyGuestMsg.includes('**'), false);
  assert.equal(emptyGuestMsg.includes('undefined'), false);
  assert.ok(emptyGuestMsg.includes("*Élodie & Jean-Luc d'Or* 💍"));
  assert.equal(emptyGuestMsg.includes('&amp;'), false);

  // Noms des mariés ou lien manquants -> bloquer la génération et signaler l'état
  assert.equal(
    buildInvitationMessage({
      guestName: 'Invité VIP',
      coupleNames: '   ',
      link: 'https://cayo.example.com/i/cn_cccccccccccccccccccccccccccc3333',
    }),
    '',
  );
  assert.equal(
    buildInvitationMessage({
      guestName: 'Invité VIP',
      coupleNames: 'Élodie & Jean-Luc',
      link: '',
    }),
    '',
  );
  assert.equal(buildInvitationShareUrl({ origin: 'https://cayo.example.com', publicToken: '  ' }), '');

  const missingCoupleReadiness = checkInvitationMessageReadiness({
    coupleNames: '',
    link: 'https://cayo.example.com/i/cn_1234',
  });
  assert.equal(missingCoupleReadiness.ready, false);
  assert.equal(missingCoupleReadiness.missingCoupleNames, true);
  assert.ok(missingCoupleReadiness.reason);

  const missingLinkReadiness = checkInvitationMessageReadiness({
    coupleNames: 'Élodie & Jean-Luc',
    link: '',
  });
  assert.equal(missingLinkReadiness.ready, false);
  assert.equal(missingLinkReadiness.missingLink, true);
  assert.ok(missingLinkReadiness.reason);

  assert.equal(normalizeWhatsAppPhone('+243 81 234 56 78'), '243812345678');
  assert.equal(normalizeWhatsAppPhone('00243812345678'), '243812345678');
  const waUrl = buildWhatsAppShareUrl('+243 81 234 56 78', emptyGuestMsg);
  assert.ok(waUrl.startsWith('https://wa.me/243812345678?text='));
  assert.equal(decodeURIComponent(waUrl.split('?text=')[1] ?? ''), emptyGuestMsg);
  assert.ok(buildWhatsAppShareUrl('', 'Bonjour').startsWith('https://wa.me/?text='));
}

function testOpenGraphHtmlInjectionAndPublicHttpsCoverValidation() {
  assert.equal(isValidPublicTokenFormat('cn_abcdefghijklmnopqrstuvwxyz123456'), true);
  assert.equal(isValidPublicTokenFormat('cn_gmGlqCmk7Y3XRUNjs8Sx'), true);
  assert.equal(isValidPublicTokenFormat('../secret'), false);
  assert.equal(isValidPublicTokenFormat('short'), false);

  assert.equal(
    assertAbsoluteHttpsCoverUrl(
      'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/111/cover/abc.jpg?v=123',
    ),
    'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/111/cover/abc.jpg?v=123',
  );
  assert.equal(assertAbsoluteHttpsCoverUrl('/default-event-cover.jpg'), '');
  assert.equal(assertAbsoluteHttpsCoverUrl('/apple-touch-icon.png'), '');
  assert.equal(assertAbsoluteHttpsCoverUrl('https://cayonexus.app/apple-touch-icon.png'), '');

  assert.equal(
    isAllowedDirectCoverUrl(
      'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/111/cover/abc.jpg?v=123',
      'https://hpmbyojbdhcfiohboafe.supabase.co',
    ),
    true,
  );
  assert.equal(isAllowedDirectCoverUrl('/relative/cover.jpg'), false);

  assert.equal(
    escapeHtmlText('A & "B" <script>alert(\'1\')</script>'),
    'A &amp; &quot;B&quot; &lt;script&gt;alert(&#39;1&#39;)&lt;/script&gt;',
  );

  const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
  assert.equal(
    indexHtml.includes('apple-touch-icon.png'),
    false,
    'index.html ne doit contenir aucune référence fixe au logo violet',
  );
  assert.equal(
    /property=["']og:image["']/i.test(indexHtml),
    false,
    'index.html ne doit pas fixer un og:image statique',
  );

  const injected = injectInvitationOgTagsIntoHtml(indexHtml, {
    title: 'Moïse & Florence · Kinshasa',
    description: 'Invitation pour Couple Mariam · Table : Grâce · 2 places autorisées',
    imageUrl:
      'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/1111/cover/abc.jpg?v=999',
    imageWidth: 1200,
    imageHeight: 630,
    imageAlt: 'Photo de couverture — Moïse & Florence',
    pageUrl: 'https://cayo.example.com/i/cn_abcdefghijklmnopqrstuvwxyz123456?v=999',
    redirectUrl: 'https://cayo.example.com/i/cn_abcdefghijklmnopqrstuvwxyz123456?v=999',
    siteName: 'Maison des Invitations · Cayo Nexus',
  });

  assert.ok(injected.includes('<title>Moïse &amp; Florence · Kinshasa</title>'));
  assert.ok(
    injected.includes('<meta property="og:title" content="Moïse &amp; Florence · Kinshasa" />'),
  );
  assert.ok(
    injected.includes(
      '<meta property="og:image" content="https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/1111/cover/abc.jpg?v=999" />',
    ),
  );
  assert.ok(injected.includes('<meta property="og:image:type" content="image/jpeg" />'));
  assert.ok(injected.includes('<meta property="og:image:width" content="1200" />'));
  assert.ok(injected.includes('<meta property="og:image:height" content="630" />'));
  assert.equal((injected.match(/property="og:title"/g) ?? []).length, 1);
  assert.equal((injected.match(/property="og:image"/g) ?? []).length, 1);

  assert.equal(
    buildEventOgTitle(
      { name: 'Mariage Elie & Alice', event_type: 'WEDDING' },
      { coupleNames: 'Elie & Alice' },
    ),
    'Invitation',
  );
  assert.equal(
    buildEventDescriptionText(
      { name: 'Mariage Elie & Alice', event_type: 'WEDDING', starts_at: '2026-12-30T15:00:00.000Z' },
      { coupleNames: 'Elie & Alice', venueCity: 'Kinshasa' },
      'Invitation pour Essaie · 1 place autorisée',
    ),
    '',
  );

  const minimalWhatsappHtml = renderOgRedirectHtml(
    {
      title: buildEventOgTitle({ name: 'Mariage Elie & Alice', event_type: 'WEDDING' }, {}),
      description: buildEventDescriptionText({ name: 'Mariage Elie & Alice', event_type: 'WEDDING' }, {}),
      imageUrl: 'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/1111/cover/abc.jpg?v=3',
      imageWidth: 1200,
      imageHeight: 630,
      imageAlt: 'Photo de couverture — Elie & Alice',
      pageUrl: 'https://cayoeventet.vercel.app/invite/test_code?v=3',
      redirectUrl: 'https://cayoeventet.vercel.app/invite/test_code?v=3',
      siteName: 'Maison des Invitations · Cayo Nexus',
    },
    { isCrawler: true },
  );
  assert.ok(minimalWhatsappHtml.includes('<meta property="og:title" content="Invitation" />'));
  assert.ok(minimalWhatsappHtml.includes('<meta property="og:description" content="" />'));
  assert.ok(
    minimalWhatsappHtml.includes(
      '<meta property="og:image" content="https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/1111/cover/abc.jpg?v=3" />',
    ),
  );
  assert.ok(minimalWhatsappHtml.includes('<meta property="og:image:width" content="1200" />'));
  assert.ok(minimalWhatsappHtml.includes('<meta property="og:image:height" content="630" />'));
  assert.ok(minimalWhatsappHtml.includes('<meta property="og:type" content="website" />'));
  assert.ok(minimalWhatsappHtml.includes('<meta name="twitter:card" content="summary_large_image" />'));
  assert.ok(
    minimalWhatsappHtml.includes(
      '<meta name="twitter:image" content="https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/1111/cover/abc.jpg?v=3" />',
    ),
  );
  assert.equal(inferImageMimeType('https://cdn.example.com/photo.png?v=1'), 'image/png');
  assert.equal(inferImageMimeType('https://cdn.example.com/photo.webp?v=1'), 'image/webp');
  assert.equal(isSocialCrawlerUserAgent('WhatsApp/2.23.20.0 A'), true);
  assert.equal(isSocialCrawlerUserAgent('Mozilla/5.0 Chrome/156.0.0.0'), false);
}

function testFlexibleRpcNormalization() {
  const flatBundle = normalizeRpcInvitationBundle({
    id: 'inv-1',
    event_id: '11111111-1111-4111-8111-111111111111',
    public_token: 'cn_gmGlqCmk7Y3XRUNjs8Sx',
    guest_name: 'Elie & Alice Guest',
    table_name: 'Honneur',
    max_entries: 2,
    event_name: 'Mariage Elie & Alice',
    couple_names: 'Elie & Alice',
    starts_at: '2026-12-30T15:00:00.000Z',
    venue_city: 'Kinshasa',
    cover_image_url:
      'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/111/cover/elie.jpg?v=42',
  });
  assert.ok(flatBundle);
  assert.equal(flatBundle.ev.name, 'Mariage Elie & Alice');
  assert.equal(
    flatBundle.ev.cover_image_url,
    'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/111/cover/elie.jpg?v=42',
  );
  assert.equal(flatBundle.inv?.guest_name, 'Elie & Alice Guest');
  assert.equal(flatBundle.inv?.table_name, 'Honneur');
}

function testDefaultCoverImageDimensionsAndApiOgRedirect() {
  const defaultAssetPath = path.resolve(
    process.cwd(),
    'public',
    DEFAULT_EVENT_COVER_OG_PATH.replace(/^\/+/, ''),
  );
  assert.ok(fs.existsSync(defaultAssetPath), 'Image par défaut introuvable dans public/');
  assert.ok(!DEFAULT_EVENT_COVER_OG_PATH.includes('icon.svg'));
  assert.ok(!DEFAULT_EVENT_COVER_OG_PATH.includes('apple-touch-icon'));
  assert.ok(!DEFAULT_EVENT_COVER_OG_PATH.includes('pwa-'));

  const stats = fs.statSync(defaultAssetPath);
  assert.ok(
    stats.size <= 300 * 1024,
    `L’image par défaut dépasse la cible idéale de 300 Ko (${stats.size} octets)`,
  );

  const dims = readJpegDimensions(defaultAssetPath);
  assert.ok(
    dims.width >= MIN_WHATSAPP_OG_WIDTH,
    `Largeur attendue >= ${MIN_WHATSAPP_OG_WIDTH}, reçu ${dims.width}`,
  );
  assert.ok(
    dims.height >= MIN_WHATSAPP_OG_HEIGHT,
    `Hauteur attendue >= ${MIN_WHATSAPP_OG_HEIGHT}, reçu ${dims.height}`,
  );
  assert.equal(dims.width, DEFAULT_EVENT_COVER_OG_WIDTH);
  assert.equal(dims.height, DEFAULT_EVENT_COVER_OG_HEIGHT);

  const fallbackMeta = buildFallbackOgMetadata(
    'https://cayonexusinvitation.vercel.app',
    'cn_gmGlqCmk7Y3XRUNjs8Sx',
    'v77',
  );
  assert.equal(
    fallbackMeta.imageUrl,
    'https://cayonexusinvitation.vercel.app/default-event-cover.jpg?v=v77',
  );
  assert.equal(
    fallbackMeta.redirectUrl,
    'https://cayonexusinvitation.vercel.app/i/cn_gmGlqCmk7Y3XRUNjs8Sx?v=v77',
  );

  const sampleMeta = {
    title: 'Invitation de mariage – Elie & Alice',
    description: 'Elie & Alice vous invitent à célébrer leur union · 30 décembre 2026 - Kinshasa',
    imageUrl: 'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/cover.jpg?v=77',
    imageWidth: 1200,
    imageHeight: 630,
    imageAlt: 'Photo de couverture — Elie & Alice',
    pageUrl: 'https://cayonexusinvitation.vercel.app/i/cn_gmGlqCmk7Y3XRUNjs8Sx?v=77',
    redirectUrl: 'https://cayonexusinvitation.vercel.app/i/cn_gmGlqCmk7Y3XRUNjs8Sx?v=77',
    siteName: 'Maison des Invitations · Cayo Nexus',
  };

  const botOgHtml = renderOgRedirectHtml(sampleMeta, { isCrawler: true });
  assert.ok(
    botOgHtml.includes('<meta property="og:title" content="Invitation de mariage – Elie &amp; Alice" />'),
  );
  assert.ok(
    botOgHtml.includes(
      '<meta property="og:description" content="Elie &amp; Alice vous invitent à célébrer leur union · 30 décembre 2026 - Kinshasa" />',
    ),
  );
  assert.ok(
    botOgHtml.includes(
      '<meta property="og:image" content="https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/cover.jpg?v=77" />',
    ),
  );
  assert.ok(botOgHtml.includes('<meta property="og:image:type" content="image/jpeg" />'));
  assert.ok(
    botOgHtml.includes(
      '<meta http-equiv="refresh" content="0;url=https://cayonexusinvitation.vercel.app/i/cn_gmGlqCmk7Y3XRUNjs8Sx?v=77" />',
    ),
    'Le HTML OG doit inclure <meta http-equiv="refresh"> vers la vraie page',
  );
  assert.equal(
    botOgHtml.includes('window.location.replace'),
    false,
    'La réponse destinée aux robots ne doit pas injecter de redirection JS',
  );

  const humanOgHtml = renderOgRedirectHtml(sampleMeta, { isCrawler: false });
  assert.ok(
    humanOgHtml.includes(
      '<meta http-equiv="refresh" content="0;url=https://cayonexusinvitation.vercel.app/i/cn_gmGlqCmk7Y3XRUNjs8Sx?v=77" />',
    ),
  );
  assert.ok(humanOgHtml.includes('window.location.replace'));
}

function testVercelBotRewriteConfiguration() {
  const vercelRaw = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf-8');
  const vercelCfg = JSON.parse(vercelRaw) as {
    rewrites?: Array<{
      source: string;
      destination: string;
      has?: Array<{ type: string; key: string; value: string }>;
    }>;
  };
  assert.ok(Array.isArray(vercelCfg.rewrites));
  const botRule = vercelCfg.rewrites.find((r) => r.source === '/i/:token' && Boolean(r.has));
  assert.ok(botRule, 'Règle bot /i/:token manquante dans vercel.json');
  assert.equal(botRule.destination, '/api/og?token=:token');
  const uaHeader = botRule.has?.find((h) => h.key.toLowerCase() === 'user-agent');
  assert.ok(uaHeader);
  assert.ok(new RegExp(uaHeader.value).test('WhatsApp/2.23'));
  assert.ok(new RegExp(uaHeader.value).test('facebookexternalhit/1.1'));
  assert.ok(new RegExp(uaHeader.value).test('Facebot'));
  assert.ok(new RegExp(uaHeader.value).test('Twitterbot/1.0'));
  assert.ok(new RegExp(uaHeader.value).test('TelegramBot'));
  assert.ok(new RegExp(uaHeader.value).test('LinkedInBot/1.0'));
  assert.ok(new RegExp(uaHeader.value).test('Slackbot-LinkExpanding 1.0'));
  assert.equal(
    new RegExp(uaHeader.value).test('Mozilla/5.0 (Linux; Android 10) Chrome/156.0.0.0 Mobile Safari/537.36'),
    false,
  );
  const browserInvitationRule = vercelCfg.rewrites.find((r) => r.source === '/i/:token' && !r.has);
  assert.ok(browserInvitationRule);
  assert.equal(browserInvitationRule.destination, '/api/index?token=:token');

  const slugBotRule = vercelCfg.rewrites.find((r) => r.source === '/invitation/:slug' && Boolean(r.has));
  assert.ok(slugBotRule, 'Règle bot /invitation/:slug manquante dans vercel.json');
  assert.equal(slugBotRule.destination, '/api/og?slug=:slug');

  const slugBrowserRule = vercelCfg.rewrites.find((r) => r.source === '/invitation/:slug' && !r.has);
  assert.ok(slugBrowserRule, 'Règle navigateur /invitation/:slug manquante dans vercel.json');
  assert.equal(slugBrowserRule.destination, '/api/index?slug=:slug');
}

async function testApiOgServerlessRoutingHandlesRewrittenPaths() {
  const { default: ogApp } = await import('../api/og.ts');
  const server = ogApp.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', () => resolve());
    server.once('error', (err) => reject(err));
  });
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const base = `http://127.0.0.1:${addr.port}`;

    // Un token inexistant doit renvoyer 404
    const resUnknownToken = await fetch(
      `${base}/api/og?token=cn_unknownTokenNotInDatabase12345`,
      {
        headers: {
          host: 'cayonexusinvitation.vercel.app',
          'user-agent': 'WhatsApp/2.23',
        },
      },
    );
    assert.equal(resUnknownToken.status, 404);
    const htmlUnknown = await resUnknownToken.text();
    assert.ok(htmlUnknown.includes('Invitation introuvable'));

    // Sans token/event_id, la route /api/og renvoie la page OG de repli en 200 avec meta refresh
    const resBareOg = await fetch(`${base}/api/og`, {
      headers: {
        host: 'cayonexusinvitation.vercel.app',
        'user-agent': 'WhatsApp/2.23',
      },
    });
    assert.equal(resBareOg.status, 200);
    const htmlBareOg = await resBareOg.text();
    assert.ok(htmlBareOg.includes('<meta property="og:image"'));
    assert.ok(htmlBareOg.includes('<meta property="og:image:type"'));
    assert.ok(htmlBareOg.includes('<meta property="og:title"'));
    assert.ok(htmlBareOg.includes('<meta property="og:description"'));
    assert.ok(htmlBareOg.includes('http-equiv="refresh"'));

    const resEventUnknown = await fetch(`${base}/api/og?event_id=11111111-1111-4111-8111-111111111111`, {
      headers: { host: 'cayonexusinvitation.vercel.app' },
    });
    assert.equal(resEventUnknown.status, 404);

    // En mode image sans résultat Supabase, /api/og?mode=image redirige proprement vers l'image par défaut 1200x630
    const resImageModeFallback = await fetch(`${base}/api/og?mode=image&v=4`, {
      redirect: 'manual',
      headers: { host: 'cayoeventet.vercel.app' },
    });
    assert.equal(resImageModeFallback.status, 302);
    const fallbackLocation = resImageModeFallback.headers.get('location') ?? '';
    assert.ok(
      fallbackLocation.startsWith('https://') &&
        fallbackLocation.endsWith('/default-event-cover.jpg?v=4'),
      `Redirection inattendue : ${fallbackLocation}`,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function testWhatsappLandscapeBannerCropAndImageMode() {
  // 1) Vérifie l'URL dédiée au recadrage WhatsApp 1200x630
  const croppedUrl = buildWhatsappCroppedOgImageUrl('https://cayoeventet.vercel.app', {
    token: 'cn_test_token_1234',
    versionParam: '4',
  });
  assert.equal(
    croppedUrl,
    'https://cayoeventet.vercel.app/api/og?mode=image&token=cn_test_token_1234&v=4',
  );

  // 2) Génère une image portrait verticale 1080x1350 avec une zone claire en haut (visages)
  //    et une zone sombre en bas, puis vérifie le recadrage 1200x630 centré haut/visages.
  const portraitBuffer = await sharp({
    create: {
      width: 1080,
      height: 1350,
      channels: 3,
      background: { r: 28, g: 24, b: 30 },
    },
  })
    .composite([
      {
        input: await sharp({
          create: {
            width: 420,
            height: 280,
            channels: 3,
            background: { r: 235, g: 195, b: 170 },
          },
        })
          .png()
          .toBuffer(),
        left: 330,
        top: 180,
      },
    ])
    .jpeg({ quality: 90 })
    .toBuffer();

  const bannerBuffer = await cropCoverImageToWhatsAppBanner(portraitBuffer);
  const bannerMeta = await sharp(bannerBuffer).metadata();
  assert.equal(bannerMeta.format, 'jpeg');
  assert.equal(bannerMeta.width, 1200);
  assert.equal(bannerMeta.height, 630);
  assert.ok(bannerBuffer.byteLength < 300 * 1024);

  // Vérifie que la zone centrale supérieure claire (visage) est bien conservée dans la bannière recadrée
  const centerCropBuffer = await sharp(bannerBuffer)
    .extract({ left: 500, top: 200, width: 200, height: 150 })
    .toBuffer();
  const centerSample = await sharp(centerCropBuffer).stats();
  assert.ok(centerSample.channels[0].mean > 150, 'Le recadrage doit préserver le haut/visage du portrait');

  // 3) Vérifie aussi qu'une image paysage 1600x900 est recadrée proprement en 1200x630
  const landscapeBuffer = await sharp({
    create: {
      width: 1600,
      height: 900,
      channels: 3,
      background: { r: 90, g: 70, b: 60 },
    },
  })
    .jpeg()
    .toBuffer();

  const landscapeBanner = await cropCoverImageToWhatsAppBanner(landscapeBuffer);
  const landscapeMeta = await sharp(landscapeBanner).metadata();
  assert.equal(landscapeMeta.width, 1200);
  assert.equal(landscapeMeta.height, 630);
}

function testWhatsappBannerRestorationAndMultiStyleSupport() {
  const ogServiceSource = fs.readFileSync(
    path.resolve(process.cwd(), 'server/services/invitationOgService.ts'),
    'utf8',
  );
  const ogRouteSource = fs.readFileSync(
    path.resolve(process.cwd(), 'server/routes/og.ts'),
    'utf8',
  );
  const vercelRaw = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8');
  const vercelCfg = JSON.parse(vercelRaw) as {
    functions?: Record<string, { maxDuration?: number; memory?: number }>;
    rewrites?: Array<{ source: string; destination: string; has?: unknown[] }>;
  };

  assert.equal(
    /^import\s+sharp\s+from\s+['"]sharp['"]/m.test(ogServiceSource),
    false,
    'invitationOgService.ts ne doit pas importer sharp statiquement au niveau module',
  );
  assert.ok(
    ogServiceSource.includes("import jpegJs from 'jpeg-js'"),
    'invitationOgService.ts doit conserver le repli pure-JS jpeg-js',
  );
  assert.ok(
    ogServiceSource.includes('!imageInfo.isDefault && !options?.preserveRawImageUrl') &&
      ogServiceSource.includes('buildWhatsappCroppedOgImageUrl('),
    'og:image doit utiliser la bannière recadrée 1200x630 (/api/og?mode=image) pour WhatsApp',
  );
  assert.ok(
    !ogRouteSource.includes('res.redirect(302, rawCoverUrl)'),
    'server/routes/og.ts ne doit jamais rediriger vers la photo portrait brute',
  );
  assert.ok(ogServiceSource.includes('designCfg.storyPhoto'));
  assert.ok(ogServiceSource.includes('designCfg.backgroundImagePath'));

  assert.ok(vercelCfg.functions?.['api/og.ts'], 'Configuration Vercel api/og.ts manquante');
  assert.ok(
    vercelCfg.rewrites?.some((r) => r.source === '/api/og/(.*)' && r.destination === '/api/og'),
    'Rewrite /api/og/(.*) manquante dans vercel.json',
  );
  assert.ok(
    vercelCfg.rewrites?.some((r) => r.source === '/invite/:token' && Boolean(r.has)),
    'Règle bot /invite/:token manquante dans vercel.json',
  );

  // Vérifie la normalisation d'un bundle RPC Prestige Wedding (storyPhoto + coverOgSignedUrl)
  const prestigeBundle = normalizeRpcInvitationBundle({
    event_snapshot: {
      id: '22222222-2222-4222-8222-222222222222',
      title: 'Mariage Prestige Test',
      templateKey: 'prestige_wedding',
      coverOgSignedUrl:
        'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/222/cover/prestige.jpg',
      storyPhoto: '22222222-2222-4222-8222-222222222222/story/portrait.jpg',
    },
    invitation: {
      id: 'inv-prestige-1',
      public_token: 'cn_prestigeToken1234567890',
      guest_name: 'Invité Prestige',
      status: 'active',
    },
  });
  assert.ok(prestigeBundle);
  assert.equal(
    prestigeBundle.ev.cover_image_url,
    'https://hpmbyojbdhcfiohboafe.supabase.co/storage/v1/object/public/event-covers/222/cover/prestige.jpg',
  );
  const prestigeDesign = prestigeBundle.ev.design_config as Record<string, unknown>;
  assert.equal(prestigeDesign.templateKey, 'prestige_wedding');
  assert.equal(
    prestigeDesign.storyPhoto,
    '22222222-2222-4222-8222-222222222222/story/portrait.jpg',
  );
}

async function main() {
  testPersonalizedWhatsAppMessagesAreUniqueAndCacheBusted();
  testEventTypeVariantsAndPhoneFormatting();
  testOpenGraphHtmlInjectionAndPublicHttpsCoverValidation();
  testFlexibleRpcNormalization();
  testDefaultCoverImageDimensionsAndApiOgRedirect();
  testVercelBotRewriteConfiguration();
  testWhatsappBannerRestorationAndMultiStyleSupport();
  await testApiOgServerlessRoutingHandlesRewrittenPaths();
  await testWhatsappLandscapeBannerCropAndImageMode();
  console.log('Tous les tests WhatsApp personnalisé + OpenGraph + Vercel ont réussi (9/9).');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
