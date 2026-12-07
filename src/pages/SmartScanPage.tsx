import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { EventSelectorBar } from '../components/EventSelectorBar';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useAuth } from '../hooks/useAuth';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import { readSafeStorageItem, writeSafeStorageItem } from '../lib/supabase/client';
import { formatDateTimeFr } from '../lib/utils';
import {
  listEventStaffAssignments,
  listEvents,
  listScanLogs,
  listScannerDevices,
  listStaffUsers,
  registerScannerDevice,
  revokeScannerDevice,
  validateEntryScan,
  type SmartScanResult,
} from '../services/studioService';
import {
  ROLE_LABELS,
  UserRole,
  type CayoEventRecord,
  type EventStaffRecord,
  type ScanLogRecord,
  type ScanOutcome,
  type ScannerDeviceRecord,
  type StaffUserProfile,
} from '../types/domain';

const OUTCOME_LABELS: Record<ScanOutcome, string> = {
  VALID: 'Entrée validée',
  PARTIAL_ENTRY: 'Entrée partielle validée',
  ALREADY_USED: 'Déjà utilisée',
  REVOKED: 'Révoquée',
  INVALID: 'Invalide',
};

const DEVICE_STORAGE_PREFIX = 'cayo-nexus:scanner-device:';

function isDeviceExpired(device: ScannerDeviceRecord): boolean {
  if (device.status === 'expired') return true;
  if (!device.expiresAt) return false;
  const ts = new Date(device.expiresAt).getTime();
  return !Number.isNaN(ts) && ts <= Date.now();
}

function isDeviceActiveAndValid(device: ScannerDeviceRecord): boolean {
  return device.status === 'active' && !isDeviceExpired(device);
}

