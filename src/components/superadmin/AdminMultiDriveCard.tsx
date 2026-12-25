import React, { useEffect, useState } from 'react';
import { Cloud, HardDrive, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import { formatBytes } from '../../lib/device';
import {
  recordAdminAsset,
  removeAdminDriveAccount,
  subscribeAdminAssets,
  subscribeAdminDrives,
  upsertAdminDriveAccount,
} from '../../lib/firestore-service';
import {
  authorizeAdditionalDriveAccount,
  ensureFolderInDrive,
  fetchDriveStorageQuota,
  getDriveTokenForEmail,
  uploadFileToUserDrive,
} from '../../lib/google-workspace';
import {
  ADMIN_DRIVE_FAILOVER_THRESHOLD_PERCENT,
  selectAdminDriveForUpload,
} from '../../lib/platform-logic';
import type { AdminAsset, AdminDriveAccount } from '../../lib/saas-types';
import { useAppRouter } from '../RouterContext';

interface AdminMultiDriveCardProps {
  ownerUid: string;
}

export function AdminMultiDriveCard({ ownerUid }: AdminMultiDriveCardProps) {
  const { showToast } = useAppRouter();
  const [drives, setDrives] = useState<AdminDriveAccount[]>([]);
  const [assets, setAssets] = useState<AdminAsset[]>([]);
  const [connecting, setConnecting] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [confirmRemoveDrive, setConfirmRemoveDrive] = useState<AdminDriveAccount | null>(null);

  const [assetFile, setAssetFile] = useState<File | null>(null);
  const [assetCategory, setAssetCategory] = useState('Platform Backup / Compliance');
  const [uploadingAsset, setUploadingAsset] = useState(false);

  useEffect(() => {
    const u1 = subscribeAdminDrives(setDrives);
    const u2 = subscribeAdminAssets(setAssets);
    return () => {
      u1();
      u2();
    };
  }, []);

  const activeTarget = selectAdminDriveForUpload(drives, assetFile?.size || 0);

  const handleConnectNewAdminDrive = async () => {
    setConnecting(true);
    try {
      const info = await authorizeAdditionalDriveAccount();
      const driveId = info.email.replace(/[^a-z0-9]/gi, '_');
      const nextPriority =
        drives.length > 0 ? Math.max(...drives.map((d) => d.priority)) + 1 : 1;

      await upsertAdminDriveAccount({
        id: driveId,
        email: info.email,
        label: `Admin Pool Drive #${nextPriority}`,
        folderId: info.folderId,
        quotaUsedBytes: info.quotaUsedBytes,
        quotaLimitBytes: info.quotaLimitBytes,
        usagePercent: info.usagePercent,
        priority: nextPriority,
        active: true,
      });

      showToast(
        `Connected ${info.email} (${info.usagePercent}% used) to Admin Multi-Drive Pool.`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to connect Google Drive.', 'error');
    } finally {
      setConnecting(false);
    }
  };

  const handleRefreshDriveQuota = async (drive: AdminDriveAccount) => {
    setRefreshingId(drive.id);
    try {
      let token = getDriveTokenForEmail(drive.email);
      if (!token) {
        const reauth = await authorizeAdditionalDriveAccount(drive.email);
        if (reauth.email !== drive.email) {
          showToast(`Authorized ${reauth.email} instead of ${drive.email}.`, 'warning');
          return;
        }
        token = reauth.accessToken;
      }
      const quota = await fetchDriveStorageQuota(token);
      await upsertAdminDriveAccount({
        ...drive,
        quotaUsedBytes: quota.usedBytes,
        quotaLimitBytes: quota.limitBytes,
        usagePercent: quota.usagePercent,
      });
      showToast(`Quota synced for ${drive.email}: ${quota.usagePercent}% used.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not refresh quota.', 'error');
    } finally {
      setRefreshingId(null);
    }
  };

  const handleToggleDriveActive = async (drive: AdminDriveAccount) => {
    await upsertAdminDriveAccount({ ...drive, active: !drive.active });
    showToast(
      `${drive.email} marked ${!drive.active ? 'active' : 'paused'} in Admin Multi-Drive pool.`,
      'neutral',
    );
  };

  const handleConfirmRemoveDrive = async () => {
    if (!confirmRemoveDrive) return;
    const target = confirmRemoveDrive;
    setConfirmRemoveDrive(null);
    await removeAdminDriveAccount(target.id);
    showToast(`Disconnected ${target.email} from Admin Pool.`, 'neutral');
  };

  const handleUploadAdminAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetFile) return;

    const targetDrive = selectAdminDriveForUpload(drives, assetFile.size);
    if (!targetDrive) {
      showToast(
        `All connected Admin Drives are at >= ${ADMIN_DRIVE_FAILOVER_THRESHOLD_PERCENT}% capacity. Connect another Google Drive account.`,
        'warning',
      );
      return;
    }

    setUploadingAsset(true);
    try {
      let token = getDriveTokenForEmail(targetDrive.email);
      if (!token) {
        const reauth = await authorizeAdditionalDriveAccount(targetDrive.email);
        token = reauth.accessToken;
      }
      const folderId =
        targetDrive.folderId || (await ensureFolderInDrive(token, 'RRPandit Platform Admin Assets'));

      const uploaded = await uploadFileToUserDrive({
        accessToken: token,
        file: assetFile,
        folderId,
        ownerUid: ownerUid,
        makeLinkReadable: false,
      });

      await recordAdminAsset({
        fileName: uploaded.name,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        driveAccountEmail: targetDrive.email,
        driveFileId: uploaded.id,
        category: assetCategory,
      });

      const quota = await fetchDriveStorageQuota(token);
      await upsertAdminDriveAccount({
        ...targetDrive,
        folderId,
        quotaUsedBytes: quota.usedBytes,
        quotaLimitBytes: quota.limitBytes,
        usagePercent: quota.usagePercent,
      });

      setAssetFile(null);
      showToast(
        `Saved "${uploaded.name}" automatically into ${targetDrive.email} (${quota.usagePercent}% used).`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploadingAsset(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-semibold text-[#1F2421]">
              Super Admin Multi-Drive Storage Pool (75% Auto-Failover)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#525E5A]">
              Connect multiple Google accounts for platform/admin assets and compliance backups.
              <strong> User portfolio files are never stored here</strong>—they remain strictly in
              each user&apos;s own Google Drive. Once an Admin Drive reaches{' '}
              <strong>{ADMIN_DRIVE_FAILOVER_THRESHOLD_PERCENT}% full</strong>, new admin uploads
              automatically route to the next connected Gmail Drive.
            </p>
          </div>
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnectNewAdminDrive()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#5C6E6C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#495957] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{connecting ? 'Connecting...' : 'Connect Gmail Drive'}</span>
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-[#5C6E6C]/15 bg-[#FAF8F5] px-4 py-3 text-xs text-[#3D4744]">
          Current Auto-Route Target:{' '}
          {activeTarget ? (
            <strong className="font-mono-tabular text-[#2E6B57]">
              {activeTarget.email} ({activeTarget.usagePercent}% used — below 75% threshold)
            </strong>
          ) : (
            <strong className="text-[#8A3B21]">
              No active Admin Drive below 75% available — connect another Gmail Drive account.
            </strong>
          )}
        </div>

        {drives.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#5C6E6C]/25 bg-[#FAF8F5] p-5 text-xs text-[#525E5A]">
            No Admin pool drives connected yet. Click <strong>Connect Gmail Drive</strong> to add
            Drive #1, Drive #2, etc.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {drives.map((drive) => {
              const overThreshold = drive.usagePercent >= ADMIN_DRIVE_FAILOVER_THRESHOLD_PERCENT;
              const isSelectedTarget = activeTarget?.id === drive.id;
              const hasLiveToken = Boolean(getDriveTokenForEmail(drive.email));
              return (
                <div
                  key={drive.id}
                  className="rounded-xl border border-[#5C6E6C]/20 bg-[#FAF8F5] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <HardDrive className="h-4 w-4 shrink-0 text-[#5C6E6C]" />
                        <strong className="text-sm text-[#1F2421]">{drive.email}</strong>
                        <span className="font-mono-tabular text-[#525E5A]">
                          · Priority #{drive.priority} ·{' '}
                          {isSelectedTarget
                            ? 'Active Route Target'
                            : overThreshold
                              ? 'Over 75% Failover Triggered'
                              : drive.active
                                ? 'Standby Ready'
                                : 'Paused'}
                        </span>
                      </div>
                      <p className="mt-1 font-mono-tabular text-xs text-[#525E5A]">
                        {formatBytes(drive.quotaUsedBytes)} / {formatBytes(drive.quotaLimitBytes)} (
                        {drive.usagePercent}% used) ·{' '}
                        {hasLiveToken ? 'Session Connected' : 'Session Re-Auth Needed on Upload'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRefreshDriveQuota(drive)}
                        disabled={refreshingId === drive.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#5C6E6C]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2421] hover:border-[#BB7154] whitespace-nowrap"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{refreshingId === drive.id ? 'Checking...' : 'Sync Quota'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleDriveActive(drive)}
                        className="rounded-lg border border-[#5C6E6C]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#3D4744] whitespace-nowrap"
                      >
                        {drive.active ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveDrive(drive)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#BB7154]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#8A3B21] whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white">
                    <div
                      className={`h-full rounded-full ${overThreshold ? 'bg-[#BB7154]' : 'bg-[#5C6E6C]'}`}
                      style={{ width: `${Math.min(100, Math.max(2, drive.usagePercent))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Admin Platform Asset Uploader (Uses 75% Auto-Failover Routing) */}
      <section className="rounded-2xl border border-[#5C6E6C]/20 bg-white p-6">
        <h3 className="font-display text-xl font-semibold text-[#1F2421]">
          Store Admin / Platform Asset (Auto-Routed Across Pool)
        </h3>
        <form onSubmit={handleUploadAdminAsset} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="admin-asset-file" className="block text-xs font-semibold">
              Select Admin File
            </label>
            <input
              id="admin-asset-file"
              type="file"
              onChange={(e) => setAssetFile(e.target.files?.[0] || null)}
              className="mt-1 text-xs text-[#3D4744] file:mr-2 file:rounded-lg file:border-0 file:bg-[#FAF8F5] file:px-3 py-1.5 file:text-xs file:font-semibold"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label htmlFor="admin-asset-cat" className="block text-xs font-semibold">
              Category
            </label>
            <input
              id="admin-asset-cat"
              type="text"
              value={assetCategory}
              onChange={(e) => setAssetCategory(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#5C6E6C]/25 px-3 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={!assetFile || uploadingAsset}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#BB7154] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{uploadingAsset ? 'Routing Upload...' : 'Upload to Admin Pool'}</span>
          </button>
        </form>

        {assets.length > 0 && (
          <div className="mt-5 space-y-2 border-t border-[#5C6E6C]/15 pt-4">
            <p className="text-xs font-semibold text-[#525E5A]">
              Stored Admin Pool Assets ({assets.length})
            </p>
            {assets.map((asset) => (
              <div
                key={asset.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#5C6E6C]/15 bg-[#FAF8F5] px-3 py-2 text-xs"
              >
                <span className="font-semibold text-[#1F2421]">{asset.fileName}</span>
                <span className="inline-flex items-center gap-2 font-mono-tabular text-[#525E5A]">
                  <Cloud className="h-3.5 w-3.5 text-[#5C6E6C]" />
                  <span>
                    {asset.driveAccountEmail} · {formatBytes(asset.sizeBytes)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {confirmRemoveDrive && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#BB7154]/35 bg-white p-6 shadow-xl">
            <h3 className="font-display text-xl font-semibold text-[#1F2421]">
              Disconnect Admin Pool Drive?
            </h3>
            <p className="mt-2 text-sm text-[#3D4744]">
              Remove <strong>{confirmRemoveDrive.email}</strong> from the Super Admin Multi-Drive
              pool? Files already uploaded inside that Google Drive remain untouched.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmRemoveDrive(null)}
                className="rounded-xl border border-[#5C6E6C]/25 px-4 py-2 text-xs font-semibold text-[#3D4744]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRemoveDrive()}
                className="rounded-xl bg-[#8A3B21] px-4 py-2 text-xs font-semibold text-white"
              >
                Confirm Disconnect
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
