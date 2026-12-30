import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Info,
  Plus,
  ReceiptText,
  Search,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  CardDetail,
  CardRegistrationItem,
  RegistrationCheckMap,
  SpendLedgerEntry,
  UserCardSettings,
} from '../types/creditCard';
import { getBaseRateInfo } from '../utils/dataLoaders';
import {
  formatFrequencyLabel,
  formatMonthDay,
  getCycleDescriptor,
  getRegistrationPeriodKey,
} from '../utils/billingCycle';
import { sumAllCycleSpendForCard } from '../utils/userTracking';

interface WalletTabProps {
  cards: CardDetail[];
  myCardIds: string[];
  cardSettings: UserCardSettings;
  regChecks: RegistrationCheckMap;
  spendLedger: SpendLedgerEntry[];
  onToggleOwned: (cardId: string) => void;
  onClearAll: () => void;
  onApplyStarterPack: () => void;
  onSelectCardDetail: (card: CardDetail) => void;
  onSetBillingDay: (cardId: string, billingDay: number | undefined) => void;
  onToggleRegCheck: (periodKey: string) => void;
  onDeleteSpendEntry: (entryId: string) => void;
  onClearCardCycleSpend: (cardId: string, cycleKey: string) => void;
}

const BILLING_DAY_OPTIONS = Array.from({ length: 28 }, (_, idx) => idx + 1);

interface FlattenedRegistration {
  card: CardDetail;
  item: CardRegistrationItem;
  periodKey: string;
  checked: boolean;
}

