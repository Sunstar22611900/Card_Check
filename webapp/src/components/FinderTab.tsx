import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Info,
  MapPin,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CardDetail,
  CardRecommendation,
  Merchant,
  RegistrationCheckMap,
  SpendContextMode,
  SpendLedgerEntry,
  TransitCardType,
  UserCardSetting,
  UserCardSettings,
} from '../types/creditCard';
import {
  recommendForMerchant,
  resolveMerchantFromQuery,
  searchMerchants,
} from '../utils/recommender';
import { getCardExpiryStatus } from '../utils/expiry';
import {
  formatDateISO,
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
  getEffectiveNetwork,
  getEffectiveTier,
  getEffectiveTransitCard,
  getEligibleRegistrations,
  sumCycleSpend,
} from '../utils/userTracking';
import { AddMerchantModal } from './AddMerchantModal';

interface FinderTabProps {
  merchants: Merchant[];
  customMerchants: Merchant[];
  cards: CardDetail[];
  myCardIds: string[];
  expiredCount: number;
  cardSettings: UserCardSettings;
  regChecks: RegistrationCheckMap;
  spendLedger: SpendLedgerEntry[];
  onToggleOwned: (cardId: string) => void;
  onSelectCardDetail: (card: CardDetail) => void;
  onGoToWallet: () => void;
  onApplyStarterPack: () => void;
  onAddCustomMerchant: (merchant: Merchant) => void;
  onDeleteCustomMerchant: (merchantId: string) => void;
  onOpenDataSync: () => void;
  onSetBillingDay: (cardId: string, billingDay: number | undefined) => void;
  onUpdateCardSetting: (cardId: string, patch: Partial<UserCardSetting>) => void;
  onToggleRegCheck: (periodKey: string) => void;
  onAddSpendEntry: (entry: Omit<SpendLedgerEntry, 'id'>) => void;
}

interface QuickChip {
  label: string;
  merchantId: string;
}

const HOT_MERCHANT_CHIPS: QuickChip[] = [
  { label: '麥當勞', merchantId: 'mcdonalds' },
  { label: '7-ELEVEN', merchantId: '7_eleven' },
  { label: '全聯', merchantId: 'pxmart' },
  { label: 'momo購物網', merchantId: 'momo' },
  { label: '蝦皮購物', merchantId: 'shopee' },
  { label: 'Uber Eats', merchantId: 'uber_eats' },
  { label: '星巴克', merchantId: 'starbucks' },
  { label: '日本實體消費', merchantId: 'japan_in_store' },
  { label: '歐美 / 全球海外消費', merchantId: 'global_overseas' },
  { label: '中油直營', merchantId: 'cpc' },
];

const CONTEXT_OPTIONS: Array<{
  id: SpendContextMode;
  label: string;
  hint: string;
}> = [
  { id: 'auto', label: '全部 / 自動判斷', hint: '依店家預設屬性' },
  { id: 'domestic_physical', label: '國內實體', hint: '現場刷卡 / 感應 / 掃碼' },
  { id: 'online', label: '網購 / 線上刷卡', hint: '自動納入網購與線上支付' },
  { id: 'overseas', label: '國外消費', hint: '自動納入海外一般與外幣保底' },
];

const QUICK_AMOUNTS = [150, 500, 1500, 3000, 10000];
const BILLING_DAY_OPTIONS = Array.from({ length: 28 }, (_, idx) => idx + 1);

