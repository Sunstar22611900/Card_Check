import { useEffect, useState } from 'react';
import { Globe, MapPin, ShoppingBag, Store, X } from 'lucide-react';
import {
  STANDARD_CATEGORIES,
  STANDARD_PAYMENTS,
  type CategoryName,
  type Merchant,
  type PaymentMethod,
} from '../types/creditCard';

interface AddMerchantModalProps {
  initialName?: string;
  onClose: () => void;
  onAddMerchant: (merchant: Merchant) => void;
}

type PresetKind = 'domestic_physical' | 'online' | 'overseas';

const PRESET_CONFIG: Record<
  PresetKind,
  {
    label: string;
    categories: CategoryName[];
    payments: PaymentMethod[];
  }
> = {
  domestic_physical: {
    label: '國內實體',
    categories: ['一般消費'],
    payments: ['實體刷卡', 'Apple Pay', 'Google Pay', 'LINE Pay', '街口支付'],
  },
  online: {
    label: '網購電商',
    categories: ['網購'],
    payments: ['線上刷卡', 'Apple Pay', 'LINE Pay', '街口支付'],
  },
  overseas: {
    label: '國外消費',
    categories: ['海外一般'],
    payments: ['實體刷卡', 'Apple Pay', 'Google Pay', '線上刷卡'],
  },
};

const DEFAULT_LOCATION_RESTRICTION_NOTE =
  '多數信用卡品牌加碼僅認列獨立街邊店；若位於百貨公司、大賣場或車站美食街內門市，請款名稱常為商場，可能無法獲得餐廳／品牌加碼。';

