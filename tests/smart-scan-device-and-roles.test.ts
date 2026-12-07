import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function testSmartScanRolesAndDeviceWiring() {
  const routerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/routes/AppRouter.tsx'),
    'utf-8',
  );
  const shellSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/layouts/AppShell.tsx'),
    'utf-8',
  );
  const smartScanSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/pages/SmartScanPage.tsx'),
    'utf-8',
  );
  const studioServiceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/services/studioService.ts'),
    'utf-8',
  );
  const domainSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/types/domain.ts'),
    'utf-8',
  );
  const syncMigrationSrc = fs.readFileSync(
    path.resolve(
      process.cwd(),
      'supabase/migrations/20261208_sync_scanner_devices_and_validate_entry_scan.sql',
    ),
    'utf-8',
  );
  const viteConfigSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'vite.config.ts'),
    'utf-8',
  );
  const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf-8');
  const pwaUpdateSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/lib/pwaUpdate.ts'),
    'utf-8',
  );
  const pwaBannerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/PWAUpdateBanner.tsx'),
    'utf-8',
  );
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const vercelSrc = fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf-8');

  // 1) Vérification des 3 rôles autorisés côté routeur et navigation
  assert.ok(
    routerSrc.includes('[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]'),
    'AppRouter doit autoriser SUPER_ADMIN, EVENT_MANAGER et GATEKEEPER sur Smart Scan',
  );
  assert.ok(
    shellSrc.includes('[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]'),
    'AppShell doit afficher Smart Scan aux 3 rôles',
  );

  // 2) Problème 1 : scanner_devices aligné strictement sur device_label & user_uid (sans insertions multi-colonnes supposées)
  assert.ok(domainSrc.includes('deviceLabel: string;'));
  assert.ok(studioServiceSrc.includes('device_label'));
  assert.ok(!studioServiceSrc.includes('assigned_user_uid'));
  assert.ok(!studioServiceSrc.includes('candidatePayloads'));
  assert.ok(
    studioServiceSrc.includes(
      "select('id, event_id, user_uid, device_label, status, expires_at, created_at')",
    ),
  );
  assert.ok(smartScanSrc.includes('dev.deviceLabel'));

  // 3) Problèmes 2 & 3 : RPC register_scanner_device + validate_entry_scan(uuid) sans surcharge text
  assert.ok(studioServiceSrc.includes("supabase.rpc('register_scanner_device'"));
  assert.ok(
    syncMigrationSrc.includes(
      'CREATE OR REPLACE FUNCTION public.validate_entry_scan(\n  p_token text,\n  p_scanner_device_id uuid DEFAULT NULL',
    ),
  );
  assert.ok(
    syncMigrationSrc.includes('CREATE OR REPLACE FUNCTION public.register_scanner_device('),
  );
  assert.ok(
    syncMigrationSrc.includes('prevent_revoked_scanner_device_reactivation'),
  );
  assert.ok(
    syncMigrationSrc.includes('scanner_devices_select_authorized') &&
      syncMigrationSrc.includes('scanner_devices_insert_managers') &&
      syncMigrationSrc.includes('scanner_devices_update_managers'),
  );
  assert.ok(syncMigrationSrc.includes("v_user_role = 'GATEKEEPER'"));
  assert.ok(syncMigrationSrc.includes('Cet appareil scanner a été révoqué.'));
  assert.ok(syncMigrationSrc.includes('Cet appareil scanner a expiré.'));

  // 4) Problème 4 : contrat complet SmartScanResult (validated_total, entries_accepted, entries_requested, log_id, replayed)
  for (const field of [
    'validatedTotal: number;',
    'entriesAccepted: number;',
    'entriesRequested: number;',
    'logId: string | null;',
    'replayed: boolean;',
  ]) {
    assert.ok(studioServiceSrc.includes(field), `SmartScanResult doit contenir ${field}`);
  }
  for (const sqlField of [
    "'validated_total'",
    "'entries_accepted'",
    "'entries_requested'",
    "'max_entries'",
    "'outcome'",
    "'log_id'",
    "'replayed'",
  ]) {
    assert.ok(syncMigrationSrc.includes(sqlField), `RPC SQL doit retourner ${sqlField}`);
  }
  assert.ok(studioServiceSrc.includes('payloadRaw.validated_total'));
  assert.ok(smartScanSrc.includes('res.validatedTotal'));
  assert.ok(smartScanSrc.includes('Rejeu idempotent'));

  // 5) Problème 5 : cycle complet de mise à jour PWA
  assert.ok(viteConfigSrc.includes('cleanupOutdatedCaches: true'));
  assert.ok(viteConfigSrc.includes('clientsClaim: true'));
  assert.ok(pwaUpdateSrc.includes("from 'virtual:pwa-register'"));
  assert.ok(pwaUpdateSrc.includes('onNeedRefresh'));
  assert.ok(pwaUpdateSrc.includes('SKIP_WAITING'));
  assert.ok(pwaUpdateSrc.includes('controllerchange'));
  assert.ok(mainSrc.includes('initPwaServiceWorker'));
  assert.ok(pwaBannerSrc.includes('Nouvelle version disponible'));
  assert.ok(pwaBannerSrc.includes('applyPwaUpdate'));
  assert.ok(appSrc.includes('PWAUpdateBanner'));

  // 6) Problème 6 : configuration Vercel
  const vercelJson = JSON.parse(vercelSrc) as {
    buildCommand?: string;
    outputDirectory?: string;
    env?: Record<string, string>;
    build?: { env?: Record<string, string> };
  };
  assert.equal(vercelJson.buildCommand, 'npm run build');
  assert.equal(vercelJson.outputDirectory, 'dist');
  assert.ok(vercelJson.env?.VITE_SUPABASE_URL);
  assert.ok(vercelJson.env?.VITE_SUPABASE_PUBLISHABLE_KEY);
  assert.ok(vercelJson.build?.env?.VITE_SUPABASE_URL);
  assert.ok(vercelJson.build?.env?.VITE_SUPABASE_PUBLISHABLE_KEY);
}

testSmartScanRolesAndDeviceWiring();
console.log('ALL_SMART_SCAN_DEVICE_AND_ROLE_WIRING_TESTS_PASSED (1/1)');
