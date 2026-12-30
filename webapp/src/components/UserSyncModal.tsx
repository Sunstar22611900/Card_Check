import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Link2,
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
  onImportPayload: (payload: UserBackupPayload) => void;
  onClose: () => void;
}

export function UserSyncModal({
  payload,
  onImportPayload,
  onClose,
}: UserSyncModalProps) {
  const [pasteInput, setPasteInput] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'url' | 'code' | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncUrl = useMemo(() => buildSyncUrl(payload), [payload]);
  const syncCode = useMemo(() => encodeBackupToCode(payload), [payload]);

  const handleCopy = async (text: string, kind: 'url' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      setFeedback({
        type: 'success',
        text:
          kind === 'url'
            ? '已複製「跨裝置同步連結」！傳到手機或另一台電腦瀏覽器打開即可一鍵匯入。'
            : '已複製「同步代碼」！可在另一台瀏覽器貼上還原。',
      });
      window.setTimeout(() => setCopiedType(null), 2400);
    } catch {
      setFeedback({
        type: 'error',
        text: '瀏覽器剪貼簿權限受限，請手動全選下方代碼複製。',
      });
    }
  };

  const handleImportFromText = () => {
    const result = decodeBackupFromCode(pasteInput);
    if (!result.ok) {
      setFeedback({ type: 'error', text: result.error });
      return;
    }
    onImportPayload(result.payload);
    setPasteInput('');
    setFeedback({
      type: 'success',
      text: `匯入成功！已還原 ${result.payload.myCardIds.length} 張卡片、${result.payload.spendLedger.length} 筆速記與 ${result.payload.customMerchants.length} 個自訂地點。`,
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
    onImportPayload(result.payload);
    setFeedback({
      type: 'success',
      text: `已從檔案還原 ${result.payload.myCardIds.length} 張卡片與個人設定！`,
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
              所有資料僅編碼在連結或檔案中，不經過任何第三方伺服器，安全隱私。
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
              <span className="sync-stat-value">
                {payload.spendLedger.length} 筆
              </span>
              <span className="sync-stat-sub">
                已勾選 {Object.values(payload.regChecks).filter(Boolean).length} 項登錄
              </span>
            </div>
            <div className="sync-stat-card">
              <span className="sync-stat-label">自訂消費地點</span>
              <span className="sync-stat-value">
                {payload.customMerchants.length} 筆
              </span>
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
            <h3 className="detail-section-title">方式一：複製同步連結（手機⇄電腦最快）</h3>
            <p className="tab-desc">
              將這個連結傳到自己的 LINE / Email，在另一台裝置的瀏覽器點開即可直接帶入全部設定。
            </p>
            <div className="sync-btn-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleCopy(syncUrl, 'url')}
              >
                {copiedType === 'url' ? <Check size={16} /> : <Link2 size={16} />}
                {copiedType === 'url' ? '已複製同步連結' : '一鍵複製跨裝置同步連結'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => handleCopy(syncCode, 'code')}
              >
                {copiedType === 'code' ? <Check size={16} /> : <Copy size={16} />}
                {copiedType === 'code' ? '已複製同步代碼' : '僅複製同步代碼'}
              </button>
            </div>
          </div>

          <div className="sync-section-card">
            <h3 className="detail-section-title">方式二：貼上其他瀏覽器的連結或代碼還原</h3>
            <textarea
              className="form-input sync-code-textarea"
              rows={3}
              value={pasteInput}
              onChange={(e) => setPasteInput(e.target.value)}
              placeholder="在此貼上另一台裝置產生的「跨裝置同步連結」或「同步代碼」..."
              aria-label="貼上同步連結或代碼"
            />
            <div className="sync-btn-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleImportFromText}
                disabled={!pasteInput.trim()}
              >
                立即還原同步資料
              </button>
            </div>
          </div>

          <div className="sync-section-card">
            <h3 className="detail-section-title">方式三：備份檔（.json）匯出／匯入</h3>
            <div className="sync-btn-row">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => downloadBackupJson(payload)}
              >
                <Download size={16} />
                下載備份檔 (.json)
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} />
                從備份檔匯入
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