export function WalletTab({
  cards,
  myCardIds,
  cardSettings,
  regChecks,
  spendLedger,
  onToggleOwned,
  onClearAll,
  onApplyStarterPack,
  onSelectCardDetail,
  onSetBillingDay,
  onToggleRegCheck,
  onDeleteSpendEntry,
  onClearCardCycleSpend,
}: WalletTabProps) {
  const [selectedBank, setSelectedBank] = useState<string>('全部銀行');
  const [keyword, setKeyword] = useState<string>('');
  const [showLedgerForCard, setShowLedgerForCard] = useState<Record<string, boolean>>({});

  const mySet = useMemo(() => new Set(myCardIds), [myCardIds]);
  const ownedCards = useMemo(
    () => cards.filter((c) => mySet.has(c.id)),
    [cards, mySet],
  );

  const ownedRegistrations = useMemo<FlattenedRegistration[]>(() => {
    const list: FlattenedRegistration[] = [];
    for (const card of ownedCards) {
      for (const item of card.registrations ?? []) {
        const periodKey = getRegistrationPeriodKey(card.id, item);
        list.push({
          card,
          item,
          periodKey,
          checked: Boolean(regChecks[periodKey]),
        });
      }
    }
    return list;
  }, [ownedCards, regChecks]);

  const uncheckedRegCount = useMemo(
    () => ownedRegistrations.filter((r) => !r.checked).length,
    [ownedRegistrations],
  );

  const missingBillingDayCards = useMemo(
    () =>
      ownedCards.filter(
        (c) =>
          c.cycleType === 'billing_cycle' &&
          !(typeof cardSettings[c.id]?.billingDay === 'number'),
      ),
    [ownedCards, cardSettings],
  );

  const banks = useMemo(() => {
    const bankList = Array.from(new Set(cards.map((c) => c.bank)));
    return ['全部銀行', ...bankList];
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return cards.filter((card) => {
      if (selectedBank !== '全部銀行' && card.bank !== selectedBank) {
        return false;
      }
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        card.bank.toLowerCase().includes(q) ||
        card.summary.toLowerCase().includes(q) ||
        card.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cards, selectedBank, keyword]);

  const toggleLedgerDrawer = (cardId: string) => {
    setShowLedgerForCard((prev) => ({ ...prev, [cardId]: !prev[cardId] }));
  };

  return (
    <div className="wallet-tab">
      <div className="tab-header-card">
        <div>
          <h1 className="tab-title">
            <Wallet size={24} />
            我的卡包（已持有 {myCardIds.length} 張）
          </h1>
          <p className="tab-desc">
            勾選你目前手上的信用卡、設定帳單結帳日並追蹤需登錄活動；系統會自動計算假日提前結帳與 1～3 工作天入帳安全期限。
          </p>
        </div>

        <div className="wallet-bulk-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onApplyStarterPack}
          >
            <Sparkles size={16} />
            一鍵帶入常見新手組
          </button>
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={onClearAll}
            disabled={myCardIds.length === 0}
          >
            <Trash2 size={16} />
            清空全部
          </button>
        </div>
      </div>

      {ownedCards.length > 0 &&
        (ownedRegistrations.length > 0 || missingBillingDayCards.length > 0) && (
          <section className="wallet-reminders-panel">
            <div className="wallet-reminders-header">
              <div className="wallet-reminders-title">
                <BellRing size={19} />
                <h2>我的卡包登錄與結帳提醒</h2>
                {uncheckedRegCount > 0 ? (
                  <span className="reminder-badge-pending">
                    尚有 {uncheckedRegCount} 項未勾選
                  </span>
                ) : ownedRegistrations.length > 0 ? (
                  <span className="reminder-badge-done">全數已勾選確認</span>
                ) : null}
              </div>
              <p className="wallet-reminders-sub">
                勾選狀態會自動存於瀏覽器；「每日切換」每天自動重設、「每月／每季」跨期自動重新提醒。
              </p>
            </div>

            {missingBillingDayCards.length > 0 && (
              <div className="billing-missing-alert">
                <CalendarClock size={17} />
                <div>
                  <strong>帳單週期結帳日尚未設定：</strong>
                  你持有的{' '}
                  {missingBillingDayCards.map((c) => `${c.bank}${c.name}`).join('、')}{' '}
                  是以「帳單週期」計算回饋上限，請在下方對應卡片中選擇「每月結帳日」，才能準確換算本期與假日提前入帳截止日。
                </div>
              </div>
            )}

            {ownedRegistrations.length > 0 && (
              <div className="reg-checklist">
                {ownedRegistrations.map(({ card, item, periodKey, checked }) => (
                  <label
                    key={periodKey}
                    className={`reg-check-row ${checked ? 'is-checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      className="reg-checkbox-input"
                      checked={checked}
                      onChange={() => onToggleRegCheck(periodKey)}
                    />
                    <div className="reg-check-body">
                      <div className="reg-check-top">
                        <span className="reg-card-tag">
                          {card.bank} {card.name}
                        </span>
                        <span className="reg-freq-pill">
                          {formatFrequencyLabel(item.frequency)}
                        </span>
                        <span className="reg-title-text">{item.title}</span>
                      </div>
                      <div className="reg-timing-note">
                        ⏰ {item.timingNote}
                        {item.requiredFor ? `（適用：${item.requiredFor}）` : ''}
                      </div>
                    </div>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="reg-ext-link"
                        onClick={(e) => e.stopPropagation()}
                        title="前往銀行官網或活動頁"
                      >
                        官網
                        <ExternalLink size={12} />
                      </a>
                    )}
                  </label>
                ))}
              </div>
            )}
          </section>
        )}

      <div className="filter-bar">
        <div className="filter-input-wrap">
          <Search size={17} className="filter-icon" />
          <input
            type="text"
            className="filter-input"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜尋銀行、卡名或特色標籤..."
            aria-label="搜尋卡包中的卡片"
          />
        </div>

        <select
          className="filter-select"
          value={selectedBank}
          onChange={(e) => setSelectedBank(e.target.value)}
          aria-label="依銀行篩選"
        >
          {banks.map((bank) => (
            <option key={bank} value={bank}>
              {bank}
            </option>
          ))}
        </select>
      </div>

      {filteredCards.length === 0 ? (
        <div className="empty-state-box">
          沒有符合篩選條件的信用卡，請調整銀行或搜尋關鍵字。
        </div>
      ) : (
        <div className="wallet-grid">
          {filteredCards.map((card) => {
            const owned = mySet.has(card.id);
            const isConfirmed = card.status2027 === 'confirmed_2027';
            const domesticBase = getBaseRateInfo(card.baseRates?.domestic);
            const userBillingDay = cardSettings[card.id]?.billingDay;
            const cycleDesc = getCycleDescriptor(card.cycleType, userBillingDay);
            const cardRegItems = card.registrations ?? [];
            const cardLedgerEntries = owned
              ? spendLedger.filter(
                  (e) => e.cardId === card.id && e.cycleKey === cycleDesc.cycleKey,
                )
              : [];
            const cardCycleSpent = owned
              ? sumAllCycleSpendForCard(spendLedger, card.id, cycleDesc.cycleKey)
              : 0;
            const ledgerOpen = Boolean(showLedgerForCard[card.id]);

            return (
              <div
                key={card.id}
                className={`wallet-card ${owned ? 'wallet-card-selected' : ''}`}
              >
                <div className="wallet-card-top">
                  <div className="wallet-card-badges">
                    <span className="bank-tag">{card.bank}</span>
                    <span
                      className={`status-pill-mini ${
                        isConfirmed ? 'status-confirmed' : 'status-pending'
                      }`}
                    >
                      {isConfirmed ? (
                        <>
                          <CheckCircle2 size={12} />
                          2027 已公告
                        </>
                      ) : (
                        <>
                          <Clock size={12} />
                          暫列 2026H2
                        </>
                      )}
                    </span>
                  </div>

                  <button
                    type="button"
                    className={`own-toggle-btn ${owned ? 'owned' : ''}`}
                    onClick={() => onToggleOwned(card.id)}
                  >
                    {owned ? (
                      <>
                        <Check size={15} />
                        已持有
                      </>
                    ) : (
                      <>
                        <Plus size={15} />
                        選取
                      </>
                    )}
                  </button>
                </div>

                <h3 className="wallet-card-name">{card.name}</h3>
                <p className="wallet-card-summary">{card.summary}</p>

                <div className="wallet-card-meta">
                  <span>國內基本 {domesticBase.rate}%</span>
                  <span>•</span>
                  <span>{card.rewardType}</span>
                </div>

                {owned && (
                  <div className="wallet-card-tracker">
                    <div className="wallet-cycle-row">
                      <span className="wallet-cycle-badge">
                        <CalendarClock size={13} />
                        {cycleDesc.cycleLabel}
                      </span>

                      {(card.cycleType === 'billing_cycle' ||
                        typeof userBillingDay === 'number') && (
                        <label className="billing-day-label">
                          <span>結帳日：</span>
                          <select
                            className="billing-day-select"
                            value={userBillingDay ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              onSetBillingDay(
                                card.id,
                                val ? Number(val) : undefined,
                              );
                            }}
                            aria-label={`${card.name} 每月結帳日`}
                          >
                            <option value="">請選擇</option>
                            {BILLING_DAY_OPTIONS.map((d) => (
                              <option key={d} value={d}>
                                每月 {d} 日
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>

                    {cycleDesc.billingWindow ? (
                      <div className="billing-window-box">
                        <div className="billing-window-dates">
                          <span>本期：{cycleDesc.billingWindow.periodLabel}</span>
                          <span>
                            安全刷卡日：
                            <strong>
                              {formatMonthDay(
                                cycleDesc.billingWindow.safeLastSpendDate,
                              )}
                            </strong>{' '}
                            前
                          </span>
                        </div>
                        {cycleDesc.billingWindow.warningMessage && (
                          <div
                            className={`billing-window-warn ${
                              cycleDesc.billingWindow.isInPostingBufferZone
                                ? 'is-urgent'
                                : ''
                            }`}
                          >
                            <AlertTriangle size={13} />
                            <span>{cycleDesc.billingWindow.warningMessage}</span>
                          </div>
                        )}
                      </div>
                    ) : card.cycleType === 'billing_cycle' ? (
                      <div className="billing-window-need">
                        ⚠️ 尚未設定每月結帳日，暫以當月累計；請選擇上方結帳日以啟用假日提前與入帳緩衝提醒。
                      </div>
                    ) : (
                      <div className="wallet-period-sub">{cycleDesc.periodText}</div>
                    )}

                    {cardRegItems.length > 0 && (
                      <div className="wallet-card-regs">
                        {cardRegItems.map((reg) => {
                          const pKey = getRegistrationPeriodKey(card.id, reg);
                          const isDone = Boolean(regChecks[pKey]);
                          return (
                            <label
                              key={pKey}
                              className={`wallet-mini-reg ${isDone ? 'done' : ''}`}
                            >
                              <input
                                type="checkbox"
                                checked={isDone}
                                onChange={() => onToggleRegCheck(pKey)}
                              />
                              <span>
                                [{formatFrequencyLabel(reg.frequency)}] {reg.title}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div className="wallet-ledger-bar">
                      <span className="wallet-ledger-sum">
                        <ReceiptText size={13} />
                        本週期已速記：
                        <strong>NT$ {cardCycleSpent.toLocaleString()}</strong>
                      </span>
                      {cardLedgerEntries.length > 0 && (
                        <button
                          type="button"
                          className="wallet-ledger-toggle"
                          onClick={() => toggleLedgerDrawer(card.id)}
                        >
                          {ledgerOpen ? (
                            <>
                              收合明細 <ChevronUp size={13} />
                            </>
                          ) : (
                            <>
                              明細 ({cardLedgerEntries.length}){' '}
                              <ChevronDown size={13} />
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {ledgerOpen && cardLedgerEntries.length > 0 && (
                      <div className="wallet-ledger-list">
                        {cardLedgerEntries.map((entry) => (
                          <div key={entry.id} className="wallet-ledger-item">
                            <span className="ledger-item-info">
                              {entry.dateISO.slice(5)}｜{entry.merchantName}
                            </span>
                            <span className="ledger-item-amt">
                              NT$ {entry.amount.toLocaleString()}
                              <button
                                type="button"
                                className="ledger-del-btn"
                                onClick={() => onDeleteSpendEntry(entry.id)}
                                title="刪除此筆紀錄"
                                aria-label="刪除此筆消費紀錄"
                              >
                                ×
                              </button>
                            </span>
                          </div>
                        ))}
                        <div className="wallet-ledger-clear-row">
                          <button
                            type="button"
                            className="ledger-clear-btn"
                            onClick={() =>
                              onClearCardCycleSpend(card.id, cycleDesc.cycleKey)
                            }
                          >
                            清空此卡本週期速記
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="wallet-card-footer">
                  <div className="tag-row-compact">
                    {card.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="tag-chip-sm">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn-link-detail"
                    onClick={() => onSelectCardDetail(card)}
                  >
                    <Info size={14} />
                    看詳細規則
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
