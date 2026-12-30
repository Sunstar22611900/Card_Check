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
  Settings2,
  ShoppingBag,
  Sparkles,
  Store,
  Ticket,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  STANDARD_PAYMENTS,
  type BankBillingDays,
  type CardDetail,
  type CardRecommendation,
  type CategoryName,
  type Merchant,
  type PaymentMethod,
  type RegistrationCheckMap,
  type SpendContextMode,
  type SpendLedgerEntry,
  type TransitCardType,
  type UserCardSetting,
  type UserCardSettings,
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
  buildAntiPitfallOneLiner,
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
  bankBillingDays: BankBillingDays;
  regChecks: RegistrationCheckMap;
  spendLedger: SpendLedgerEntry[];
  preferredPayments: PaymentMethod[];
  onToggleOwned: (cardId: string) => void;
  onSelectCardDetail: (card: CardDetail) => void;
  onGoToDirectory: () => void;
  onGoToWallet: () => void;
  onApplyStarterPack: () => void;
  onAddCustomMerchant: (merchant: Merchant) => void;
  onDeleteCustomMerchant: (merchantId: string) => void;
  onOpenDataSync: () => void;
  onSetBankBillingDay: (bank: string, billingDay: number | undefined) => void;
  onUpdateCardSetting: (cardId: string, patch: Partial<UserCardSetting>) => void;
  onToggleRegCheck: (periodKey: string) => void;
  onAddSpendEntry: (entry: Omit<SpendLedgerEntry, 'id'>) => void;
}

interface QuickChip {
  label: string;
  merchantId: string;
}

interface QuickPaymentScenario {
  id: string;
  label: string;
  merchant: Merchant;
  context: SpendContextMode;
}

const HOT_MERCHANT_CHIPS: QuickChip[] = [
  { label: '麥當勞', merchantId: 'mcdonalds' },
  { label: '7-ELEVEN', merchantId: '7_eleven' },
  { label: '全聯', merchantId: 'pxmart' },
  { label: 'momo購物網', merchantId: 'momo' },
  { label: '蝦皮購物', merchantId: 'shopee' },
  { label: 'Uber Eats', merchantId: 'uber_eats' },
  { label: '星巴克', merchantId: 'starbucks' },
  { label: '日本實體', merchantId: 'japan_in_store' },
  { label: '中油直營', merchantId: 'cpc' },
];

const QUICK_SCENARIOS: QuickPaymentScenario[] = [
  {
    id: 'sc-general-physical',
    label: '💳 一般實體店',
    context: 'domestic_physical',
    merchant: {
      id: 'virtual-general-physical',
      name: '一般實體店家（刷卡／感應）',
      aliases: [],
      categories: ['一般消費'] as CategoryName[],
      supportedPayments: ['實體刷卡', 'Apple Pay', 'Google Pay'] as PaymentMethod[],
      excludedFromGeneralSpend: false,
      generalSpendNote: '適合不知店名的一般餐廳、服飾店、小商家實體刷卡。',
    },
  },
  {
    id: 'sc-only-linepay',
    label: '💚 只收 LINE Pay',
    context: 'domestic_physical',
    merchant: {
      id: 'virtual-only-linepay',
      name: '支援 LINE Pay 的店家',
      aliases: [],
      categories: ['一般消費', '行動支付'] as CategoryName[],
      supportedPayments: ['LINE Pay'] as PaymentMethod[],
      excludedFromGeneralSpend: false,
      generalSpendNote: '以 LINE Pay 條碼掃碼結帳的商家推薦。',
    },
  },
  {
    id: 'sc-only-jkopay',
    label: '🟠 只收街口支付',
    context: 'domestic_physical',
    merchant: {
      id: 'virtual-only-jkopay',
      name: '支援街口支付的店家',
      aliases: [],
      categories: ['一般消費', '行動支付'] as CategoryName[],
      supportedPayments: ['街口支付'] as PaymentMethod[],
      excludedFromGeneralSpend: false,
      generalSpendNote: '以街口支付條碼掃碼結帳的商家推薦。',
    },
  },
  {
    id: 'sc-any-online',
    label: '🛒 隨便一個網購',
    context: 'online',
    merchant: {
      id: 'virtual-any-online',
      name: '一般線上網購平台',
      aliases: [],
      categories: ['網購', '一般消費'] as CategoryName[],
      supportedPayments: ['線上刷卡', 'LINE Pay', '街口支付', 'Apple Pay'] as PaymentMethod[],
      excludedFromGeneralSpend: false,
      generalSpendNote: '適用於各類國內外電商官網刷卡結帳。',
    },
  },
  {
    id: 'sc-overseas',
    label: '✈️ 出國實體刷',
    context: 'overseas',
    merchant: {
      id: 'virtual-overseas',
      name: '海外當地實體商店',
      aliases: [],
      categories: ['海外一般'] as CategoryName[],
      supportedPayments: ['實體刷卡', 'Apple Pay', 'Google Pay'] as PaymentMethod[],
      excludedFromGeneralSpend: false,
      generalSpendNote: '國外實體消費通常有 1.5% 海外手續費，建議優先挑選高於 1.5% 的卡片。',
    },
  },
];

