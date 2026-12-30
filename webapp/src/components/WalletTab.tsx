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
  CreditCard,
  ExternalLink,
  Flame,
  Info,
  Plus,
  ReceiptText,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  STANDARD_PAYMENTS,
  type BankBillingDays,
  type CardDetail,
  type CardRegistrationItem,
  type PaymentMethod,
  type RegistrationCheckMap,
  type SpendLedgerEntry,
  type TransitCardType,
  type UserCardSetting,
  type UserCardSettings,
} from '../types/creditCard';
import { getBaseRateInfo } from '../utils/dataLoaders';
import {
  formatFrequencyLabel,
  formatMonthDay,
  getCycleDescriptor,
  getRegistrationPeriodKey,
} from '../utils/billingCycle';
import {
  BASIC_PREFERRED_PAYMENTS,
  classifyRewardKind,
  getCardNetworks,
  getCardPlanOptions,
  getCardTierOptions,
  getCardTransitOptions,
  getEffectiveBillingDay,
  getEffectiveNetwork,
  getEffectiveTier,
  getEffectiveTransitCard,
  getEligibleRegistrations,
  sumAllCycleSpendForCard,
} from '../utils/userTracking';

interface WalletTabProps {
  cards: CardDetail[];
  myCardIds: string[];
  cardSettings: UserCardSettings;
  bankBillingDays: BankBillingDays;
  regChecks: RegistrationCheckMap;
  spendLedger: SpendLedgerEntry[];
  preferredPayments: PaymentMethod[];
  onTogglePreferredPayment: (pm: PaymentMethod) => void;
  onSetPreferredPayments: (list: PaymentMethod[]) => void;
  onToggleOwned: (cardId: string) => void;
  onClearAll: () => void;
  onApplyStarterPack: () => void;
  onSelectCardDetail: (card: CardDetail) => void;
  onSetBankBillingDay: (bank: string, billingDay: number | undefined) => void;
  onUpdateCardSetting: (cardId: string, patch: Partial<UserCardSetting>) => void;
  onToggleRegCheck: (periodKey: string) => void;
  onDeleteSpendEntry: (entryId: string) => void;
  onClearCardCycleSpend: (cardId: string, cycleKey: string) => void;
  onGoToDirectory: () => void;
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
  bankBillingDays,
  regChecks,
  spendLedger,
  preferredPayments,
  onTogglePreferredPayment,
  onSetPreferredPayments,
  onToggleOwned,
  onClearAll,
  onApplyStarterPack,
  onSelectCardDetail,
  onSetBankBillingDay,
  onUpdateCardSetting,
  onToggleRegCheck,
  onDeleteSpendEntry,
  onClearCardCycleSpend,
  onGoToDirectory,
  onOpenUserSync,
}: WalletTabProps) {
  const [selectedBank, setSelectedBank] = useState<string>('全部銀行');
  const [keyword, setKeyword] = useState<string>('');
  const [remindersOpen, setRemindersOpen] = useState<boolean>(false);
  const [paymentsOpen, setPaymentsOpen] = useState<boolean>(false);
  const [expandedSettingsMap, setExpandedSettingsMap] = useState<Record<string, boolean>>({});
  const [showLedgerForCard, setShowLedgerForCard] = useState<Record<string, boolean>>({});

  const preferredSet = useMemo(() => new Set<string>(preferredPayments), [preferredPayments]);
  const disabledPayments = useMemo(
    () => STANDARD_PAYMENTS.filter((pm) => !preferredSet.has(pm)),
    [preferredSet],
  );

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

  const missingBillingDayBanks = useMemo(() => {
    const bankMap = new Map<string, CardDetail[]>();
    for (const card of ownedCards) {
      if (card.cycleType !== 'billing_cycle') continue;
      if (
        typeof getEffectiveBillingDay(card, bankBillingDays, cardSettings[card.id]) ===
        'number'
      ) {
        continue;
      }
      const list = bankMap.get(card.bank) || [];
      list.push(card);
      bankMap.set(card.bank, list);
    }
    return Array.from(bankMap.entries()).map(([bank, bankCards]) => ({
      bank,
      cards: bankCards,
    }));
  }, [ownedCards, bankBillingDays, cardSettings]);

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

  const toggleCardSettings = (cardId: string) => {
    setExpandedSettingsMap((prev) => ({ ...prev, [cardId]: !prev[cardId] }));
  };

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
            只顯示你已持有的卡片。點一下任一張卡片可展開設定卡別、方案、回饋條件與結帳日。
          </p>
        </div>

        <div className="wallet-bulk-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onGoToDirectory}
          >
            <Plus size={16} />
            加新卡
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={onOpenUserSync}
          >
            <Share2 size={16} />
            同步備份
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

      <section className="preferred-payments-panel">
        <button
          type="button"
          className="wallet-reminders-toggle"
          onClick={() => setPaymentsOpen((prev) => !prev)}
        >
          <div className="wallet-reminders-title">
            <CreditCard size={17} />
            <h2>我喜歡的支付方式</h2>
            <span className="reminder-badge-done">
              已啟用 {preferredPayments.length} / {STANDARD_PAYMENTS.length}
            </span>
            {disabledPayments.length > 0 && (
              <span className="reminder-badge-pending">
                已排除 {disabledPayments.slice(0, 3).join('、')}
                {disabledPayments.length > 3 ? ` 等${disabledPayments.length}項` : ''}
              </span>
            )}
          </div>
          <span className="wallet-reminders-caret">
            {paymentsOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </span>
        </button>

        {paymentsOpen && (
          <div className="preferred-payments-body">
            <p className="wallet-reminders-sub">
              取消勾選沒在用的支付工具（例如不常用「街口支付」），搜尋店家時就不會再列出該支付專屬的優惠。
            </p>
            <div className="preferred-pm-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onSetPreferredPayments([...STANDARD_PAYMENTS])}
              >
                全部勾選
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onSetPreferredPayments([...BASIC_PREFERRED_PAYMENTS])}
              >
                只留常用（實體/線上/Apple/Google/LINE/悠遊卡）
              </button>
            </div>
            <div className="preferred-pm-grid">
              {STANDARD_PAYMENTS.map((pm) => {
                const checked = preferredSet.has(pm);
                return (
                  <button
                    key={pm}
                    type="button"
                    className={`preferred-pm-chip ${checked ? 'checked' : ''}`}
                    onClick={() => onTogglePreferredPayment(pm)}
                    aria-pressed={checked}
                  >
                    <span className="preferred-pm-box">
                      {checked && <Check size={12} />}
                    </span>
                    <span>{pm}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {ownedCards.length === 0 ? (
        <div className="empty-wallet-cta">
          <div className="empty-wallet-text">
            <strong>你的卡包目前還是空的</strong>
            <p>
              點下方按鈕挑選你手上的卡片，或是直接帶入常見新手組，出門結帳就能秒查刷哪張！
            </p>
          </div>
          <div className="empty-wallet-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onGoToDirectory}
            >
              <Flame size={16} />
              去熱門圖鑑挑卡片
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
              從其他瀏覽器同步資料
            </button>
          </div>
        </div>
      ) : (
        <>
          {(ownedRegistrations.length > 0 ||
            missingBillingDayBanks.length > 0 ||
            missingVariantCards.length > 0) && (
            <section className="wallet-reminders-panel">
              <button
                type="button"
                className="wallet-reminders-toggle"
                onClick={() => setRemindersOpen((prev) => !prev)}
              >
                <div className="wallet-reminders-title">
                  <BellRing size={17} />
                  <h2>登錄與待設定提醒</h2>
                  {uncheckedRegCount > 0 ? (
                    <span className="reminder-badge-pending">
                      {uncheckedRegCount} 項待登錄
                    </span>
                  ) : ownedRegistrations.length > 0 ? (
                    <span className="reminder-badge-done">登錄已確認</span>
                  ) : null}
                  {missingBillingDayBanks.length > 0 && (
                    <span className="reminder-badge-pending">
                      {missingBillingDayBanks.length} 家銀行未設結帳日
                    </span>
                  )}
                  {missingVariantCards.length > 0 && (
                    <span className="reminder-badge-pending">
                      {missingVariantCards.length} 張待選卡別
                    </span>
                  )}
                </div>
                <span className="wallet-reminders-caret">
                  {remindersOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </span>
              </button>

              {remindersOpen && (
                <div className="wallet-reminders-body">
                  {missingVariantCards.length > 0 && (
                    <div className="billing-missing-alert">
                      <Info size={16} />
                      <div>
                        <strong>建議指定卡別：</strong>
                        {missingVariantCards.map((c) => `${c.bank}${c.name}`).join('、')}{' '}
                        有多種發卡組織或交通卡，點卡片下方「調整設定」選擇後就能精準篩掉不適用優惠。
                      </div>
                    </div>
                  )}

                  {missingBillingDayBanks.length > 0 && (
                    <div className="billing-missing-alert">
                      <CalendarClock size={16} />
                      <div className="billing-missing-content">
                        <div>
                          <strong>結帳日尚未設定（同銀行信用卡共用，設定一次即可）：</strong>
                        </div>
                        <div className="billing-missing-bank-list">
                          {missingBillingDayBanks.map(({ bank, cards: bankCards }) => (
                            <div key={bank} className="billing-missing-bank-row">
                              <span className="billing-missing-bank-name">
                                {bank}（{bankCards.map((c) => c.name).join('、')}）
                              </span>
                              <select
                                className="billing-day-select"
                                value=""
                                onChange={(e) => {
                                  const val = e.target.value;
                                  onSetBankBillingDay(bank, val ? Number(val) : undefined);
                                }}
                              >
                                <option value="">請選擇結帳日</option>
                                {BILLING_DAY_OPTIONS.map((d) => (
                                  <option key={d} value={d}>
                                    每月 {d} 日
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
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
                            </div>
                          </div>
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="reg-ext-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              官網
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {ownedCards.length > 3 && (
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
            <div className="wallet-compact-grid">
              {filteredOwnedCards.map((card) => {
                const isConfirmed = card.status2027 === 'confirmed_2027';
                const domesticBase = getBaseRateInfo(card.baseRates?.domestic);
                const userSetting = cardSettings[card.id];
                const userBillingDay = getEffectiveBillingDay(card, bankBillingDays, userSetting);
                const cycleDesc = getCycleDescriptor(card.cycleType, userBillingDay);
                const cardRegItems = getEligibleRegistrations(card, userSetting);
                const networks = getCardNetworks(card);
                const transitOpts = getCardTransitOptions(card);
                const planOptions = getCardPlanOptions(card);
                const tierOptions = getCardTierOptions(card);
                const effectiveNet = getEffectiveNetwork(card, userSetting);
                const effectiveTransit = getEffectiveTransitCard(card, userSetting);
                const effectiveTier = getEffectiveTier(card, userSetting);
                const rewardMeta = classifyRewardKind(card);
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
                const isExpanded = Boolean(expandedSettingsMap[card.id]);
                const ledgerOpen = Boolean(showLedgerForCard[card.id]);
                const uncheckedCardRegs = cardRegItems.filter(
                  (r) => !regChecks[getRegistrationPeriodKey(card.id, r)],
                ).length;

                return (
                  <div key={card.id} className="wallet-compact-card">
                    <div className="wallet-compact-head">
                      <div className="wallet-card-badges">
                        <span className="bank-tag">{card.bank}</span>
                        <span
                          className={`reward-kind-pill kind-${rewardMeta.kind}`}
                        >
                          {rewardMeta.badgeText}
                        </span>
                        <span
                          className={`status-pill-mini ${
                            isConfirmed ? 'status-confirmed' : 'status-pending'
                          }`}
                        >
                          {isConfirmed ? (
                            <>
                              <CheckCircle2 size={11} />
                              2027
                            </>
                          ) : (
                            <>
                              <Clock size={11} />
                              待公告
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
                        移出
                      </button>
                    </div>

                    <div className="wallet-compact-title-row">
                      <h3 className="wallet-compact-name">{card.name}</h3>
                      <span className="wallet-compact-base">
                        一般消費 {displayDomesticBase}%
                      </span>
                    </div>

                    <p className="wallet-compact-summary">{card.summary}</p>

                    <div className="wallet-status-chips">
                      <span className="variant-fixed-pill">
                        {effectiveNet || '卡別未選'}
                      </span>
                      <span className="variant-fixed-pill">
                        {effectiveTransit || '票證未選'}
                      </span>
                      {effectiveTier && (
                        <span className="variant-fixed-pill tier">
                          {effectiveTier.name}
                        </span>
                      )}
                      {userSetting?.selectedPlan && (
                        <span className="variant-fixed-pill plan">
                          方案：{userSetting.selectedPlan}
                        </span>
                      )}
                      {card.cycleType === 'billing_cycle' &&
                        typeof userBillingDay === 'number' && (
                          <span className="variant-fixed-pill">
                            {userBillingDay} 日結帳
                          </span>
                        )}
                      {cardCycleSpent > 0 && (
                        <span className="variant-fixed-pill spent">
                          已記 NT${cardCycleSpent.toLocaleString()}
                        </span>
                      )}
                      {uncheckedCardRegs > 0 && (
                        <span className="variant-fixed-pill warn">
                          {uncheckedCardRegs} 項未登錄
                        </span>
                      )}
                    </div>

                    <div className="wallet-compact-footer">
                      <button
                        type="button"
                        className="wallet-expand-btn"
                        onClick={() => toggleCardSettings(card.id)}
                      >
                        <Settings2 size={14} />
                        <span>{isExpanded ? '收合設定與明細' : '調整設定・登錄・明細'}</span>
                        {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>

                      <button
                        type="button"
                        className="btn-link-detail"
                        onClick={() => onSelectCardDetail(card)}
                      >
                        <Info size={14} />
                        詳細規則
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="wallet-card-tracker">
                        {(tierOptions.length > 0 ||
                          planOptions.length > 0 ||
                          networks.length > 1 ||
                          transitOpts.length > 1) && (
                          <div className="variant-selectors-row">
                            {tierOptions.length > 0 && (
                              <label className="variant-select-label variant-plan-full">
                                <span>{card.tierLabel || '優惠條件'}：</span>
                                <select
                                  className="variant-select"
                                  value={effectiveTier?.name ?? ''}
                                  onChange={(e) =>
                                    onUpdateCardSetting(card.id, {
                                      selectedTier: e.target.value || undefined,
                                    })
                                  }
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
                                <span>卡別：</span>
                                <select
                                  className="variant-select"
                                  value={userSetting?.selectedNetwork ?? ''}
                                  onChange={(e) =>
                                    onUpdateCardSetting(card.id, {
                                      selectedNetwork: e.target.value || undefined,
                                    })
                                  }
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
                                <span>交通卡：</span>
                                <select
                                  className="variant-select"
                                  value={userSetting?.selectedTransitCard ?? ''}
                                  onChange={(e) =>
                                    onUpdateCardSetting(card.id, {
                                      selectedTransitCard:
                                        (e.target.value as TransitCardType) || undefined,
                                    })
                                  }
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

                        <div className="wallet-cycle-row">
                          <span className="wallet-cycle-badge">
                            <CalendarClock size={13} />
                            {cycleDesc.cycleLabel}
                          </span>

                          {card.cycleType === 'billing_cycle' && (
                            <label className="billing-day-label">
                              <span>{card.bank}結帳日（同銀行共用）：</span>
                              <select
                                className="billing-day-select"
                                value={userBillingDay ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  onSetBankBillingDay(
                                    card.bank,
                                    val ? Number(val) : undefined,
                                  );
                                }}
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
                            ⚠️ 尚未設定每月結帳日，暫以當月累計；選擇後可自動計算假日提前結帳與安全刷卡日。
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