export const SmartScanPage: React.FC = () => {
  const { profile } = useAuth();
  const canManageDevices =
    profile?.role === UserRole.SUPER_ADMIN || profile?.role === UserRole.EVENT_MANAGER;

  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [scanLogs, setScanLogs] = useState<ScanLogRecord[]>([]);
  const [scannerDevices, setScannerDevices] = useState<ScannerDeviceRecord[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [newDeviceLabel, setNewDeviceLabel] = useState('');
  const [newDeviceUserUid, setNewDeviceUserUid] = useState('');
  const [newDeviceTtlHours, setNewDeviceTtlHours] = useState<string>('24');
  const [registeringDevice, setRegisteringDevice] = useState(false);
  const [eventStaffList, setEventStaffList] = useState<EventStaffRecord[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<Record<string, StaffUserProfile>>({});

  const [loadingEvents, setLoadingEvents] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [manualCode, setManualCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lastResult, setLastResult] = useState<SmartScanResult | null>(null);

  // Caméra QR en direct
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const busyScanRef = useRef(false);

  useEffect(() => {
    const loadEvents = async () => {
      setLoadingEvents(true);
      try {
        const list = await listEvents();
        setEvents(list);
        if (list.length > 0) setSelectedEventId(list[0].id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement.');
      } finally {
        setLoadingEvents(false);
      }
    };
    void loadEvents();
  }, []);

  const loadLogs = useCallback(async (eventId: string) => {
    if (!eventId) return;
    try {
      const logs = await listScanLogs(eventId, 40);
      setScanLogs(logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les scans.');
    }
  }, []);

  const loadDevices = useCallback(async (eventId: string) => {
    if (!eventId) return;
    setLoadingDevices(true);
    setDeviceError(null);
    try {
      const devices = await listScannerDevices(eventId);
      setScannerDevices(devices);
      const savedId = readSafeStorageItem(`${DEVICE_STORAGE_PREFIX}${eventId}`) || '';
      const matchedSaved = devices.find((d) => d.id === savedId);
      if (matchedSaved && isDeviceActiveAndValid(matchedSaved)) {
        setSelectedDeviceId(matchedSaved.id);
      } else {
        const firstValid = devices.find((d) => isDeviceActiveAndValid(d));
        const nextId = firstValid?.id ?? matchedSaved?.id ?? devices[0]?.id ?? '';
        setSelectedDeviceId(nextId);
        if (nextId) {
          writeSafeStorageItem(`${DEVICE_STORAGE_PREFIX}${eventId}`, nextId);
        }
      }
    } catch (err) {
      setScannerDevices([]);
      setDeviceError(
        err instanceof Error ? err.message : 'Impossible de charger les appareils enregistrés.',
      );
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      setLastResult(null);
      void loadLogs(selectedEventId);
      void loadDevices(selectedEventId);
    }
  }, [selectedEventId, loadLogs, loadDevices]);

  useEffect(() => {
    if (!selectedEventId || !canManageDevices) {
      setEventStaffList([]);
      return;
    }
    let cancelled = false;
    const loadAssignableStaff = async () => {
      try {
        const [assignments, users] = await Promise.all([
          listEventStaffAssignments(selectedEventId).catch(() => [] as EventStaffRecord[]),
          profile?.role === UserRole.SUPER_ADMIN
            ? listStaffUsers().catch(() => [] as StaffUserProfile[])
            : Promise.resolve([] as StaffUserProfile[]),
        ]);
        if (cancelled) return;
        setEventStaffList(assignments.filter((a) => a.status === 'active'));
        if (users.length > 0) {
          const byUid: Record<string, StaffUserProfile> = {};
          for (const u of users) byUid[u.uid] = u;
          setStaffDirectory(byUid);
        }
        setNewDeviceUserUid((prev) => prev || profile?.uid || '');
      } catch {
        // Ignorer si accès restreint
      }
    };
    void loadAssignableStaff();
    return () => {
      cancelled = true;
    };
  }, [selectedEventId, canManageDevices, profile?.role, profile?.uid]);

  useSupabaseRealtimeSync({
    channelKey: `smartscan:${selectedEventId || 'none'}`,
    enabled: Boolean(selectedEventId),
    tables: selectedEventId
      ? [
          { table: 'scan_logs', filter: `event_id=eq.${selectedEventId}` },
          { table: 'invitations', filter: `event_id=eq.${selectedEventId}` },
          { table: 'scanner_devices', filter: `event_id=eq.${selectedEventId}` },
        ]
      : [],
    onSync: (changedTables) => {
      if (changedTables.includes('scanner_devices')) {
        void loadDevices(selectedEventId);
      }
      return loadLogs(selectedEventId);
    },
  });

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const selectedDevice = scannerDevices.find((d) => d.id === selectedDeviceId) ?? null;
  const hasActiveValidDevice = Boolean(selectedDevice && isDeviceActiveAndValid(selectedDevice));

  const processScanCode = useCallback(
    async (rawCode: string) => {
      if (!selectedEventId || busyScanRef.current) return;
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      if (!selectedDevice || !isDeviceActiveAndValid(selectedDevice)) {
        setError(
          canManageDevices
            ? 'Sélectionnez ou enregistrez un terminal Smart Scan actif avant de scanner.'
            : 'Aucun terminal Smart Scan actif n’est autorisé pour cet événement. Demandez à un responsable d’en enregistrer un.',
        );
        return;
      }

      const now = Date.now();
      if (
        lastScannedRef.current.code === trimmed &&
        now - lastScannedRef.current.at < 3500
      ) {
        return;
      }
      lastScannedRef.current = { code: trimmed, at: now };
      busyScanRef.current = true;
      setScanning(true);
      setError(null);

      try {
        const result = await validateEntryScan({
          eventId: selectedEventId,
          rawCodeOrToken: trimmed,
          scannerDeviceId: selectedDevice.id,
        });
        setLastResult(result);
        await loadLogs(selectedEventId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Échec lors du contrôle d’entrée.');
      } finally {
        setScanning(false);
        busyScanRef.current = false;
      }
    },
    [selectedEventId, selectedDevice, canManageDevices, loadLogs],
  );

  const handleSelectDevice = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    if (selectedEventId) {
      writeSafeStorageItem(`${DEVICE_STORAGE_PREFIX}${selectedEventId}`, deviceId);
    }
  };

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setRegisteringDevice(true);
    setDeviceError(null);
    try {
      const ttlHours = Number(newDeviceTtlHours);
      const effectiveHours = Number.isFinite(ttlHours) && ttlHours > 0 ? ttlHours : 24;
      const expiresAtIso = new Date(Date.now() + effectiveHours * 3600 * 1000).toISOString();

      const created = await registerScannerDevice({
        eventId: selectedEventId,
        deviceLabel: newDeviceLabel.trim() || `Poste ${profile?.displayName || 'Smart Scan'}`,
        userUid: newDeviceUserUid || profile?.uid,
        expiresAtIso,
      });
      setNewDeviceLabel('');
      await loadDevices(selectedEventId);
      handleSelectDevice(created.id);
    } catch (err) {
      setDeviceError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer cet appareil.',
      );
    } finally {
      setRegisteringDevice(false);
    }
  };

  const handleRevokeDevice = async (deviceId: string) => {
    if (!selectedEventId) return;
    setDeviceError(null);
    try {
      await revokeScannerDevice(deviceId, selectedEventId);
      await loadDevices(selectedEventId);
    } catch (err) {
      setDeviceError(
        err instanceof Error ? err.message : 'Impossible de révoquer cet appareil.',
      );
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Votre navigateur ne supporte pas l’accès caméra direct. Utilisez le code court ci-dessous.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play();

        const tick = () => {
          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || !streamRef.current) return;

          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (code?.data) {
                void processScanCode(code.data);
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }, 60);
    } catch {
      setCameraError(
        'Accès caméra refusé ou indisponible. Vous pouvez saisir le code court manuellement.',
      );
      stopCamera();
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await processScanCode(manualCode);
    setManualCode('');
  };

  const renderOutcomeCard = (res: SmartScanResult) => {
    const isSuccess = res.outcome === 'VALID' || res.outcome === 'PARTIAL_ENTRY';
    const isAlreadyUsed = res.outcome === 'ALREADY_USED' || res.outcome === 'REVOKED';

    const styleClass = isSuccess
      ? 'border-[#16A34A] bg-[#F0FDF4] text-[#14532D]'
      : isAlreadyUsed
        ? 'border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]'
        : 'border-[#D97706] bg-[#FFFBEB] text-[#78350F]';

    const Icon = isSuccess
      ? CheckCircle2
      : isAlreadyUsed
        ? XCircle
        : AlertTriangle;

    return (
      <div className={`rounded-xl border-2 p-5 space-y-2 ${styleClass}`} role="status">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Icon className="h-6 w-6 shrink-0" />
            <span className="text-base font-bold">{OUTCOME_LABELS[res.outcome]}</span>
            {res.replayed && (
              <span className="rounded bg-black/10 px-2 py-0.5 text-[11px] font-semibold">
                Rejeu idempotent
              </span>
            )}
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums">
            {res.validatedTotal}/{res.maxEntries}
          </span>
        </div>
        <p className="text-sm font-medium">{res.message}</p>
        <div className="pt-2 border-t border-black/10 flex flex-wrap gap-4 text-xs">
          <span>
            Invité : <strong>{res.guestName}</strong>
          </span>
          {res.tableName && (
            <span>
              Table : <strong>{res.tableName}</strong>
            </span>
          )}
          {res.shortCode && (
            <span className="font-mono">
              Code : <strong>{res.shortCode}</strong>
            </span>
          )}
          <span className="font-mono tabular-nums">
            Acceptées : <strong>+{res.entriesAccepted}/{res.entriesRequested}</strong>
          </span>
          {res.logId && (
            <span className="font-mono">
              Journal : <strong>{res.logId.slice(0, 8)}…</strong>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <EventSelectorBar
        events={events}
        selectedEventId={selectedEventId}
        onSelectEvent={(id) => {
          stopCamera();
          setSelectedEventId(id);
        }}
        loading={loadingEvents}
        label="Événement contrôlé à l’entrée"
      />

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      {selectedEventId && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Console de scan */}
          <section className="lg:col-span-5 rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#6B35C4]" />
                <h2 className="text-sm font-semibold text-[#111115]">
                  Contrôle d’accès Smart Scan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => (cameraActive ? stopCamera() : void startCamera())}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  cameraActive
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#6B35C4] text-white hover:bg-[#5828A8]'
                }`}
              >
                {cameraActive ? (
                  <>
                    <CameraOff className="h-3.5 w-3.5" />
                    <span>Arrêter caméra</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5" />
                    <span>Scanner avec caméra</span>
                  </>
                )}
              </button>
            </div>

            {cameraError && (
              <FeedbackBanner
                variant="error"
                message={cameraError}
                onDismiss={() => setCameraError(null)}
              />
            )}

            {cameraActive && (
              <div className="relative rounded-xl overflow-hidden border border-[#E6E3EE] bg-black aspect-[4/3]">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-8 border-2 border-[#F2CA74]/80 rounded-2xl pointer-events-none" />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}

            {/* Saisie manuelle de secours */}
            <form onSubmit={(e) => void handleManualSubmit(e)} className="space-y-3">
              <label
                htmlFor="manual-short-code"
                className="block text-xs font-medium text-[#111115]"
              >
                Validation par code court ou lien / jeton QR
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-short-code"
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="ex. CN7K4P9M"
                  className="flex-1 min-h-[46px] rounded-lg border border-[#E6E3EE] px-3.5 py-2 text-sm font-mono uppercase focus:outline-none focus:border-[#6B35C4]"
                />
                <button
                  type="submit"
                  disabled={scanning}
                  className="min-h-[46px] rounded-lg bg-[#111115] px-5 py-2 text-xs font-medium text-white hover:bg-[#26262F] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {scanning ? 'Contrôle...' : 'Valider'}
                </button>
              </div>
            </form>

            {lastResult && renderOutcomeCard(lastResult)}

            {/* Terminal Smart Scan (public.scanner_devices) */}
            <div className="rounded-xl border border-[#E6E3EE] bg-[#F8F7FA] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[#6B35C4]" />
                  <span className="text-xs font-semibold text-[#111115]">
                    Appareil Smart Scan ({scannerDevices.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadDevices(selectedEventId)}
                  disabled={loadingDevices}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B35C4] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingDevices ? 'animate-spin' : ''}`} />
                  <span>Actualiser</span>
                </button>
              </div>

              {deviceError && (
                <FeedbackBanner
                  variant="error"
                  message={deviceError}
                  onDismiss={() => setDeviceError(null)}
                />
              )}

              {!hasActiveValidDevice && (
                <div className="rounded-lg border border-[#F59E0B]/50 bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#78350F]">
                  {canManageDevices
                    ? 'Aucun terminal actif sélectionné. Enregistrez ou sélectionnez un terminal actif pour valider les entrées.'
                    : 'Aucun terminal actif disponible pour cet événement. Demandez à un responsable d’autoriser un poste.'}
                </div>
              )}

              {scannerDevices.length === 0 ? (
                <p className="text-xs text-[#5A5766]">
                  Aucun terminal enregistré dans <span className="font-mono">scanner_devices</span>{' '}
                  pour cet événement.
                </p>
              ) : (
                <div className="space-y-2">
                  <label
                    htmlFor="scanner-device-select"
                    className="block text-[11px] font-medium text-[#5A5766]"
                  >
                    Terminal transmis dans <span className="font-mono">p_scanner_device_id</span>
                  </label>
                  <select
                    id="scanner-device-select"
                    value={selectedDeviceId}
                    onChange={(e) => handleSelectDevice(e.target.value)}
                    className="w-full min-h-[38px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs text-[#111115] focus:outline-none focus:border-[#6B35C4]"
                  >
                    <option value="">Sélectionner un terminal actif...</option>
                    {scannerDevices.map((dev) => {
                      const expired = isDeviceExpired(dev);
                      const statusTag =
                        dev.status === 'revoked'
                          ? 'RÉVOQUÉ'
                          : expired
                            ? 'EXPIRÉ'
                            : dev.status === 'disabled'
                              ? 'DÉSACTIVÉ'
                              : 'ACTIF';
                      return (
                        <option key={dev.id} value={dev.id}>
                          {dev.deviceLabel} [{statusTag}] ({dev.id.slice(0, 8)}…)
                        </option>
                      );
                    })}
                  </select>

                  {(() => {
                    const activeDev = scannerDevices.find((d) => d.id === selectedDeviceId);
                    if (!activeDev) return null;
                    const expired = isDeviceExpired(activeDev);
                    const valid = isDeviceActiveAndValid(activeDev);
                    return (
                      <div className="rounded-lg border border-[#E6E3EE] bg-white p-2.5 text-[11px] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-semibold ${
                              valid ? 'text-[#16A34A]' : 'text-[#DC2626]'
                            }`}
                          >
                            Statut : {activeDev.status === 'revoked' ? 'Révoqué' : expired ? 'Expiré' : activeDev.status}
                          </span>
                          {canManageDevices && activeDev.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeDevice(activeDev.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#DC2626] hover:underline cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Révoquer</span>
                            </button>
                          )}
                        </div>
                        <p className="font-mono text-[#5A5766] truncate">ID : {activeDev.id}</p>
                        {activeDev.userUid && (
                          <p className="font-mono text-[#5A5766] truncate">
                            Utilisateur : {staffDirectory[activeDev.userUid]?.displayName || activeDev.userUid}
                          </p>
                        )}
                        <p className="text-[#5A5766]">
                          Expiration :{' '}
                          {activeDev.expiresAt ? formatDateTimeFr(activeDev.expiresAt) : 'Aucune'}
                        </p>
                      </div>
                    );
                  })()}
                </div>
              )}

              {canManageDevices && (
                <form onSubmit={(e) => void handleRegisterDevice(e)} className="pt-2 border-t border-[#E6E3EE] space-y-2">
                  <p className="text-[11px] font-medium text-[#111115]">
                    Enregistrer un terminal pour cet événement
                  </p>
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newDeviceLabel}
                        onChange={(e) => setNewDeviceLabel(e.target.value)}
                        placeholder="Nom du poste (ex. Entrée VIP)"
                        className="flex-1 min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1 text-xs focus:outline-none focus:border-[#6B35C4]"
                      />
                      <select
                        value={newDeviceTtlHours}
                        onChange={(e) => setNewDeviceTtlHours(e.target.value)}
                        aria-label="Durée de validité de l’appareil"
                        className="min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1 text-xs focus:outline-none focus:border-[#6B35C4]"
                      >
                        <option value="24">Valide 24 h</option>
                        <option value="168">Valide 7 j</option>
                        <option value="720">Valide 30 j</option>
                        <option value="2160">Valide 90 j</option>
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={newDeviceUserUid}
                        onChange={(e) => setNewDeviceUserUid(e.target.value)}
                        aria-label="Membre du personnel rattaché au terminal"
                        className="flex-1 min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1 text-xs focus:outline-none focus:border-[#6B35C4]"
                      >
                        {profile && (
                          <option value={profile.uid}>
                            Mon compte ({profile.displayName} · {ROLE_LABELS[profile.role]})
                          </option>
                        )}
                        {eventStaffList
                          .filter((es) => es.userUid !== profile?.uid)
                          .map((es) => {
                            const staffUser = staffDirectory[es.userUid];
                            const label = staffUser
                              ? `${staffUser.displayName} (${ROLE_LABELS[es.assignedRole]})`
                              : `${ROLE_LABELS[es.assignedRole]} · ${es.userUid.slice(0, 8)}…`;
                            return (
                              <option key={es.id} value={es.userUid}>
                                {label}
                              </option>
                            );
                          })}
                      </select>
                      <button
                        type="submit"
                        disabled={registeringDevice}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-[#6B35C4] px-3 py-1 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{registeringDevice ? 'Ajout...' : 'Enregistrer'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3.5 flex items-start gap-2.5 text-xs text-[#5A5766]">
              <ShieldAlert className="h-4 w-4 text-[#6B35C4] shrink-0 mt-0.5" />
              <p>
                Protection anti-réutilisation active : chaque validation incrémente le compteur
                dans PostgreSQL (Supabase) et écrit un journal immuable dans{' '}
                <span className="font-mono">scan_logs</span>.
              </p>
            </div>
          </section>

          {/* Historique des passages */}
          <section className="lg:col-span-7 rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
            <div className="border-b border-[#E6E3EE] px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#6B35C4]" />
                <h3 className="text-sm font-semibold text-[#111115]">
                  Historique des scans ({scanLogs.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void loadLogs(selectedEventId)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B35C4] hover:underline cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Actualiser</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Résultat</th>
                    <th className="px-4 py-3 font-medium">Invité</th>
                    <th className="px-4 py-3 font-medium">Code</th>
                    <th className="px-5 py-3 text-right font-medium">Heure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E3EE]">
                  {scanLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-[#5A5766]">
                        Aucun passage enregistré pour cet événement.
                      </td>
                    </tr>
                  ) : (
                    scanLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-5 py-3 font-medium">
                          <span
                            className={
                              log.outcome === 'VALID' || log.outcome === 'PARTIAL_ENTRY'
                                ? 'text-[#16A34A]'
                                : log.outcome === 'ALREADY_USED' || log.outcome === 'REVOKED'
                                  ? 'text-[#DC2626]'
                                  : 'text-[#D97706]'
                            }
                          >
                            {OUTCOME_LABELS[log.outcome]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#111115] font-medium">
                          {log.guestName || '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-[#5A5766]">
                          {log.shortCode || log.invitationId}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-[#5A5766]">
                          {formatDateTimeFr(log.scannedAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