const CONTEXT_OPTIONS: Array<{
  id: SpendContextMode;
  label: string;
  hint: string;
}> = [
  { id: 'auto', label: '自動', hint: '依店家預設屬性' },
  { id: 'domestic_physical', label: '實體店', hint: '現場刷卡 / 感應 / 掃碼' },
  { id: 'online', label: '網購', hint: '自動納入網購與線上支付' },
  { id: 'overseas', label: '國外', hint: '自動納入海外消費與外幣規則' },
];

const QUICK_AMOUNTS = [150, 500, 1500, 3000, 10000];
const BILLING_DAY_OPTIONS = Array.from({ length: 28 }, (_, idx) => idx + 1);
const FINDER_SEARCH_STORAGE_KEY = 'finder_last_search_2027';

interface PersistedFinderSearch {
  query: string;
  selectedMerchant: Merchant | null;
  isVirtual: boolean;
  spendContext: SpendContextMode;
  activeScenarioId: string | null;
  plannedAmountText: string;
}

let lastFinderSearchCache: PersistedFinderSearch | null = null;

function loadInitialFinderSearch(
  merchants: Merchant[],
  defaultMerchant: Merchant | undefined,
): PersistedFinderSearch {
  const fallback: PersistedFinderSearch = {
    query: defaultMerchant?.name || '',
    selectedMerchant: defaultMerchant || null,
    isVirtual: false,
    spendContext: 'auto',
    activeScenarioId: null,
    plannedAmountText: '',
  };

  let saved: PersistedFinderSearch | null = lastFinderSearchCache;
  if (!saved) {
    try {
      const raw = window.sessionStorage.getItem(FINDER_SEARCH_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          saved = parsed as PersistedFinderSearch;
        }
      }
    } catch {
      saved = null;
    }
  }

  if (!saved) return fallback;

  const safeContext: SpendContextMode =
    saved.spendContext === 'domestic_physical' ||
    saved.spendContext === 'online' ||
    saved.spendContext === 'overseas'
      ? saved.spendContext
      : 'auto';
  const safePlannedAmountText =
    typeof saved.plannedAmountText === 'string' ? saved.plannedAmountText : '';
  const savedQuery = typeof saved.query === 'string' ? saved.query : '';

  if (typeof saved.activeScenarioId === 'string' && saved.activeScenarioId) {
    const sc = QUICK_SCENARIOS.find((item) => item.id === saved.activeScenarioId);
    if (sc) {
      return {
        query: savedQuery.trim() ? savedQuery : sc.merchant.name,
        selectedMerchant: sc.merchant,
        isVirtual: false,
        spendContext: safeContext === 'auto' ? sc.context : safeContext,
        activeScenarioId: sc.id,
        plannedAmountText: safePlannedAmountText,
      };
    }
  }

  if (saved.isVirtual && savedQuery.trim()) {
    const resolved = resolveMerchantFromQuery(savedQuery.trim(), merchants);
    return {
      query: savedQuery,
      selectedMerchant: resolved.merchant,
      isVirtual: resolved.isVirtual,
      spendContext: safeContext,
      activeScenarioId: null,
      plannedAmountText: safePlannedAmountText,
    };
  }

  if (saved.selectedMerchant?.id) {
    const matched = merchants.find((m) => m.id === saved.selectedMerchant?.id);
    if (matched) {
      return {
        query: savedQuery.trim() ? savedQuery : matched.name,
        selectedMerchant: matched,
        isVirtual: false,
        spendContext: safeContext,
        activeScenarioId: null,
        plannedAmountText: safePlannedAmountText,
      };
    }
  }

  return fallback;
}

