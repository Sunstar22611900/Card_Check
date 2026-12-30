import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flame,
  Info,
  Plus,
  ReceiptText,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  CardDetail,
  CardRegistrationItem,
  RegistrationCheckMap,
  SpendLedgerEntry,
  TransitCardType,
  UserCardSetting,
  UserCardSettings,
} from '../types/creditCard';
import { getBaseRateInfo } from '../utils/dataLoaders';
import {
  formatFrequencyLabel,
  formatMonthDay,
  getCycleDescriptor,
  getRegistrationPeriodKey,
} from '../utils/billingCycle';
import {
  getCardNetworks,
  getCardPlanOptions,
  getCardTierOptions,
  getCardTransitOptions,
  getEffectiveTier,
  getEligibleRegistrations,
  sumAllCycleSpendForCard,
} from '../utils/userTracking';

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
  onUpdateCardSetting: (cardId: string, patch: Partial<UserCardSetting>) => void;
  onToggleRegCheck: (periodKey: string) => void;
  onDeleteSpendEntry: (entryId: string) => void;
  onClearCardCycleSpend: (cardId: string, cycleKey: string) => void;
  onGoToPopular: () => void;
  onOpenUserSync: () => void;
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
  onUpdateCardSetting,
  onToggleRegCheck,
  onDeleteSpendEntry,
  onClearCardCycleSpend,
  onGoToPopular,
  onOpenUserSync,
}: WalletTabProps) {
  const [selectedBank, setSelectedBank] = useState<string>('全部銀行');
  const [keyword, setKeyword] = useState<string>('');
  const [remindersOpen, setRemindersOpen] = useState<boolean>(true);
  const [showLedgerForCard, setShowLedgerForCard] = useState<Record<string, boolean>>({});

  const mySet = useMemo(() => new Set(myCardIds), [myCardIds]);
  const ownedCards = useMemo(
    () => cards.filter((c) => mySet.has(c.id)),
    [cards, mySet],
  );

  const ownedRegistrations = useMemo<FlattenedRegistration[]>(() => {
    const list: FlattenedRegistration[] = [];
    for (const card of ownedCards) {
      for (const item of getEligibleRegistrations(card, cardSettings[card.id])) {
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
  }, [ownedCards, cardSettings, regChecks]);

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

  const missingVariantCards = useMemo(
    () =>
      ownedCards.filter((c) => {
        const nets = getCardNetworks(c);
        const transits = getCardTransitOptions(c);
        const st = cardSettings[c.id];
        return (
          (nets.length > 1 && !st?.selectedNetwork) ||
          (transits.length > 1 && !st?.selectedTransitCard)
        );
      }),
    [ownedCards, cardSettings],
  );

  const banks = useMemo(() => {
    const bankList = Array.from(new Set(ownedCards.map((c) => c.bank)));
    return ['全部銀行', ...bankList];
  }, [ownedCards]);

  const filteredOwnedCards = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return ownedCards.filter((card) => {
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
  }, [ownedCards, selectedBank, keyword]);

  const toggleLedgerDrawer = (cardId: string) => {
    setShowLedgerForCard((prev) => ({ ...prev, [cardId]: !prev[cardId] }));
  };

  return (
    <div className="wallet-tab">
      <div className="tab-header-card">
        <div>
          <h1 className="tab-title">
            <Wallet size={22} />
            我的卡包（{ownedCards.length} 張）
          </h1>
          <p className="tab-desc hide-on-mobile">
            此處僅顯示你目前持有的信用卡，可設定卡別、交通卡聯名、回饋等級、目前切換方案、結帳日與跨裝置同步。
          </p>
        </div>

        <div className="wallet-bulk-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onGoToPopular}
          >
            <Plus size={16} />
            新增卡片
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={onOpenUserSync}
          >
            <Share2 size={16} />
            跨裝置同步
          </button>
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={onClearAll}
            disabled={ownedCards.length === 0}
          >
            <Trash2 size={16} />
            清空
          </button>
        </div>
      </div>

      {ownedCards.length === 0 ? (
        <div className="empty-wallet-cta">
          <div className="empty-wallet-text">
            <strong>你的卡包目前還是空的</strong>
            <p>
              前往「推薦熱門卡片」挑選你手上的信用卡，或一鍵帶入常見新手組，即可管理登錄提醒、等級條件與帳單結帳日！
            </p>
          </div>
          <div className="empty-wallet-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onGoToPopular}
            >
              <Flame size={16} />
              瀏覽推薦熱門卡片
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onApplyStarterPack}
            >
              <Sparkles size={16} />
              一鍵帶入常見新手組
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={onOpenUserSync}
            >
              <Share2 size={16} />
              從其他瀏覽器還原資料
            </button>
          </div>
        </div>
      ) : (
        <>
          {(ownedRegistrations.length > 0 ||
            missingBillingDayCards.length > 0 ||
            missingVariantCards.length > 0) && (
            <section className="wallet-reminders-panel">
              <button
                type="button"
                className="wallet-reminders-toggle"
                onClick={() => setRemindersOpen((prev) => !prev)}
              >
                <div className="wallet-reminders-title">
                  <BellRing size={18} />
                  <h2>登錄與卡別設定提醒</h2>
                  {uncheckedRegCount > 0 ? (
                    <span className="reminder-badge-pending">
                      {uncheckedRegCount} 項未登錄
                    </span>
                  ) : ownedRegistrations.length > 0 ? (
                    <span className="reminder-badge-done">已全數確認</span>
                  ) : null}
                  {missingBillingDayCards.length > 0 && (
                    <span className="reminder-badge-pending">
                      {missingBillingDayCards.length} 張未設結帳日
                    </span>
                  )}
                  {missingVariantCards.length > 0 && (
                    <span className="reminder-badge-pending">
                      {missingVariantCards.length} 張待選卡別/交通卡
                    </span>
                  )}
                </div>
                <span className="wallet-reminders-caret">
                  {remindersOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </span>
              </button>

              {remindersOpen && (
                <>
                  <p className="wallet-reminders-sub hide-on-mobile">
                    選定發卡組織、交通卡與回饋等級後，系統只會顯示真正適用你手上卡片的登錄項目與回饋率。
                  </p>

                  {missingVariantCards.length > 0 && (
                    <div className="billing-missing-alert">
                      <Info size={17} />
                      <div>
                        <strong>卡別／交通卡尚未指定：</strong>
                        {missingVariantCards.map((c) => `${c.bank}${c.name}`).join('、')}{' '}
                        發行多種發卡組織或票證版本，請於下方選擇實際持有版本，即可精準過濾不適用優惠。
                      </div>
                    </div>
                  )}

                  {missingBillingDayCards.length > 0 && (
                    <div className="billing-missing-alert">
                      <CalendarClock size={17} />
                      <div>
                        <strong>帳單週期結帳日尚未設定：</strong>
                        {missingBillingDayCards.map((c) => `${c.bank}${c.name}`).join('、')}{' '}
                        以「帳單週期」計算上限，請於下方卡片選擇每月結帳日。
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
                </>
              )}
            </section>
          )}

          {ownedCards.length > 2 && (
            <div className="filter-bar">
              <div className="filter-input-wrap">
                <Search size={17} className="filter-icon" />
                <input
                  type="text"
                  className="filter-input"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜尋我的卡包中的銀行或卡名..."
                  aria-label="搜尋我的卡包"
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
          )}

          {filteredOwnedCards.length === 0 ? (
            <div className="empty-state-box">
              卡包內沒有符合篩選條件的卡片，請調整銀行或搜尋關鍵字。
            </div>
          ) : (
            <div className="wallet-grid">
              {filteredOwnedCards.map((card) => {
                const isConfirmed = card.status2027 === 'confirmed_2027';
                const domesticBase = getBaseRateInfo(card.baseRates?.domestic);
                const userSetting = cardSettings[card.id];
                const userBillingDay = userSetting?.billingDay;
                const cycleDesc = getCycleDescriptor(card.cycleType, userBillingDay);
                const cardRegItems = getEligibleRegistrations(card, userSetting);
                const networks = getCardNetworks(card);
                const transitOpts = getCardTransitOptions(card);
                const planOptions = getCardPlanOptions(card);
                const tierOptions = getCardTierOptions(card);
                const effectiveTier = getEffectiveTier(card, userSetting);
                const displayDomesticBase =
                  effectiveTier?.domesticBaseOverride ?? domesticBase.rate;
                const cardLedgerEntries = spendLedger.filter(
                  (e) => e.cardId === card.id && e.cycleKey === cycleDesc.cycleKey,
                );
                const cardCycleSpent = sumAllCycleSpendForCard(
                  spendLedger,
                  card.id,
                  cycleDesc.cycleKey,
                );
                const ledgerOpen = Boolean(showLedgerForCard[card.id]);

                return (
                  <div key={card.id} className="wallet-card wallet-card-selected">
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
                              2027
                            </>
                          ) : (
                            <>
                              <Clock size={12} />
                              2026H2
                            </>
                          )}
                        </span>
                      </div>

                      <button
                        type="button"
                        className="btn-remove-owned"
                        onClick={() => onToggleOwned(card.id)}
                        title="從我的卡包移除"
                      >
                        <Trash2 size={13} />
                        移除
                      </button>
                    </div>

                    <h3 className="wallet-card-name">{card.name}</h3>
                    <p className="wallet-card-summary">{card.summary}</p>

                    <div className="wallet-card-meta">
                      <span>國內基本 {displayDomesticBase}%</span>
                      <span>•</span>
                      <span>{card.rewardType}</span>
                    </div>

                    <div className="wallet-card-tracker">
                      {(tierOptions.length > 0 ||
                        planOptions.length > 0 ||
                        networks.length > 1 ||
                        transitOpts.length > 1) && (
                        <div className="variant-selectors-row">
                          {tierOptions.length > 0 && (
                            <label className="variant-select-label variant-plan-full">
                              <span>{card.tierLabel || '回饋等級'}：</span>
                              <select
                                className="variant-select"
                                value={effectiveTier?.name ?? ''}
                                onChange={(e) =>
                                  onUpdateCardSetting(card.id, {
                                    selectedTier: e.target.value || undefined,
                                  })
                                }
                                aria-label={`${card.name} ${card.tierLabel || '回饋等級'}`}
                              >
                                {tierOptions.map((tier) => (
                                  <option key={tier.name} value={tier.name}>
                                    {tier.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          {planOptions.length > 0 && (
                            <label className="variant-select-label variant-plan-full">
                              <span>目前方案：</span>
                              <select
                                className="variant-select"
                                value={userSetting?.selectedPlan ?? ''}
                                onChange={(e) =>
                                  onUpdateCardSetting(card.id, {
                                    selectedPlan: e.target.value || undefined,
                                  })
                                }
                                aria-label={`${card.name} 目前切換方案`}
                              >
                                <option value="">自動推薦最佳方案</option>
                                {planOptions.map((pl) => (
                                  <option key={pl.name} value={pl.name}>
                                    {pl.label || pl.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          {networks.length > 1 && (
                            <label className="variant-select-label">
                              <span>發卡組織：</span>
                              <select
                                className="variant-select"
                                value={userSetting?.selectedNetwork ?? ''}
                                onChange={(e) =>
                                  onUpdateCardSetting(card.id, {
                                    selectedNetwork: e.target.value || undefined,
                                  })
                                }
                                aria-label={`${card.name} 發卡組織`}
                              >
                                <option value="">請選擇卡別</option>
                                {networks.map((net) => (
                                  <option key={net} value={net}>
                                    {net}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          {transitOpts.length > 1 && (
                            <label className="variant-select-label">
                              <span>交通卡聯名：</span>
                              <select
                                className="variant-select"
                                value={userSetting?.selectedTransitCard ?? ''}
                                onChange={(e) =>
                                  onUpdateCardSetting(card.id, {
                                    selectedTransitCard:
                                      (e.target.value as TransitCardType) || undefined,
                                  })
                                }
                                aria-label={`${card.name} 交通卡聯名`}
                              >
                                <option value="">請選擇票證</option>
                                {transitOpts.map((tr) => (
                                  <option key={tr} value={tr}>
                                    {tr}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      )}

                      {networks.length === 1 && transitOpts.length === 1 && (
                        <div className="variant-fixed-pills">
                          <span className="variant-fixed-pill">{networks[0]}</span>
                          <span className="variant-fixed-pill">{transitOpts[0]}</span>
                        </div>
                      )}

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
                        詳細規則
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
