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
  const migrationSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261207_smart_scan_rpc.sql'),
    'utf-8',
  );

  // 1) Vérification des 3 rôles autorisés côté routeur et navigation
  assert.ok(
    routerSrc.includes('[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]'),
    'AppRouter doit autoriser SUPER_ADMIN, EVENT_MANAGER et GATEKEEPER sur Smart Scan',
  );
  assert.ok(
    shellSrc.includes('[UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER]'),
    'AppShell doit afficher Smart Scan aux 3 rôles',
  );

  // 2) Vérification de la gestion des appareils scanner_devices dans SmartScanPage & studioService
  assert.ok(studioServiceSrc.includes('export async function listScannerDevices'));
  assert.ok(studioServiceSrc.includes('export async function registerScannerDevice'));
  assert.ok(studioServiceSrc.includes('export async function revokeScannerDevice'));
  assert.ok(smartScanSrc.includes('listScannerDevices'));
  assert.ok(smartScanSrc.includes('registerScannerDevice'));
  assert.ok(smartScanSrc.includes('revokeScannerDevice'));
  assert.ok(smartScanSrc.includes('scannerDeviceId: selectedDeviceId || undefined'));

  // 3) Vérification du contrôle d'événement, d'idempotence et de device dans validateEntryScan + RPC
  assert.ok(studioServiceSrc.includes('p_scanner_device_id: deviceUuid'));
  assert.ok(studioServiceSrc.includes('p_idempotency_key: idempotencyKey'));
  assert.ok(studioServiceSrc.includes("get_public_invitation_by_token"));
  assert.ok(migrationSrc.includes('FROM public.scanner_devices sd'));
  assert.ok(migrationSrc.includes('Cet appareil scanner est révoqué ou désactivé.'));
  assert.ok(migrationSrc.includes('Cet appareil scanner a expiré.'));
}

testSmartScanRolesAndDeviceWiring();
console.log('ALL_SMART_SCAN_DEVICE_AND_ROLE_WIRING_TESTS_PASSED (1/1)');