export function FinderTab({
  merchants,
  customMerchants,
  cards,
  myCardIds,
  expiredCount,
  cardSettings,
  bankBillingDays,
  regChecks,
  spendLedger,
  preferredPayments,
  onToggleOwned,
  onSelectCardDetail,
  onGoToDirectory,
  onGoToWallet,
  onApplyStarterPack,
  onAddCustomMerchant,
  onDeleteCustomMerchant,
  onOpenDataSync,
  onSetBankBillingDay,
  onUpdateCardSetting,
  onToggleRegCheck,
  onAddSpendEntry,
}: FinderTabProps) {
  const defaultMerchant = useMemo(
    () => merchants.find((m) => m.id === 'mcdonalds') ?? merchants[0],
    [merchants],
  );
  const [initialSearch] = useState<PersistedFinderSearch>(() =>
    loadInitialFinderSearch(merchants, defaultMerchant),
  );

  const [query, setQuery] = useState<string>(initialSearch.query);
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(
    initialSearch.selectedMerchant,
  );
  const [isVirtual, setIsVirtual] = useState<boolean>(initialSearch.isVirtual);
  const [spendContext, setSpendContext] = useState<SpendContextMode>(
    initialSearch.spendContext,
  );
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(
    initialSearch.activeScenarioId,
  );
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [showAllOtherCards, setShowAllOtherCards] = useState<boolean>(false);
  const [onlyCashOrFlex, setOnlyCashOrFlex] = useState<boolean>(false);
  const [amountBarOpen, setAmountBarOpen] = useState<boolean>(false);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [merchantNotesOpen, setMerchantNotesOpen] = useState<boolean>(false);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [plannedAmountText, setPlannedAmountText] = useState<string>(
    initialSearch.plannedAmountText,
  );
  const [useNextCycleMap, setUseNextCycleMap] = useState<Record<string, boolean>>({});
  const [loggedToastMap, setLoggedToastMap] = useState<Record<string, string>>({});

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const toastTimersRef = useRef<Record<string, number>>({});

  const plannedAmount = useMemo(() => {
    const num = Number(plannedAmountText);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
  }, [plannedAmountText]);

  useEffect(() => {
    const snapshot: PersistedFinderSearch = {
      query,
      selectedMerchant,
      isVirtual,
      spendContext,
      activeScenarioId,
      plannedAmountText,
    };
    lastFinderSearchCache = snapshot;
    try {
      window.sessionStorage.setItem(
        FINDER_SEARCH_STORAGE_KEY,
        JSON.stringify(snapshot),
      );
    } catch {
      // Ignore sessionStorage quota or privacy mode errors
    }
  }, [
    query,
    selectedMerchant,
    isVirtual,
    spendContext,
    activeScenarioId,
    plannedAmountText,
  ]);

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
      setActiveScenarioId(null);
    }
  };

  const searchHits = useMemo(() => {
    return searchMerchants(query, merchants).slice(0, 10);
  }, [query, merchants]);

  const handleInputChange = (value: string) => {
    setQuery(value);
    setDropdownOpen(true);
    setActiveScenarioId(null);

    const trimmed = value.trim();
    if (!trimmed) return;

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
    setActiveScenarioId(null);
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const handlePickScenario = (sc: QuickPaymentScenario) => {
    setQuery(sc.merchant.name);
    setSelectedMerchant(sc.merchant);
    setIsVirtual(false);
    setSpendContext(sc.context);
    setActiveScenarioId(sc.id);
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const handleUseVirtualSearch = () => {
    const resolved = resolveMerchantFromQuery(query, merchants);
    setSelectedMerchant(resolved.merchant);
    setIsVirtual(resolved.isVirtual);
    setActiveScenarioId(null);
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
    setActiveScenarioId(null);
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const excludedPreferredPayments = useMemo(() => {
    const allowed = new Set<string>(preferredPayments);
    return STANDARD_PAYMENTS.filter((pm) => !allowed.has(pm));
  }, [preferredPayments]);

  const recommendation = useMemo(() => {
    if (!activeMerchant) return null;
    return recommendForMerchant(activeMerchant, cards, myCardIds, {
      isVirtualMerchant: isVirtual,
      queryUsed: query || activeMerchant.name,
      spendContext,
      cardSettings,
      regChecks,
      preferredPayments,
    });
  }, [
    activeMerchant,
    cards,
    myCardIds,
    isVirtual,
    query,
    spendContext,
    cardSettings,
    regChecks,
    preferredPayments,
  ]);

  const toggleExpandCard = (cardId: string) => {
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

  const filteredMyCards = useMemo(() => {
    if (!recommendation) return [];
    if (!onlyCashOrFlex) return recommendation.myCardsResults;
    return recommendation.myCardsResults.filter(
      (r) => classifyRewardKind(r.card).kind !== 'restricted',
    );
  }, [recommendation, onlyCashOrFlex]);

  const filteredOtherCards = useMemo(() => {
    if (!recommendation) return [];
    const base = onlyCashOrFlex
      ? recommendation.otherCardsResults.filter(
          (r) => classifyRewardKind(r.card).kind !== 'restricted',
        )
      : recommendation.otherCardsResults;
    return showAllOtherCards ? base : base.slice(0, 6);
  }, [recommendation, onlyCashOrFlex, showAllOtherCards]);

  const totalFilteredOtherCount = useMemo(() => {
    if (!recommendation) return 0;
    return onlyCashOrFlex
      ? recommendation.otherCardsResults.filter(
          (r) => classifyRewardKind(r.card).kind !== 'restricted',
        ).length
      : recommendation.otherCardsResults.length;
  }, [recommendation, onlyCashOrFlex]);

  const renderCardResult = (
    item: CardRecommendation,
    options: { isTopPick?: boolean; showAddButton?: boolean; isOwnedSection?: boolean },
  ) => {
    const {
      card,
      bestRule,
      alternativeRules,
      effectiveRate,
      effectiveMaxRate,
      switchPlanSuggestion,
      unregisteredPromos,
    } = item;
    const isExpanded = Boolean(expandedCardIds[card.id]);
    const isConfirmed = card.status2027 === 'confirmed_2027';
    const hasReward = bestRule !== null && effectiveRate > 0;
    const expiry = getCardExpiryStatus(card.validPeriod);
    const rewardMeta = classifyRewardKind(card);
    const pitfallOneLiner = buildAntiPitfallOneLiner(
      card,
      bestRule,
      recommendation?.merchant,
    );

    const userSetting = cardSettings[card.id];
    const networks = getCardNetworks(card);
    const transitOpts = getCardTransitOptions(card);
    const planOptions = getCardPlanOptions(card);
    const tierOptions = getCardTierOptions(card);
    const effectiveNet = getEffectiveNetwork(card, userSetting);
    const effectiveTransit = getEffectiveTransitCard(card, userSetting);
    const effectiveTier = getEffectiveTier(card, userSetting);

    // 計算持有卡上限／週期摘要（即使卡片收合也會顯示一行極簡額度條）
    const userBillingDay = getEffectiveBillingDay(card, bankBillingDays, userSetting);
    const effectiveCycleType = bestRule?.cycleType ?? card.cycleType;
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

    const capGroupKey = bestRule ? bestRule.sharedCapGroup || bestRule.ruleTitle : '';
    const spentSoFar =
      options.isOwnedSection && bestRule
        ? sumCycleSpend(spendLedger, card.id, capGroupKey, activeCycleKey)
        : 0;
    const maxEligible = bestRule?.maxEligibleSpend ?? null;
    const minSpend = bestRule?.minSpendAmount ?? null;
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
      plannedAmount > 0 && bestRule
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

    const regItems = options.isOwnedSection
      ? getEligibleRegistrations(card, userSetting)
      : [];
    const regEntries = regItems.map((reg) => {
      const periodKey = getRegistrationPeriodKey(card.id, reg);
      return {
        reg,
        periodKey,
        checked: Boolean(regChecks[periodKey]),
      };
    });
    const uncheckedRegs = regEntries.filter((e) => !e.checked);
    const toastMsg = loggedToastMap[card.id];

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
            現在結帳最推薦這張
          </div>
        )}

        <div className="rec-card-main">
          <div className="rec-card-left">
            <div className="rec-head-split">
              <div className="rec-head-info">
                <div className="rec-card-meta-row">
                  <span className="bank-tag">{card.bank}</span>
                  <span className={`reward-kind-pill kind-${rewardMeta.kind}`}>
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
                  {bestRule?.planName && (
                    <span className="plan-pill-mini">切「{bestRule.planName}」</span>
                  )}
                  {expiry.status === 'expired' && (
                    <span className="expiry-badge-expired">已過期</span>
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
                  <span className="rec-payment-label">請用：</span>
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
              </div>
            ) : (
              <div className="rec-no-reward-text">
                此卡在這家店無加碼，且不計入一般消費回饋（預期 0%）。
              </div>
            )}

            {/* 永遠外露的一句話白話避雷 */}
            {pitfallOneLiner && (
              <div className="pitfall-oneliner">
                <AlertTriangle size={13} />
                <span>避雷：{pitfallOneLiner}</span>
              </div>
            )}

            {/* 未搶登降權提示（不洗版第 1 名，提供一鍵確認已搶登） */}
            {options.isOwnedSection && unregisteredPromos && unregisteredPromos.length > 0 && (
              <div className="unreg-promo-banner">
                <div className="unreg-promo-text">
                  <Ticket size={14} />
                  <span>
                    另有需搶登優惠「<strong>{unregisteredPromos[0].ruleTitle}</strong>」可享{' '}
                    <strong>{unregisteredPromos[0].rate}%</strong>（用{' '}
                    {unregisteredPromos[0].recommendedPayments.join('/')}），未確認搶登成功前不列入主推薦
                  </span>
                </div>
                <label className="unreg-promo-check">
                  <input
                    type="checkbox"
                    checked={Boolean(regChecks[unregisteredPromos[0].periodKey])}
                    onChange={() => onToggleRegCheck(unregisteredPromos[0].periodKey)}
                  />
                  <span>我已搶登成功</span>
                </label>
              </div>
            )}

            {/* 切換方案一鍵改切提示 */}
            {options.isOwnedSection && switchPlanSuggestion && (
              <div className="plan-switch-banner">
                <span>
                  ⚠️ 目前切在「{userSetting?.selectedPlan}」；改切「
                  <strong>{switchPlanSuggestion.targetPlan}</strong>」可拿{' '}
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

            {/* 持有卡片精簡上限摘要條 + 金額預估回饋 */}
            {options.isOwnedSection && bestRule && hasCap && (
              <div className="cap-progress-block compact">
                <div className="cap-progress-meta">
                  <span>
                    本週期已花 <strong>NT${spentSoFar.toLocaleString()}</strong> / 上限{' '}
                    <strong>NT${maxEligible.toLocaleString()}</strong>（剩{' '}
                    <strong>NT${remainingCap.toLocaleString()}</strong>）
                  </span>
                  {bestRule.sharedCapGroup && (
                    <span className="shared-cap-tag">與指定通路共用上限</span>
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
                      ⚠️ 會超出本期上限 NT$ {overAmount.toLocaleString()}！僅 NT${' '}
                      {eligiblePart.toLocaleString()} 拿高回饋
                    </div>
                  ) : (
                    <div className="sim-feedback-ok">
                      ✅ 在上限內（這筆約賺 NT$ {estimatedReward.toLocaleString()} 回饋）
                    </div>
                  ))}
              </div>
            )}

            {options.isOwnedSection && bestRule && !hasCap && plannedAmount > 0 && effectiveRate > 0 && (
              <div className="sim-feedback-ok">
                ✅ 這筆約賺 NT$ {estimatedReward.toLocaleString()} 回饋
                {spentSoFar > 0 ? `（本週期已記 NT$ ${spentSoFar.toLocaleString()}）` : ''}
              </div>
            )}

            {/* 折疊抽屜開關：整合「記一筆 / 調整等級方案結帳日 / 條件與備選」 */}
            <div className="rec-action-drawer-row">
              <button
                type="button"
                className="alt-rules-toggle"
                onClick={() => toggleExpandCard(card.id)}
              >
                <Settings2 size={13} />
                <span>
                  {isExpanded
                    ? '收合設定與詳情'
                    : options.isOwnedSection
                      ? `記一筆・調整設定${alternativeRules.length > 0 ? `・${alternativeRules.length} 個備選` : ''}`
                      : `條件上限${alternativeRules.length > 0 ? `・另 ${alternativeRules.length} 個備選` : ''}`}
                </span>
                {options.isOwnedSection &&
                  !isExpanded &&
                  (uncheckedRegs.length > 0 ||
                    (effectiveCycleType === 'billing_cycle' && cycleDesc.needsBillingDay) ||
                    canSwitchNextCycle) && (
                    <span className="drawer-attention-dot" title="有設定或入帳提醒" />
                  )}
                {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>

              <button
                type="button"
                className="btn-link-detail"
                onClick={() => onSelectCardDetail(card)}
              >
                詳細規則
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
                      已在卡包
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

            {isExpanded && (
              <div className="rec-expanded-panel">
                {options.isOwnedSection && (
                  <div className="tracker-box in-drawer">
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

                    {(networks.length > 1 || transitOpts.length > 1) && (
                      <div className="variant-selectors-row">
                        {networks.length > 1 && (
                          <label className="variant-select-label">
                            <span>卡別：</span>
                            <select
                              className="variant-select"
                              value={effectiveNet ?? ''}
                              onChange={(e) =>
                                onUpdateCardSetting(card.id, {
                                  selectedNetwork: e.target.value || undefined,
                                })
                              }
                            >
                              <option value="">未指定</option>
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
                              value={effectiveTransit ?? ''}
                              onChange={(e) =>
                                onUpdateCardSetting(card.id, {
                                  selectedTransitCard:
                                    (e.target.value as TransitCardType) || undefined,
                                })
                              }
                            >
                              <option value="">未指定</option>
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

                    {bestRule && (
                      <>
                        <div className="tracker-header-row">
                          <div className="tracker-period-badge">
                            <CalendarClock size={13} />
                            <span>{cycleDesc.cycleLabel}</span>
                            <span className="tracker-period-sep">•</span>
                            <strong>{activePeriodLabel}</strong>
                          </div>
                        </div>

                        {effectiveCycleType === 'billing_cycle' && cycleDesc.needsBillingDay && (
                          <div className="tracker-inline-billing">
                            <span>{card.bank}每月結帳日（同銀行共用）：</span>
                            <select
                              className="billing-day-select"
                              value=""
                              onChange={(e) => {
                                const val = e.target.value;
                                onSetBankBillingDay(card.bank, val ? Number(val) : undefined);
                              }}
                            >
                              <option value="">請選擇（1～28 日）</option>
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
                                {formatMonthDay(cycleDesc.billingWindow.safeLastSpendDate)}{' '}
                                前），今日刷卡入帳恐延至下期！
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

                        {typeof minSpend === 'number' && minSpend > 0 && (
                          <div className="min-spend-line">
                            <span>
                              低消進度：累計 NT${spentSoFar.toLocaleString()}
                              {plannedAmount > 0 ? ` + NT$${plannedAmount.toLocaleString()}` : ''} /
                              NT${minSpend.toLocaleString()}
                            </span>
                            <strong className={minRemaining === 0 ? 'text-emerald' : 'text-amber'}>
                              {minRemaining === 0
                                ? '已達標 ✅'
                                : `尚差 NT$${minRemaining.toLocaleString()}`}
                            </strong>
                          </div>
                        )}

                        {regEntries.length > 0 && (
                          <div className="finder-reg-alert">
                            <div className="finder-reg-alert-title">
                              <BellRing size={13} />
                              <span>登錄／切換確認：</span>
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
                                  recommendation?.merchant.name ??
                                  activeMerchant?.name ??
                                  '一般消費',
                                dateISO: formatDateISO(new Date()),
                              });
                              triggerLoggedToast(
                                card.id,
                                `已速記 NT$${plannedAmount.toLocaleString()} 至${usingNextCycle ? '下期' : '本期'}`,
                              );
                            }}
                          >
                            <ReceiptText size={14} />
                            {plannedAmount > 0
                              ? `＋ 速記這筆消費（NT$ ${plannedAmount.toLocaleString()}）`
                              : '先點上方「試算金額」即可速記'}
                          </button>
                          {toastMsg && <span className="quick-log-toast">✅ {toastMsg}</span>}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {bestRule && (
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

          <div className="rec-card-right">
            <div className="rate-box">
              <div className="rate-number">
                {hasReward ? `${effectiveRate}%` : '0%'}
              </div>
              {effectiveMaxRate > effectiveRate && (
                <div className="rate-max-note">最高 {effectiveMaxRate}%</div>
              )}
              <div className="reward-type-mini">{rewardMeta.shortLabel}</div>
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
                      已在卡包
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
            <h1>今天在哪裡消費？秒查刷哪張卡</h1>
            <p className="hide-on-mobile">
              輸入商家名稱（如麥當勞、全聯、蝦皮），或直接選下方常見付款方式，立刻算出最划算且不踩雷的刷法。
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
              placeholder="輸入店名或關鍵字（如：麥當勞、全聯、日本）..."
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
              查神卡
            </button>
          </form>

          {dropdownOpen && (
            <div className="search-dropdown" role="listbox">
              {searchHits.length > 0 ? (
                <>
                  <div className="dropdown-section-label">
                    {query.trim() ? '符合的消費地點' : '常見消費地點'}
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
                            {merchant.aliases.slice(0, 3).join('、')}
                          </span>
                        )}
                      </div>
                      <div className="dropdown-cats">
                        {merchant.categories.slice(0, 2).map((c) => (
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
                        直接以一般店家推估「<strong>{query}</strong>」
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
                        將「<strong>{query}</strong>」存為常用地點
                      </span>
                    </div>
                    <span className="custom-badge-mini">新增地點</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* 不知道店名直接點付款方式／情境 */}
        <div className="scenario-row" role="group" aria-label="依付款方式快查">
          <span className="hot-chips-label">不知店名直接點：</span>
          {QUICK_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className={`scenario-pill ${activeScenarioId === sc.id ? 'active' : ''}`}
              onClick={() => handlePickScenario(sc)}
            >
              {sc.label}
            </button>
          ))}
        </div>

        <div className="hot-chips-row">
          <span className="hot-chips-label">熱門店家：</span>
          {HOT_MERCHANT_CHIPS.map((chip) => {
            const isActive =
              !isVirtual && !activeScenarioId && activeMerchant?.id === chip.merchantId;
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

        <div className="context-switcher-bar" role="group" aria-label="消費情境切換">
          <span className="context-switcher-label">消費型態：</span>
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
                  {opt.id === 'domestic_physical' && <Store size={13} />}
                  {opt.id === 'online' && <ShoppingBag size={13} />}
                  {opt.id === 'overseas' && <Globe size={13} />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {customMerchants.length > 0 && (
        <section className="custom-merchants-bar">
          <div className="custom-merchants-header">
            <div className="custom-merchants-title">
              <MapPin size={15} />
              <span>常用自訂地點</span>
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
                {recommendation.isVirtualMerchant && (
                  <span className="virtual-badge">一般店家推估</span>
                )}
              </div>

              <div className="merchant-header-actions">
                <button
                  type="button"
                  className="merchant-details-toggle"
                  onClick={() => setMerchantNotesOpen((prev) => !prev)}
                >
                  {merchantNotesOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  <span>{merchantNotesOpen ? '收合' : '說明・支援支付'}</span>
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
                    小額/超商不計一般消費
                  </span>
                )}
                {recommendation.merchant.locationRestrictionNote && (
                  <span className="compact-alert-pill loc">
                    <Store size={12} />
                    限獨立街邊店（賣場/百貨內不適用）
                  </span>
                )}
                {recommendation.isOverseasContext && (
                  <span className="compact-alert-pill overseas">
                    <Globe size={12} />
                    海外有 1.5% 手續費
                  </span>
                )}
              </div>
            )}

            {merchantNotesOpen && (
              <div className="merchant-expanded-notes">
                <div className="supported-payments-line">
                  <span className="payments-caption">比對支付方式：</span>
                  {recommendation.merchant.supportedPayments.map((pm) => (
                    <span key={pm} className="supported-pm-chip">
                      {pm}
                    </span>
                  ))}
                </div>
                {recommendation.merchant.generalSpendNote && (
                  <div className="alert-banner alert-subtle">
                    <Info size={17} />
                    <div>{recommendation.merchant.generalSpendNote}</div>
                  </div>
                )}
                {recommendation.merchant.locationRestrictionNote && (
                  <div className="alert-banner alert-location">
                    <Store size={18} />
                    <div>{recommendation.merchant.locationRestrictionNote}</div>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="recommendations-section">
            {excludedPreferredPayments.length > 0 && (
              <div className="finder-filtered-pm-banner">
                <span>
                  💳 已依你的支付偏好隱藏：
                  {excludedPreferredPayments.slice(0, 4).join('、')}
                  {excludedPreferredPayments.length > 4
                    ? ` 等 ${excludedPreferredPayments.length} 項`
                    : ''}
                </span>
                <button
                  type="button"
                  className="finder-adjust-pm-btn"
                  onClick={onGoToWallet}
                >
                  去卡包調整
                </button>
              </div>
            )}

            <div className="section-header-bar finder-controls-header">
              <div>
                <h3 className="section-heading">
                  <Wallet size={20} />
                  你手上最推薦的卡片
                </h3>
              </div>

              <div className="finder-filter-pills">
                <button
                  type="button"
                  className={`filter-owned-btn ${onlyCashOrFlex ? 'active' : ''}`}
                  onClick={() => setOnlyCashOrFlex((prev) => !prev)}
                >
                  💵 只看現金/通用點數
                </button>
                {myCardIds.length > 0 && (
                  <button
                    type="button"
                    className={`filter-owned-btn ${amountBarOpen || plannedAmount > 0 ? 'active' : ''}`}
                    onClick={() => setAmountBarOpen((prev) => !prev)}
                  >
                    <Calculator size={14} />
                    {plannedAmount > 0
                      ? `金額：NT$${plannedAmount.toLocaleString()}`
                      : '試算/記一筆'}
                  </button>
                )}
              </div>
            </div>

            {myCardIds.length > 0 && (amountBarOpen || plannedAmount > 0) && (
              <div className="amount-calc-bar">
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
                      placeholder="輸入這次預計消費金額"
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
                      onClick={() => {
                        setPlannedAmountText('');
                        setAmountBarOpen(false);
                      }}
                    >
                      收合
                    </button>
                  </div>
                </div>
              </div>
            )}

            {myCardIds.length === 0 ? (
              <div className="empty-wallet-cta">
                <div className="empty-wallet-text">
                  <strong>你還沒挑選「我的卡包」</strong>
                  <p>
                    先挑選你手上的卡片（或點一鍵新手組），結帳前直接告訴你拿出哪一張最賺！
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
                    onClick={onGoToDirectory}
                  >
                    去熱門圖鑑挑卡片
                  </button>
                </div>
              </div>
            ) : filteredMyCards.length === 0 ? (
              <div className="empty-state-box">
                在「只看現金/通用點數」模式下，你目前的卡包暫無符合卡片，可關閉此篩選檢視所有卡別。
              </div>
            ) : (
              <div className="rec-list">
                {filteredMyCards.map((item, idx) =>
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
                    ? '其他沒辦但也適合的神卡（參考）'
                    : '這家店最高回饋神卡排行'}
                </h3>
              </div>
            </div>

            <div className="rec-list">
              {filteredOtherCards.map((item) =>
                renderCardResult(item, {
                  isTopPick: false,
                  showAddButton: true,
                  isOwnedSection: false,
                }),
              )}
            </div>

            {totalFilteredOtherCount > 6 && (
              <div className="show-more-row">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowAllOtherCards((prev) => !prev)}
                >
                  {showAllOtherCards
                    ? '收合部分卡片'
                    : `展開其餘 ${totalFilteredOtherCount - 6} 張卡片`}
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
