import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  GitMerge,
  Link2,
  QrCode,
  Replace,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildSyncUrl,
  decodeBackupFromCode,
  downloadBackupJson,
  encodeBackupToCode,
  parseBackupJsonFile,
  type UserBackupPayload,
} from '../utils/userBackup';

interface UserSyncModalProps {
  payload: UserBackupPayload;
  onImportPayload: (payload: UserBackupPayload, mode: 'merge' | 'overwrite') => void;
  onClose: () => void;
}

export function UserSyncModal({
  payload,
  onImportPayload,
  onClose,
}: UserSyncModalProps) {
  const [pasteInput, setPasteInput] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'url' | 'code' | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [importMode, setImportMode] = useState<'merge' | 'overwrite'>('merge');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncUrl = useMemo(() => buildSyncUrl(payload), [payload]);
  const syncCode = useMemo(() => encodeBackupToCode(payload), [payload]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(syncUrl, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [syncUrl]);

  const handleCopy = async (text: string, kind: 'url' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setFeedback({
        type: 'success',
        text:
          kind === 'url'
            ? '已複製「跨裝置同步連結」！傳到手機或另一台電腦點開即可匯入。'
            : '已複製「同步代碼」！可在另一台瀏覽器貼上還原。',
      });
      window.setTimeout(() => setCopiedType(null), 2400);
    } catch {
      setFeedback({
        type: 'error',
        text: '瀏覽器剪貼簿權限受限，請改用 QR Code 掃碼或下載備份檔。',
      });
    }
  };

  const handleImportFromText = () => {
    const result = decodeBackupFromCode(pasteInput);
    if (!result.ok) {
      setFeedback({ type: 'error', text: result.error });
      return;
    }
    onImportPayload(result.payload, importMode);
    setPasteInput('');
    setFeedback({
      type: 'success',
      text:
        importMode === 'merge'
          ? `已智慧合併！新增或整合了 ${result.payload.myCardIds.length} 張卡片與 ${result.payload.spendLedger.length} 筆速記（原有紀錄均保留）。`
          : `已完全覆寫還原為這份備份（共 ${result.payload.myCardIds.length} 張卡片）。`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const result = await parseBackupJsonFile(file);
    e.target.value = '';
    if (!result.ok) {
      setFeedback({ type: 'error', text: result.error });
      return;
    }
    onImportPayload(result.payload, importMode);
    setFeedback({
      type: 'success',
      text:
        importMode === 'merge'
          ? `已從檔案智慧合併 ${result.payload.myCardIds.length} 張卡片與設定！`
          : `已從檔案完全還原 ${result.payload.myCardIds.length} 張卡片與設定！`,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-sync-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel sync-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="user-sync-title" className="modal-title">
              <Share2 size={19} className="inline-title-icon" />
              跨瀏覽器／手機電腦資料同步
            </h2>
            <p className="modal-period">
              所有資料僅編碼在 QR Code 或檔案中，不經過任何第三方伺服器，安全隱私。
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="關閉視窗"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body sync-modal-body">
          <div className="sync-stats-grid">
            <div className="sync-stat-card">
              <span className="sync-stat-label">我的卡片</span>
              <span className="sync-stat-value">{payload.myCardIds.length} 張</span>
              <span className="sync-stat-sub">含卡別/方案/等級/結帳日</span>
            </div>
            <div className="sync-stat-card">
              <span className="sync-stat-label">消費速記 & 登錄</span>
              <span className="sync-stat-value">{payload.spendLedger.length} 筆</span>
              <span className="sync-stat-sub">
                已勾選 {Object.values(payload.regChecks).filter(Boolean).length} 項登錄
              </span>
            </div>
            <div className="sync-stat-card">
              <span className="sync-stat-label">自訂消費地點</span>
              <span className="sync-stat-value">{payload.customMerchants.length} 筆</span>
              <span className="sync-stat-sub">含別名與支付設定</span>
            </div>
          </div>

          {feedback && (
            <div
              className={`alert-banner ${
                feedback.type === 'success' ? 'alert-success' : 'alert-danger'
              }`}
            >
              <div>{feedback.text}</div>
            </div>
          )}

          <div className="sync-section-card">
            <h3 className="detail-section-title">
              <QrCode size={16} className="inline-title-icon" />
              方式一：手機掃描 QR Code 或複製連結
            </h3>
            <div className="sync-qr-layout">
              {qrDataUrl ? (
                <div className="sync-qr-box">
                  <img
                    src={qrDataUrl}
                    alt="跨裝置同步 QR Code"
                    className="sync-qr-img"
                  />
                  <span>手機相機掃描直接帶入</span>
                </div>
              ) : (
                <div className="sync-qr-fallback">QR Code 產生中...</div>
              )}

              <div className="sync-qr-actions">
                <p className="tab-desc">
                  用手機相機掃描左側 QR Code（或複製連結傳給自己），在新裝置打開後可選擇「智慧合併」，不會洗掉新裝置原本的資料。
                </p>
                <div className="sync-btn-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleCopy(syncUrl, 'url')}
                  >
                    {copiedType === 'url' ? <Check size={16} /> : <Link2 size={16} />}
                    {copiedType === 'url' ? '已複製連結' : '複製同步連結'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => handleCopy(syncCode, 'code')}
                  >
                    {copiedType === 'code' ? <Check size={16} /> : <Copy size={16} />}
                    {copiedType === 'code' ? '已複製代碼' : '複製代碼'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="sync-section-card">
            <h3 className="detail-section-title">方式二：還原其他裝置的資料</h3>
            <div className="sync-mode-picker" role="group" aria-label="匯入模式選擇">
              <button
                type="button"
                className={`sync-mode-btn ${importMode === 'merge' ? 'active' : ''}`}
                onClick={() => setImportMode('merge')}
              >
                <GitMerge size={15} />
                <div>
                  <strong>智慧合併（推薦）</strong>
                  <span>保留兩邊卡片、速記與自訂地點</span>
                </div>
              </button>
              <button
                type="button"
                className={`sync-mode-btn ${importMode === 'overwrite' ? 'active' : ''}`}
                onClick={() => setImportMode('overwrite')}
              >
                <Replace size={15} />
                <div>
                  <strong>完全覆寫</strong>
                  <span>清掉此裝置資料，完全改成備份</span>
                </div>
              </button>
            </div>

            <textarea
              className="form-input sync-code-textarea"
              rows={2}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder="在此貼上另一台裝置的「同步連結」或「同步代碼」..."
              aria-label="貼上同步連結或代碼"
            />
            <div className="sync-btn-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleImportFromText}
                disabled={!pasteInput.trim()}
              >
                {importMode === 'merge' ? '智慧合併貼上的資料' : '完全覆寫貼上的資料'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => downloadBackupJson(payload)}
              >
                <Download size={16} />
                下載備份 (.json)
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} />
                匯入 (.json)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only-input"
                onChange={handleFileChange}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