export function FinderTab({
  merchants,
  customMerchants,
  cards,
  myCardIds,
  expiredCount,
  cardSettings,
  regChecks,
  spendLedger,
  onToggleOwned,
  onSelectCardDetail,
  onGoToWallet,
  onApplyStarterPack,
  onAddCustomMerchant,
  onDeleteCustomMerchant,
  onOpenDataSync,
  onSetBillingDay,
  onUpdateCardSetting,
  onToggleRegCheck,
  onAddSpendEntry,
}: FinderTabProps) {
  const defaultMerchant = useMemo(
    () => merchants.find((m) => m.id === 'mcdonalds') ?? merchants[0],
    [merchants],
  );

  const [query, setQuery] = useState<string>(defaultMerchant?.name || '');
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(
    defaultMerchant || null,
  );
  const [isVirtual, setIsVirtual] = useState<boolean>(false);
  const [spendContext, setSpendContext] = useState<SpendContextMode>('auto');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [showAllOtherCards, setShowAllOtherCards] = useState<boolean>(false);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [merchantNotesOpen, setMerchantNotesOpen] = useState<boolean>(false);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [plannedAmountText, setPlannedAmountText] = useState<string>('');
  const [useNextCycleMap, setUseNextCycleMap] = useState<Record<string, boolean>>({});
  const [loggedToastMap, setLoggedToastMap] = useState<Record<string, string>>({});

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const toastTimersRef = useRef<Record<string, number>>({});

  const plannedAmount = useMemo(() => {
    const num = Number(plannedAmountText);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
  }, [plannedAmountText]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const activeMerchant = useMemo(() => {
    if (!selectedMerchant) return defaultMerchant;
    if (
      selectedMerchant.isCustom &&
      !customMerchants.some((m) => m.id === selectedMerchant.id)
    ) {
      return defaultMerchant;
    }
    return selectedMerchant;
  }, [selectedMerchant, customMerchants, defaultMerchant]);

  const handleDeleteCustom = (merchantId: string) => {
    onDeleteCustomMerchant(merchantId);
    if (selectedMerchant?.id === merchantId && defaultMerchant) {
      setSelectedMerchant(defaultMerchant);
      setQuery(defaultMerchant.name);
      setIsVirtual(false);
      setSpendContext('auto');
    }
  };

  const searchHits = useMemo(() => {
    return searchMerchants(query, merchants).slice(0, 10);
  }, [query, merchants]);

  const handleInputChange = (value: string) => {
    setQuery(value);
    setDropdownOpen(true);

    const trimmed = value.trim();
    if (!trimmed) {
      return;
    }

    const resolved = resolveMerchantFromQuery(trimmed, merchants);
    setSelectedMerchant(resolved.merchant);
    setIsVirtual(resolved.isVirtual);
    setShowAllOtherCards(false);
  };

  const handlePickMerchant = (merchant: Merchant) => {
    setQuery(merchant.name);
    setSelectedMerchant(merchant);
    setIsVirtual(false);
    setSpendContext('auto');
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const handleUseVirtualSearch = () => {
    const resolved = resolveMerchantFromQuery(query, merchants);
    setSelectedMerchant(resolved.merchant);
    setIsVirtual(resolved.isVirtual);
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    handleUseVirtualSearch();
  };

  const handleChipClick = (chip: QuickChip) => {
    const target = merchants.find((m) => m.id === chip.merchantId);
    if (target) {
      handlePickMerchant(target);
    } else {
      setQuery(chip.label);
      setSpendContext('auto');
      handleInputChange(chip.label);
    }
  };

  const handleCreatedCustomMerchant = (newMerchant: Merchant) => {
    onAddCustomMerchant(newMerchant);
    setQuery(newMerchant.name);
    setSelectedMerchant(newMerchant);
    setIsVirtual(false);
    setSpendContext('auto');
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const recommendation = useMemo(() => {
    if (!activeMerchant) return null;
    return recommendForMerchant(activeMerchant, cards, myCardIds, {
      isVirtualMerchant: isVirtual,
      queryUsed: query || activeMerchant.name,
      spendContext,
      cardSettings,
    });
  }, [activeMerchant, cards, myCardIds, isVirtual, query, spendContext, cardSettings]);

  const toggleExpandRules = (cardId: string) => {
    setExpandedCardIds((prev) => ({
      ...prev,
      [cardId]: !prev[cardId],
    }));
  };

  const triggerLoggedToast = (cardId: string, label: string) => {
    if (toastTimersRef.current[cardId]) {
      window.clearTimeout(toastTimersRef.current[cardId]);
    }
    setLoggedToastMap((prev) => ({ ...prev, [cardId]: label }));
    toastTimersRef.current[cardId] = window.setTimeout(() => {
      setLoggedToastMap((prev) => {
        const next = { ...prev };
        delete next[cardId];
        return next;
      });
    }, 2600);
  };

  const visibleOtherCards = useMemo(() => {
    if (!recommendation) return [];
    const list = recommendation.otherCardsResults;
    return showAllOtherCards ? list : list.slice(0, 6);
  }, [recommendation, showAllOtherCards]);

  const renderOwnedTracker = (item: CardRecommendation) => {
    const { card, bestRule, effectiveRate, switchPlanSuggestion } = item;
    const userSetting = cardSettings[card.id];
    const networks = getCardNetworks(card);
    const transitOpts = getCardTransitOptions(card);
    const planOptions = getCardPlanOptions(card);
    const tierOptions = getCardTierOptions(card);
    const effectiveTier = getEffectiveTier(card, userSetting);
    const effectiveNet = getEffectiveNetwork(card, userSetting);
    const effectiveTransit = getEffectiveTransitCard(card, userSetting);
    const hasUnsetVariant =
      (networks.length > 1 && !effectiveNet) ||
      (transitOpts.length > 1 && !effectiveTransit);

    const renderTierSwitcher = () => {
      if (tierOptions.length === 0) return null;
      return (
        <div className="finder-tier-bar">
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
              aria-label={`設定 ${card.name} ${card.tierLabel || '回饋等級'}`}
            >
              {tierOptions.map((tier) => (
                <option key={tier.name} value={tier.name}>
                  {tier.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      );
    };

    const renderPlanSwitcher = () => {
      if (planOptions.length === 0) return null;
      return (
        <div className="finder-plan-bar">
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
              aria-label={`設定 ${card.name} 目前方案`}
            >
              <option value="">自動推薦最佳方案</option>
              {planOptions.map((pl) => (
                <option key={pl.name} value={pl.name}>
                  {pl.label || pl.name}
                </option>
              ))}
            </select>
          </label>

          {switchPlanSuggestion && (
            <div className="plan-switch-banner">
              <span>
                ⚠️ 目前「{userSetting?.selectedPlan}」無高回饋；改切「
                <strong>{switchPlanSuggestion.targetPlan}</strong>」可享{' '}
                <strong>{switchPlanSuggestion.rate}%</strong>
              </span>
              <button
                type="button"
                className="plan-switch-btn"
                onClick={() =>
                  onUpdateCardSetting(card.id, {
                    selectedPlan: switchPlanSuggestion.targetPlan,
                  })
                }
              >
                改切為 {switchPlanSuggestion.targetPlan}
              </button>
            </div>
          )}
        </div>
      );
    };

    if (!bestRule) {
      if (!hasUnsetVariant && planOptions.length === 0 && tierOptions.length === 0) {
        return null;
      }
      return (
        <div className="tracker-box">
          {renderTierSwitcher()}
          {renderPlanSwitcher()}
          {hasUnsetVariant && (
            <div className="variant-selectors-row">
              {networks.length > 1 && !effectiveNet && (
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
              {transitOpts.length > 1 && !effectiveTransit && (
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
        </div>
      );
    }

    const userBillingDay = userSetting?.billingDay;
    const effectiveCycleType = bestRule.cycleType ?? card.cycleType;
    const cycleDesc = getCycleDescriptor(effectiveCycleType, userBillingDay);

    const canSwitchNextCycle = Boolean(
      cycleDesc.billingWindow?.isInPostingBufferZone && cycleDesc.nextCycleKey,
    );
    const usingNextCycle = Boolean(canSwitchNextCycle && useNextCycleMap[card.id]);
    const activeCycleKey =
      usingNextCycle && cycleDesc.nextCycleKey
        ? cycleDesc.nextCycleKey
        : cycleDesc.cycleKey;
    const activePeriodLabel =
      usingNextCycle && cycleDesc.billingWindow
        ? `下期 ${cycleDesc.billingWindow.nextPeriodLabel}`
        : cycleDesc.billingWindow
          ? `本期 ${cycleDesc.billingWindow.periodLabel}`
          : cycleDesc.periodText;

    const capGroupKey = bestRule.sharedCapGroup || bestRule.ruleTitle;
    const spentSoFar = sumCycleSpend(spendLedger, card.id, capGroupKey, activeCycleKey);
    const maxEligible = bestRule.maxEligibleSpend ?? null;
    const minSpend = bestRule.minSpendAmount ?? null;

    const hasCap = typeof maxEligible === 'number' && maxEligible > 0;
    const remainingCap = hasCap ? Math.max(0, maxEligible - spentSoFar) : 0;
    const usedPct = hasCap ? Math.min(100, Math.round((spentSoFar / maxEligible) * 100)) : 0;
    const totalAfterSpend = spentSoFar + plannedAmount;
    const isOverCap = hasCap && plannedAmount > 0 && totalAfterSpend > maxEligible;
    const previewPct =
      hasCap && plannedAmount > 0
        ? Math.min(100 - usedPct, Math.max(0, Math.round((plannedAmount / maxEligible) * 100)))
        : 0;
    const overAmount = isOverCap && hasCap ? totalAfterSpend - maxEligible : 0;
    const eligiblePart = hasCap ? Math.max(0, maxEligible - spentSoFar) : 0;
    const estimatedReward =
      plannedAmount > 0
        ? Math.round(
            (hasCap ? Math.min(plannedAmount, eligiblePart) : plannedAmount) *
              (bestRule.rate / 100) *
              10,
          ) / 10
        : 0;

    const minCombined = spentSoFar + plannedAmount;
    const minRemaining =
      typeof minSpend === 'number' && minSpend > 0
        ? Math.max(0, minSpend - minCombined)
        : 0;

    const regItems = getEligibleRegistrations(card, userSetting);
    const regEntries = regItems.map((reg) => {
      const periodKey = getRegistrationPeriodKey(card.id, reg);
      return {
        reg,
        periodKey,
        checked: Boolean(regChecks[periodKey]),
      };
    });
    const uncheckedRegs = regEntries.filter((entry) => !entry.checked);
    const toastMsg = loggedToastMap[card.id];

    return (
      <div className="tracker-box">
        {renderTierSwitcher()}
        {renderPlanSwitcher()}
        {(networks.length > 1 || transitOpts.length > 1 || effectiveNet || effectiveTransit) && (
          <div className="finder-variant-bar">
            <div className="variant-fixed-pills">
              <span className="variant-fixed-pill">
                {effectiveNet || `卡別未指定 (${networks.join('/')})`}
              </span>
              <span className="variant-fixed-pill">
                {effectiveTransit || `交通卡未指定`}
              </span>
            </div>

            {hasUnsetVariant && (
              <div className="variant-selectors-row">
                {networks.length > 1 && !effectiveNet && (
                  <select
                    className="variant-select"
                    value=""
                    onChange={(e) =>
                      onUpdateCardSetting(card.id, {
                        selectedNetwork: e.target.value || undefined,
                      })
                    }
                    aria-label={`設定 ${card.name} 發卡組織`}
                  >
                    <option value="">選擇卡別 (Visa/JCB…)</option>
                    {networks.map((net) => (
                      <option key={net} value={net}>
                        {net}
                      </option>
                    ))}
                  </select>
                )}
                {transitOpts.length > 1 && !effectiveTransit && (
                  <select
                    className="variant-select"
                    value=""
                    onChange={(e) =>
                      onUpdateCardSetting(card.id, {
                        selectedTransitCard:
                          (e.target.value as TransitCardType) || undefined,
                      })
                    }
                    aria-label={`設定 ${card.name} 交通卡`}
                  >
                    <option value="">選擇交通卡功能</option>
                    {transitOpts.map((tr) => (
                      <option key={tr} value={tr}>
                        {tr}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
        )}

        <div className="tracker-header-row">
          <div className="tracker-period-badge">
            <CalendarClock size={13} />
            <span>{cycleDesc.cycleLabel}</span>
            <span className="tracker-period-sep">•</span>
            <strong>{activePeriodLabel}</strong>
          </div>

          {regEntries.length > 0 && uncheckedRegs.length === 0 && (
            <span className="tracker-reg-ok-pill">
              <CheckCircle2 size={12} />
              登錄／切換已確認
            </span>
          )}
        </div>

        {effectiveCycleType === 'billing_cycle' && cycleDesc.needsBillingDay && (
          <div className="tracker-inline-billing">
            <span>⚠️ 尚未設定結帳日，目前暫以當月累計：</span>
            <select
              className="billing-day-select"
              value=""
              onChange={(e) => {
                const val = e.target.value;
                onSetBillingDay(card.id, val ? Number(val) : undefined);
              }}
              aria-label={`設定 ${card.name} 每月結帳日`}
            >
              <option value="">選擇每月結帳日（1～28 日）</option>
              {BILLING_DAY_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  每月 {d} 日結帳
                </option>
              ))}
            </select>
          </div>
        )}

        {canSwitchNextCycle && cycleDesc.billingWindow && (
          <div className="tracker-buffer-warn">
            <div className="tracker-buffer-msg">
              <AlertTriangle size={14} />
              <span>
                接近結帳日／假日提前（安全刷卡日{' '}
                {formatMonthDay(cycleDesc.billingWindow.safeLastSpendDate)} 前），今日刷卡入帳恐延至下期！
              </span>
            </div>
            <label className="tracker-next-cycle-toggle">
              <input
                type="checkbox"
                checked={usingNextCycle}
                onChange={() =>
                  setUseNextCycleMap((prev) => ({
                    ...prev,
                    [card.id]: !prev[card.id],
                  }))
                }
              />
              <span>
                改記在下一期帳單（{cycleDesc.billingWindow.nextPeriodLabel}）
              </span>
            </label>
          </div>
        )}

        {hasCap && (
          <div className="cap-progress-block">
            <div className="cap-progress-meta">
              <span>
                本週期已花 <strong>NT$ {spentSoFar.toLocaleString()}</strong> / 上限{' '}
                <strong>NT$ {maxEligible.toLocaleString()}</strong>（剩餘{' '}
                <strong>NT$ {remainingCap.toLocaleString()}</strong>）
              </span>
              {bestRule.sharedCapGroup && (
                <span className="shared-cap-tag">
                  共用群組：{bestRule.sharedCapGroup}
                </span>
              )}
            </div>

            <div className="cap-progress-track" aria-hidden="true">
              <div
                className={`cap-progress-fill ${spentSoFar >= maxEligible ? 'is-over' : ''}`}
                style={{ width: `${usedPct}%` }}
              />
              {previewPct > 0 && (
                <div
                  className={`cap-progress-preview ${isOverCap ? 'is-over' : ''}`}
                  style={{ width: `${previewPct}%` }}
                />
              )}
            </div>

            {plannedAmount > 0 &&
              (isOverCap ? (
                <div className="sim-feedback-warn">
                  ⚠️ 會超出本期上限 NT$ {overAmount.toLocaleString()}！本次僅 NT${' '}
                  {eligiblePart.toLocaleString()} 享加碼高回饋（超出部分退回基本回饋）
                </div>
              ) : (
                <div className="sim-feedback-ok">
                  ✅ 在上限內（預估回饋約 NT$ {estimatedReward.toLocaleString()}）
                </div>
              ))}
          </div>
        )}

        {!hasCap && plannedAmount > 0 && effectiveRate > 0 && (
          <div className="sim-feedback-ok">
            ✅ 在上限內／無可刷金額上限（預估回饋約 NT${' '}
            {estimatedReward.toLocaleString()}
            {spentSoFar > 0
              ? `；本週期已速記 NT$ ${spentSoFar.toLocaleString()}`
              : ''}
            ）
          </div>
        )}

        {!hasCap && plannedAmount === 0 && spentSoFar > 0 && (
          <div className="tracker-spent-note">
            本週期已速記「{capGroupKey}」累計 NT$ {spentSoFar.toLocaleString()}
          </div>
        )}

        {typeof minSpend === 'number' && minSpend > 0 && (
          <div className="min-spend-line">
            <span>
              低消進度：累計 NT$ {spentSoFar.toLocaleString()}
              {plannedAmount > 0
                ? ` + 本次 NT$ ${plannedAmount.toLocaleString()} = NT$ ${minCombined.toLocaleString()}`
                : ''}{' '}
              / NT$ {minSpend.toLocaleString()}
            </span>
            <strong className={minRemaining === 0 ? 'text-emerald' : 'text-amber'}>
              {minRemaining === 0
                ? '已達標 ✅'
                : `尚差 NT$ ${minRemaining.toLocaleString()}`}
            </strong>
          </div>
        )}

        {uncheckedRegs.length > 0 && (
          <div className="finder-reg-alert">
            <div className="finder-reg-alert-title">
              <BellRing size={14} />
              <span>
                尚有 {uncheckedRegs.length} 項登錄／切換尚未確認（點擊可直接勾選）：
              </span>
            </div>
            <div className="finder-reg-list">
              {regEntries.map(({ reg, periodKey, checked }) => (
                <label
                  key={periodKey}
                  className={`finder-reg-item ${checked ? 'checked' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleRegCheck(periodKey)}
                  />
                  <div>
                    <span className="finder-reg-name">
                      [{formatFrequencyLabel(reg.frequency)}] {reg.title}
                    </span>
                    <span className="finder-reg-timing"> — {reg.timingNote}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="quick-log-row">
          <button
            type="button"
            className="quick-log-btn"
            disabled={plannedAmount <= 0}
            onClick={() => {
              onAddSpendEntry({
                cardId: card.id,
                capGroupKey,
                cycleKey: activeCycleKey,
                amount: plannedAmount,
                merchantName:
                  recommendation?.merchant.name ?? activeMerchant?.name ?? '一般消費',
                dateISO: formatDateISO(new Date()),
              });
              triggerLoggedToast(
                card.id,
                `已速記 NT$ ${plannedAmount.toLocaleString()} 至${usingNextCycle ? '下期' : '本期'}！`,
              );
            }}
          >
            <ReceiptText size={14} />
            {plannedAmount > 0
              ? `＋ 速記這筆消費（NT$ ${plannedAmount.toLocaleString()}）`
              : '輸入上方消費金額即可速記'}
          </button>

          {toastMsg && <span className="quick-log-toast">✅ {toastMsg}</span>}
        </div>
      </div>
    );
  };

  const renderCardResult = (
    item: CardRecommendation,
    options: { isTopPick?: boolean; showAddButton?: boolean; isOwnedSection?: boolean },
  ) => {
    const { card, bestRule, alternativeRules, effectiveRate, effectiveMaxRate } = item;
    const isExpanded = Boolean(expandedCardIds[card.id]);
    const isConfirmed = card.status2027 === 'confirmed_2027';
    const hasReward = bestRule !== null && effectiveRate > 0;
    const expiry = getCardExpiryStatus(card.validPeriod);

    const hasRuleDetails = Boolean(
      bestRule &&
        (bestRule.cap ||
          bestRule.minSpend ||
          bestRule.condition ||
          bestRule.cautionNote ||
          alternativeRules.length > 0),
    );

    return (
      <article
        key={card.id}
        className={`rec-card ${options.isTopPick && hasReward ? 'rec-card-winner' : ''} ${
          !hasReward ? 'rec-card-muted' : ''
        }`}
      >
        {options.isTopPick && hasReward && (
          <div className="winner-ribbon">
            <Sparkles size={13} />
            你手上的第 1 名最佳刷法
          </div>
        )}

        <div className="rec-card-main">
          <div className="rec-card-left">
            <div className="rec-head-split">
              <div className="rec-head-info">
                <div className="rec-card-meta-row">
                  <span className="bank-tag">{card.bank}</span>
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
                        2026H2
                      </>
                    )}
                  </span>
                  {bestRule?.planName && (
                    <span className="plan-pill-mini">切「{bestRule.planName}」</span>
                  )}
                  {expiry.status === 'expired' && (
                    <span className="expiry-badge-expired">已過期</span>
                  )}
                  {expiry.status === 'expiring_soon' && (
                    <span className="expiry-badge-soon">{expiry.badgeText}</span>
                  )}
                </div>

                <button
                  type="button"
                  className="rec-card-title-btn"
                  onClick={() => onSelectCardDetail(card)}
                >
                  {card.name}
                  <ArrowRight size={14} className="title-arrow" />
                </button>
              </div>

              <div className="rec-mobile-rate">
                <div className="rate-number">
                  {hasReward ? `${effectiveRate}%` : '0%'}
                </div>
                {effectiveMaxRate > effectiveRate && (
                  <div className="rate-max-note">最高 {effectiveMaxRate}%</div>
                )}
              </div>
            </div>

            {bestRule ? (
              <div className="rec-rule-summary">
                <div className="rec-rule-name">{bestRule.ruleTitle}</div>
                <div className="rec-payment-row">
                  <span className="rec-payment-label">用：</span>
                  {bestRule.recommendedPayments.map((pm) => (
                    <span
                      key={pm}
                      className={`payment-recommend-badge ${
                        pm === '悠遊卡' ? 'payment-easycard' : ''
                      }`}
                    >
                      {pm}
                    </span>
                  ))}
                </div>

                {bestRule.exclusions && bestRule.exclusions.length > 0 && (
                  <div className="rec-exclusions-inline">
                    <AlertTriangle size={13} />
                    <span>不適用：{bestRule.exclusions.join('、')}</span>
                  </div>
                )}

                {hasRuleDetails && (
                  <div className="alt-rules-block">
                    <button
                      type="button"
                      className="alt-rules-toggle"
                      onClick={() => toggleExpandRules(card.id)}
                    >
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {isExpanded
                        ? '收合條件與備選'
                        : alternativeRules.length > 0
                          ? `條件說明・另 ${alternativeRules.length} 個備選`
                          : '查看條件與上限說明'}
                    </button>

                    {isExpanded && (
                      <div className="rec-expanded-details">
                        {bestRule.cap && (
                          <div className="rec-detail-row">
                            <strong>上限：</strong>
                            {bestRule.cap}
                          </div>
                        )}
                        {bestRule.minSpend && (
                          <div className="rec-detail-row">
                            <strong>低消：</strong>
                            {bestRule.minSpend}
                          </div>
                        )}
                        {bestRule.condition && (
                          <div className="rec-detail-row">
                            <strong>條件：</strong>
                            {bestRule.condition}
                          </div>
                        )}
                        {bestRule.cautionNote && (
                          <div className="rec-caution-inline">
                            <AlertTriangle size={13} />
                            <span>{bestRule.cautionNote}</span>
                          </div>
                        )}
                        {alternativeRules.length > 0 && (
                          <ul className="alt-rules-list">
                            {alternativeRules.map((alt, i) => (
                              <li key={i} className="alt-rule-item">
                                <span className="alt-rate">{alt.rate}%</span>
                                <span className="alt-title">{alt.ruleTitle}</span>
                                <span className="alt-pay">
                                  （{alt.recommendedPayments.join(' / ')}）
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rec-no-reward-text">
                無專屬加碼且此通路不計一般消費回饋（預期 0%）。
              </div>
            )}

            {options.isOwnedSection && renderOwnedTracker(item)}

            <div className="rec-mobile-actions">
              <button
                type="button"
                className="btn-link-detail"
                onClick={() => onSelectCardDetail(card)}
              >
                看完整規則
              </button>
              {options.showAddButton && (
                <button
                  type="button"
                  className={`btn-mini-owned ${item.isOwned ? 'owned' : ''}`}
                  onClick={() => onToggleOwned(card.id)}
                >
                  {item.isOwned ? (
                    <>
                      <Check size={13} />
                      已持有
                    </>
                  ) : (
                    <>
                      <Plus size={13} />
                      加入卡包
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="rec-card-right">
            <div className="rate-box">
              <div className="rate-number">
                {hasReward ? `${effectiveRate}%` : '0%'}
              </div>
              {effectiveMaxRate > effectiveRate && (
                <div className="rate-max-note">最高 {effectiveMaxRate}%</div>
              )}
              <div className="reward-type-mini">{card.rewardType}</div>
            </div>

            <div className="rec-card-btn-group">
              <button
                type="button"
                className="btn-link-detail"
                onClick={() => onSelectCardDetail(card)}
              >
                看完整規則
              </button>
              {options.showAddButton && (
                <button
                  type="button"
                  className={`btn-mini-owned ${item.isOwned ? 'owned' : ''}`}
                  onClick={() => onToggleOwned(card.id)}
                >
                  {item.isOwned ? (
                    <>
                      <Check size={13} />
                      已持有
                    </>
                  ) : (
                    <>
                      <Plus size={13} />
                      加入卡包
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="finder-tab">
      {expiredCount > 0 && (
        <div className="expired-global-banner" role="alert">
          <div className="expired-global-text">
            <AlertTriangle size={17} />
            <span>目前有 {expiredCount} 張卡片優惠已超過期限，建議檢查更新。</span>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onOpenDataSync}
          >
            檢查更新
          </button>
        </div>
      )}

      <section className="hero-search-section">
        <div className="hero-top-row">
          <div className="hero-copy">
            <h1>今天在哪裡刷卡？</h1>
            <p className="hide-on-mobile">
              輸入商家名稱、別名（例如「麥當當」「小七」「全聯」）或自訂消費地點，並可切換實體、網購或國外刷卡情境即時試算。
            </p>
          </div>
          <button
            type="button"
            className="add-merchant-hero-btn"
            onClick={() => setAddModalOpen(true)}
          >
            <Plus size={16} />
            <span className="hero-add-label-full">新增消費地點</span>
            <span className="hero-add-label-short">自訂地點</span>
          </button>
        </div>

        <div className="search-box-wrap" ref={searchContainerRef}>
          <form className="search-form" onSubmit={handleSubmitForm}>
            <Search size={20} className="search-icon" />
            <input
              type="text"
              className="hero-search-input"
              value={query}
              onChange={(e) => handleInputChange(e.target.value)}
              onFocus={() => setDropdownOpen(true)}
              placeholder="輸入消費地點，例如：麥當勞、麥當當、蝦皮、日本網站..."
              aria-label="搜尋消費地點或通路"
            />
            {query && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => {
                  setQuery('');
                  setDropdownOpen(true);
                }}
                aria-label="清除搜尋"
              >
                <X size={18} />
              </button>
            )}
            <button type="submit" className="search-submit-btn">
              查詢神卡
            </button>
          </form>

          {dropdownOpen && (
            <div className="search-dropdown" role="listbox">
              {searchHits.length > 0 ? (
                <>
                  <div className="dropdown-section-label">
                    {query.trim() ? '符合的消費地點' : '精選常見消費地點'}
                  </div>
                  {searchHits.map(({ merchant, matchedBy }) => (
                    <button
                      key={merchant.id}
                      type="button"
                      className={`dropdown-item ${
                        activeMerchant?.id === merchant.id && !isVirtual ? 'active' : ''
                      }`}
                      onClick={() => handlePickMerchant(merchant)}
                    >
                      <div className="dropdown-item-main">
                        <MapPin size={15} className="dropdown-pin" />
                        <span className="dropdown-name">{merchant.name}</span>
                        {merchant.isCustom && (
                          <span className="custom-badge-mini">自訂</span>
                        )}
                        {matchedBy === 'alias' && (
                          <span className="dropdown-alias-hint">
                            包含：{merchant.aliases.slice(0, 3).join('、')}
                          </span>
                        )}
                      </div>
                      <div className="dropdown-cats">
                        {merchant.categories.map((c) => (
                          <span key={c} className="dropdown-cat-chip">
                            {c}
                          </span>
                        ))}
                      </div>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="dropdown-item virtual-option"
                    onClick={handleUseVirtualSearch}
                  >
                    <div className="dropdown-item-main">
                      <Sparkles size={15} className="dropdown-pin" />
                      <span>
                        直接以目前情境推估「<strong>{query}</strong>」
                      </span>
                    </div>
                    <span className="dropdown-cat-chip">即時推估</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item virtual-option"
                    onClick={() => {
                      setDropdownOpen(false);
                      setAddModalOpen(true);
                    }}
                  >
                    <div className="dropdown-item-main">
                      <Plus size={15} className="dropdown-pin" />
                      <span>
                        將「<strong>{query}</strong>」加入我的自訂消費地點
                      </span>
                    </div>
                    <span className="custom-badge-mini">新增地點</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="context-switcher-bar" role="group" aria-label="消費情境切換">
          <span className="context-switcher-label">消費情境：</span>
          <div className="context-pills">
            {CONTEXT_OPTIONS.map((opt) => {
              const active = spendContext === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`context-pill ${active ? 'active' : ''}`}
                  onClick={() => setSpendContext(opt.id)}
                  title={opt.hint}
                >
                  {opt.id === 'domestic_physical' && <Store size={14} />}
                  {opt.id === 'online' && <ShoppingBag size={14} />}
                  {opt.id === 'overseas' && <Globe size={14} />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="hot-chips-row">
          <span className="hot-chips-label">熱門地點：</span>
          {HOT_MERCHANT_CHIPS.map((chip) => {
            const isActive = !isVirtual && activeMerchant?.id === chip.merchantId;
            return (
              <button
                key={chip.merchantId}
                type="button"
                className={`hot-chip ${isActive ? 'active' : ''}`}
                onClick={() => handleChipClick(chip)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </section>

      {customMerchants.length > 0 && (
        <section className="custom-merchants-bar">
          <div className="custom-merchants-header">
            <div className="custom-merchants-title">
              <MapPin size={15} />
              <span>我新增的地點</span>
              <span className="custom-count-pill">{customMerchants.length}</span>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setAddModalOpen(true)}
            >
              <Plus size={14} />
              新增
            </button>
          </div>

          <div className="custom-merchants-list">
            {customMerchants.map((cm) => {
              const isSelected = !isVirtual && activeMerchant?.id === cm.id;
              return (
                <div
                  key={cm.id}
                  className={`custom-merchant-chip-wrap ${isSelected ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    className="custom-merchant-select-btn"
                    onClick={() => handlePickMerchant(cm)}
                  >
                    <span className="custom-badge-mini">自訂</span>
                    <span>{cm.name}</span>
                  </button>
                  <button
                    type="button"
                    className="custom-merchant-delete-btn"
                    onClick={() => handleDeleteCustom(cm.id)}
                    aria-label={`刪除自訂地點 ${cm.name}`}
                    title="刪除此自訂地點"
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {recommendation && (
        <>
          <section className="merchant-context-card">
            <div className="merchant-header-row">
              <div className="merchant-title-line">
                <h2>{recommendation.merchant.name}</h2>
                {recommendation.merchant.isCustom && (
                  <span className="custom-badge">自訂</span>
                )}
                {recommendation.isVirtualMerchant ? (
                  <span className="virtual-badge">即時推估</span>
                ) : (
                  recommendation.merchant.categories.slice(0, 2).map((cat) => (
                    <span key={cat} className="merchant-cat-badge">
                      {cat}
                    </span>
                  ))
                )}
                {recommendation.spendContext !== 'auto' && (
                  <span className="context-active-badge">
                    {
                      CONTEXT_OPTIONS.find((o) => o.id === recommendation.spendContext)
                        ?.label
                    }
                  </span>
                )}
              </div>

              <div className="merchant-header-actions">
                <button
                  type="button"
                  className="merchant-details-toggle"
                  onClick={() => setMerchantNotesOpen((prev) => !prev)}
                >
                  {merchantNotesOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>
                    {merchantNotesOpen ? '收合提醒與支付' : '提醒・支援支付'}
                  </span>
                </button>
                {recommendation.merchant.isCustom && (
                  <button
                    type="button"
                    className="btn btn-outline-danger btn-sm"
                    onClick={() => handleDeleteCustom(recommendation.merchant.id)}
                    aria-label="刪除此自訂地點"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {(recommendation.isOverseasContext ||
              recommendation.merchant.excludedFromGeneralSpend ||
              recommendation.merchant.locationRestrictionNote) && (
              <div className="merchant-compact-alerts">
                {recommendation.merchant.excludedFromGeneralSpend && (
                  <span className="compact-alert-pill warn">
                    <AlertTriangle size={12} />
                    多數卡排除一般消費
                  </span>
                )}
                {recommendation.merchant.locationRestrictionNote && (
                  <span className="compact-alert-pill loc">
                    <Store size={12} />
                    限街邊店／留意商場櫃位
                  </span>
                )}
                {recommendation.isOverseasContext && (
                  <span className="compact-alert-pill overseas">
                    <Globe size={12} />
                    海外 1.5% 手續費
                  </span>
                )}
              </div>
            )}

            {merchantNotesOpen && (
              <div className="merchant-expanded-notes">
                <div className="supported-payments-line">
                  <span className="payments-caption">納入比對結帳方式：</span>
                  {recommendation.merchant.supportedPayments.map((pm) => (
                    <span key={pm} className="supported-pm-chip">
                      {pm}
                    </span>
                  ))}
                </div>

                {recommendation.isOverseasContext && (
                  <div className="alert-banner alert-overseas">
                    <Globe size={18} />
                    <div>
                      💡 國外消費通常有 1.5% 海外交易手續費，建議優先挑選回饋率 &gt; 1.5% 的卡片。
                    </div>
                  </div>
                )}

                {recommendation.isVirtualMerchant && (
                  <div className="alert-banner alert-info">
                    <Info size={18} />
                    <div>
                      <strong>未收錄商家推估中：</strong>
                      {recommendation.merchant.generalSpendNote}
                    </div>
                  </div>
                )}

                {recommendation.merchant.excludedFromGeneralSpend && (
                  <div className="alert-banner alert-warning">
                    <AlertTriangle size={20} />
                    <div>
                      <strong>重要提醒（多數銀行排除一般消費回饋）：</strong>
                      {recommendation.merchant.generalSpendNote}
                    </div>
                  </div>
                )}

                {recommendation.merchant.locationRestrictionNote && (
                  <div className="alert-banner alert-location">
                    <Store size={19} />
                    <div>
                      <strong>門市限制提醒（限定街邊店／不含賣場百貨門市）：</strong>
                      {recommendation.merchant.locationRestrictionNote}
                    </div>
                  </div>
                )}

                {!recommendation.isVirtualMerchant &&
                  !recommendation.merchant.excludedFromGeneralSpend &&
                  recommendation.merchant.generalSpendNote && (
                    <div className="alert-banner alert-subtle">
                      <Info size={17} />
                      <div>{recommendation.merchant.generalSpendNote}</div>
                    </div>
                  )}
              </div>
            )}
          </section>

          <section className="recommendations-section">
            <div className="section-header-bar">
              <div>
                <h3 className="section-heading">
                  <Wallet size={20} />
                  你持有的卡片怎麼刷最划算
                </h3>
                <p className="section-subtitle">
                  {myCardIds.length > 0
                    ? `已依你卡包中的 ${myCardIds.length} 張卡片進行回饋率排序`
                    : '勾選你擁有的信用卡，每次消費直接告訴你拿哪張刷最賺'}
                </p>
              </div>
            </div>

            {myCardIds.length > 0 && (
              <div className="amount-calc-bar">
                <div className="amount-calc-header">
                  <Calculator size={16} />
                  <span>此次消費金額（NT$）試算與速記</span>
                </div>
                <div className="amount-calc-controls">
                  <div className="amount-calc-input-group">
                    <span className="amount-currency-prefix">NT$</span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className="amount-calc-input"
                      value={plannedAmountText}
                      onChange={(e) => setPlannedAmountText(e.target.value)}
                      placeholder="輸入金額，例如 850"
                      aria-label="此次消費金額（新台幣）"
                    />
                  </div>
                  <div className="amount-quick-pills">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        className={`amount-quick-pill ${
                          plannedAmount === amt ? 'active' : ''
                        }`}
                        onClick={() => setPlannedAmountText(String(amt))}
                      >
                        {amt.toLocaleString()}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="amount-quick-pill clear"
                      onClick={() => setPlannedAmountText('')}
                      disabled={!plannedAmountText}
                    >
                      清除
                    </button>
                  </div>
                </div>
              </div>
            )}

            {myCardIds.length === 0 ? (
              <div className="empty-wallet-cta">
                <div className="empty-wallet-text">
                  <strong>你尚未設定「我的卡包」</strong>
                  <p>
                    先挑選你手上的信用卡，或直接帶入常見新手組，系統就能自動告訴你今天該刷哪一張！
                  </p>
                </div>
                <div className="empty-wallet-actions">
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
                    className="btn btn-outline"
                    onClick={onGoToWallet}
                  >
                    前往「推薦熱門卡片」挑選
                  </button>
                </div>
              </div>
            ) : (
              <div className="rec-list">
                {recommendation.myCardsResults.map((item, idx) =>
                  renderCardResult(item, {
                    isTopPick: idx === 0,
                    showAddButton: false,
                    isOwnedSection: true,
                  }),
                )}
              </div>
            )}
          </section>

          <section className="recommendations-section">
            <div className="section-header-bar">
              <div>
                <h3 className="section-heading">
                  <Sparkles size={20} />
                  {myCardIds.length > 0
                    ? '全站最高回饋參考（尚未持有）'
                    : '全站推薦高回饋神卡排行'}
                </h3>
                <p className="section-subtitle">
                  比較目前資料庫中最適合「{recommendation.merchant.name}」的高回饋信用卡
                </p>
              </div>
            </div>

            <div className="rec-list">
              {visibleOtherCards.map((item) =>
                renderCardResult(item, {
                  isTopPick: false,
                  showAddButton: true,
                  isOwnedSection: false,
                }),
              )}
            </div>

            {recommendation.otherCardsResults.length > 6 && (
              <div className="show-more-row">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowAllOtherCards((prev) => !prev)}
                >
                  {showAllOtherCards
                    ? '收合部分卡片'
                    : `展開其餘 ${recommendation.otherCardsResults.length - 6} 張卡片`}
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {addModalOpen && (
        <AddMerchantModal
          initialName={isVirtual ? query.trim() : ''}
          onClose={() => setAddModalOpen(false)}
          onAddMerchant={handleCreatedCustomMerchant}
        />
      )}
    </div>
  );
}