export function AddMerchantModal({
  initialName = '',
  onClose,
  onAddMerchant,
}: AddMerchantModalProps) {
  const [name, setName] = useState<string>(initialName);
  const [aliasesText, setAliasesText] = useState<string>('');
  const [preset, setPreset] = useState<PresetKind>('domestic_physical');
  const [categories, setCategories] = useState<CategoryName[]>(
    PRESET_CONFIG.domestic_physical.categories,
  );
  const [supportedPayments, setSupportedPayments] = useState<PaymentMethod[]>(
    PRESET_CONFIG.domestic_physical.payments,
  );
  const [excludedFromGeneralSpend, setExcludedFromGeneralSpend] = useState<boolean>(false);
  const [hasLocationRestriction, setHasLocationRestriction] = useState<boolean>(false);
  const [locationRestrictionNote, setLocationRestrictionNote] = useState<string>(
    DEFAULT_LOCATION_RESTRICTION_NOTE,
  );
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSelectPreset = (kind: PresetKind) => {
    setPreset(kind);
    setCategories([...PRESET_CONFIG[kind].categories]);
    setSupportedPayments([...PRESET_CONFIG[kind].payments]);
  };

  const toggleCategory = (cat: CategoryName) => {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
    );
  };

  const togglePayment = (pm: PaymentMethod) => {
    setSupportedPayments((prev) =>
      prev.includes(pm) ? prev.filter((item) => item !== pm) : [...prev, pm],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg('請輸入地點名稱（例如：公司樓下便當店、Steam 刷卡）');
      return;
    }
    if (categories.length === 0) {
      setErrorMsg('請至少選擇一個分類標籤');
      return;
    }
    if (supportedPayments.length === 0) {
      setErrorMsg('請至少選擇一種支援的支付方式');
      return;
    }

    const aliases = aliasesText
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== trimmedName);

    const newMerchant: Merchant = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      aliases: Array.from(new Set(aliases)),
      categories,
      supportedPayments,
      excludedFromGeneralSpend,
      generalSpendNote: excludedFromGeneralSpend
        ? `你已將「${trimmedName}」設定為排除一般消費通路（例如小額支付、超商或繳費），僅有明確納入對應分類或行動支付的卡片才計入回饋。`
        : '',
      locationRestrictionNote:
        hasLocationRestriction && locationRestrictionNote.trim()
          ? locationRestrictionNote.trim()
          : undefined,
      isCustom: true,
    };

    onAddMerchant(newMerchant);
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-merchant-title"
      onClick={onClose}
    >
      <div className="modal-panel add-merchant-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="add-merchant-title" className="modal-title">
              <MapPin size={20} className="inline-title-icon" />
              新增自訂消費地點
            </h2>
            <p className="valid-period">
              儲存至個人瀏覽器，往後可一鍵搜尋與比對最適合的信用卡
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="關閉新增地點視窗"
          >
            <X size={20} />
          </button>
        </div>

        <form className="modal-body add-merchant-form" onSubmit={handleSubmit}>
          {errorMsg && (
            <div className="alert-banner alert-warning" role="alert">
              {errorMsg}
            </div>
          )}

          <div className="form-field">
            <label htmlFor="custom-merchant-name" className="form-label">
              地點名稱 <span className="required-star">*</span>
            </label>
            <input
              id="custom-merchant-name"
              type="text"
              className="form-input"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="例如：公司樓下便當店、Steam 刷卡、日本藥妝店"
              autoFocus
            />
          </div>

          <div className="form-field">
            <label htmlFor="custom-merchant-aliases" className="form-label">
              別名 / 搜尋關鍵字（選填）
            </label>
            <input
              id="custom-merchant-aliases"
              type="text"
              className="form-input"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="以逗號或空白分隔，例如：便當, 午餐, 巷口"
            />
          </div>

          <div className="form-field">
            <span className="form-label">消費屬性快速選擇（自動帶入分類與支付方式）</span>
            <div className="preset-grid">
              <button
                type="button"
                className={`preset-btn ${preset === 'domestic_physical' ? 'active' : ''}`}
                onClick={() => handleSelectPreset('domestic_physical')}
              >
                <Store size={16} />
                <span>國內實體</span>
              </button>
              <button
                type="button"
                className={`preset-btn ${preset === 'online' ? 'active' : ''}`}
                onClick={() => handleSelectPreset('online')}
              >
                <ShoppingBag size={16} />
                <span>網購電商</span>
              </button>
              <button
                type="button"
                className={`preset-btn ${preset === 'overseas' ? 'active' : ''}`}
                onClick={() => handleSelectPreset('overseas')}
              >
                <Globe size={16} />
                <span>國外消費</span>
              </button>
            </div>
          </div>

          <div className="form-field">
            <span className="form-label">
              分類標籤（可複選）<span className="required-star">*</span>
            </span>
            <div className="multi-chip-grid">
              {STANDARD_CATEGORIES.map((cat) => {
                const active = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`select-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleCategory(cat)}
                    aria-pressed={active}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-field">
            <span className="form-label">
              支援的支付方式（可複選）<span className="required-star">*</span>
            </span>
            <div className="multi-chip-grid">
              {STANDARD_PAYMENTS.map((pm) => {
                const active = supportedPayments.includes(pm);
                return (
                  <button
                    key={pm}
                    type="button"
                    className={`select-chip select-chip-pm ${active ? 'active' : ''}`}
                    onClick={() => togglePayment(pm)}
                    aria-pressed={active}
                  >
                    {pm}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="exclude-toggle-box">
            <input
              type="checkbox"
              checked={excludedFromGeneralSpend}
              onChange={(e) => setExcludedFromGeneralSpend(e.target.checked)}
            />
            <div>
              <strong>排除在銀行「一般消費」基本回饋外</strong>
              <p>如屬小額支付、超商、全聯或水電稅費等常見排除項目可勾選，避免誤算保底回饋。</p>
            </div>
          </label>

          <div className="location-toggle-box">
            <label className="location-toggle-header">
              <input
                type="checkbox"
                checked={hasLocationRestriction}
                onChange={(e) => setHasLocationRestriction(e.target.checked)}
              />
              <div>
                <strong>門市位置限制提醒（例如：僅限街邊店，賣場百貨內門市不適用）</strong>
                <span>適用於設櫃於百貨美食街、家樂福／大潤發賣場或車站內的連鎖店家</span>
              </div>
            </label>
            {hasLocationRestriction && (
              <input
                type="text"
                className="form-input location-note-input"
                value={locationRestrictionNote}
                onChange={(e) => setLocationRestrictionNote(e.target.value)}
                placeholder="輸入門市位置提醒內容..."
              />
            )}
          </div>

          <div className="form-actions-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn btn-primary">
              儲存並立即查詢神卡
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
