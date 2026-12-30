import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { CardsExpirySummary } from '../utils/expiry';
import {
  DEFAULT_REMOTE_CARDS_URL,
  formatSyncTimestamp,
  type DataSyncMeta,
} from '../utils/dataSync';

interface DataSyncModalProps {
  meta: DataSyncMeta;
  expirySummary: CardsExpirySummary;
  isSyncing: boolean;
  feedbackMessage: { type: 'success' | 'error'; text: string } | null;
  onClose: () => void;
  onSaveSettings: (remoteUrl: string, autoCheckOnStartup: boolean) => void;
  onCheckRemoteNow: (remoteUrl: string, autoCheckOnStartup: boolean) => void;
  onImportFile: (file: File) => void;
  onResetBuiltin: () => void;
}

export function DataSyncModal({
  meta,
  expirySummary,
  isSyncing,
  feedbackMessage,
  onClose,
  onSaveSettings,
  onCheckRemoteNow,
  onImportFile,
  onResetBuiltin,
}: DataSyncModalProps) {
  const [urlInput, setUrlInput] = useState<string>(meta.remoteUrl || DEFAULT_REMOTE_CARDS_URL);
  const [autoCheck, setAutoCheck] = useState<boolean>(meta.autoCheckOnStartup);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const sourceLabel =
    meta.sourceType === 'remote'
      ? '遠端 JSON 自動/手動更新'
      : meta.sourceType === 'imported'
        ? `手動匯入檔案（${meta.importedFileName || 'cards_2027.json'}）`
        : '網站內建資料版本';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
    }
    e.target.value = '';
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-sync-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel sync-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="data-sync-modal-title" className="modal-title">
              <RefreshCw size={20} className="inline-title-icon" />
              信用卡資料狀態與更新中心
            </h2>
            <p className="valid-period">
              可檢查遠端 JSON 最新優惠，或直接匯入新版 cards_2027.json 即時熱更新
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="關閉資料更新視窗"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body sync-modal-body">
          <div className="sync-stats-grid">
            <div className="sync-stat-card">
              <span className="sync-stat-label">目前資料來源</span>
              <strong className="sync-stat-value-sm">{sourceLabel}</strong>
              <span className="sync-stat-sub">
                最後更新：{formatSyncTimestamp(meta.lastUpdatedAt)}
              </span>
            </div>

            <div className="sync-stat-card">
              <span className="sync-stat-label">已收錄 / 2027 已確認</span>
              <strong className="sync-stat-value">
                {expirySummary.total} 張 /{' '}
                <span className="text-emerald">{expirySummary.confirmed2027Count} 張</span>
              </strong>
              <span className="sync-stat-sub">
                暫列 2026H2：{expirySummary.pending2027Count} 張
              </span>
            </div>

            <div
              className={`sync-stat-card ${
                expirySummary.expiredCount > 0 ? 'sync-stat-danger' : ''
              }`}
            >
              <span className="sync-stat-label">效期狀態警示</span>
              <strong className="sync-stat-value">
                {expirySummary.expiredCount > 0 ? (
                  <span className="text-danger">{expirySummary.expiredCount} 張已過期</span>
                ) : (
                  <span className="text-emerald">0 張過期</span>
                )}
              </strong>
              <span className="sync-stat-sub">
                30 天內即將到期：{expirySummary.expiringSoonCount} 張
              </span>
            </div>
          </div>

          {expirySummary.expiredCount > 0 && (
            <div className="alert-banner alert-danger">
              <AlertTriangle size={18} />
              <div>
                <strong>偵測到 {expirySummary.expiredCount} 張卡片優惠已超過有效期限：</strong>
                建議立即點擊「檢查並更新」取得最新規則，或手動匯入新版 <code>cards_2027.json</code>。
              </div>
            </div>
          )}

          {feedbackMessage && (
            <div
              className={`alert-banner ${
                feedbackMessage.type === 'success' ? 'alert-success' : 'alert-danger'
              }`}
              role="status"
            >
              {feedbackMessage.type === 'success' ? (
                <CheckCircle2 size={18} />
              ) : (
                <AlertTriangle size={18} />
              )}
              <div>{feedbackMessage.text}</div>
            </div>
          )}

          <section className="sync-section-card">
            <h3 className="detail-heading">1. 遠端 JSON 自動／手動同步</h3>
            <p className="muted-body">
              可設定部署於 GitHub Pages、GitHub Raw 或自架 API 的新版{' '}
              <code>cards_2027.json</code> 網址（預設為 <code>/cards_2027.json</code>）。
            </p>

            <div className="form-field">
              <label htmlFor="remote-json-url" className="form-label">
                遠端資料來源網址（JSON URL）
              </label>
              <input
                id="remote-json-url"
                type="url"
                className="form-input"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="/cards_2027.json 或 https://raw.githubusercontent.com/.../cards_2027.json"
              />
            </div>

            <label className="sync-checkbox-row">
              <input
                type="checkbox"
                checked={autoCheck}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoCheck(next);
                  onSaveSettings(urlInput, next);
                }}
              />
              <div>
                <strong>每次開啟 App 自動檢查遠端更新</strong>
                <span>開啟網頁時若設定了有效的遠端 JSON 來源，將於背景自動驗證並更新快取。</span>
              </div>
            </label>

            <div className="sync-btn-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={isSyncing}
                onClick={() => onCheckRemoteNow(urlInput, autoCheck)}
              >
                <RefreshCw size={16} className={isSyncing ? 'spin-icon' : ''} />
                {isSyncing ? '檢查更新中...' : '檢查並更新'}
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={() => onSaveSettings(urlInput, autoCheck)}
              >
                僅儲存設定
              </button>
            </div>

            {meta.lastCheckedAt && (
              <div className="last-check-hint">
                <Clock size={13} />
                最近檢查時間：{formatSyncTimestamp(meta.lastCheckedAt)}
              </div>
            )}
          </section>

          <section className="sync-section-card">
            <h3 className="detail-heading">2. 手動匯入 JSON 或還原內建版本</h3>
            <p className="muted-body">
              若您手邊有更新後的 <code>cards_2027.json</code> 檔案，可直接匯入並立即套用，不需重新建置網站。
            </p>

            <div className="sync-btn-row">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="sr-only-input"
              />
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} />
                匯入新版 cards_2027.json 檔案
              </button>

              {meta.sourceType !== 'builtin' && (
                <button
                  type="button"
                  className="btn btn-outline-danger"
                  onClick={onResetBuiltin}
                >
                  <RotateCcw size={16} />
                  還原為內建版本
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
