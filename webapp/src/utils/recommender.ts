import type {
  CardDetail,
  CardRecommendation,
  CardRule,
  CategoryName,
  MatchType,
  MatchedRuleOption,
  Merchant,
  PaymentMethod,
  RecommendationOutput,
  RegistrationCheckMap,
  SpendContextMode,
  SwitchPlanSuggestion,
  UnregisteredPromoOption,
  UserCardSettings,
} from '../types/creditCard';
import { getBaseRateInfo, getRuleConditionText, getRuleTitle } from './dataLoaders';
import { getRegistrationPeriodKey } from './billingCycle';
import {
  getCardPlanOptions,
  getEffectiveNetwork,
  getEffectiveTier,
  getEffectiveTransitCard,
  matchesCardVariant,
  matchesTierPatch,
} from './userTracking';

export interface MerchantSearchHit {
  merchant: Merchant;
  score: number;
  matchedBy: 'name' | 'alias' | 'category';
}

const VIRTUAL_MERCHANT_PAYMENTS: PaymentMethod[] = [
  '實體刷卡',
  'Apple Pay',
  'Google Pay',
  'LINE Pay',
];

const ONLINE_DEFAULT_PAYMENTS: PaymentMethod[] = [
  '線上刷卡',
  'LINE Pay',
  '街口支付',
  'Apple Pay',
];

const OVERSEAS_DEFAULT_PAYMENTS: PaymentMethod[] = [
  '實體刷卡',
  'Apple Pay',
  'Google Pay',
  '線上刷卡',
];

const GENERAL_CARD_PAYMENTS = new Set<string>([
  '實體刷卡',
  '線上刷卡',
  'Apple Pay',
  'Google Pay',
]);

const MOBILE_WALLETS = new Set<string>([
  'Apple Pay',
  'Google Pay',
  'LINE Pay',
  '街口支付',
  '全支付',
  '台灣 Pay',
  '悠遊付',
  'icash Pay',
  'OPEN錢包',
  'FamiPay',
  'PX Pay',
  'QUICPay',
]);

const RESTRICTED_MOBILE_PASS_CATEGORIES = new Set<string>([
  '超商',
  '繳費',
  '保費',
  '海外一般',
  '日本旅遊',
  '韓國旅遊',
]);

const SPECIAL_BLOCKED_MOBILE_MERCHANTS = new Set<string>([
  'taipei_mrt_easycard',
  'costco',
  'pxmart',
]);

const JAPAN_KEYWORDS = [
  '日本',
  'japan',
  '東京',
  '大阪',
  '京都',
  '沖繩',
  '北海道',
  '福岡',
  '名古屋',
  '日幣',
  'quicpay',
  'paypay',
  'lawson',
  'bic camera',
  '松本清',
  '唐吉訶德',
];

const KOREA_KEYWORDS = ['韓國', 'korea', '首爾', '釜山', '濟州', '韓元', 'olive young', 'zeropay'];

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '');
}

function uniqueStrings<T extends string>(items: T[]): T[] {
  return Array.from(new Set(items));
}

export function createVirtualMerchant(query: string): Merchant {
  const cleanName = query.trim() || '一般國內實體消費';
  return {
    id: '__virtual_domestic__',
    name: cleanName,
    aliases: [],
    categories: ['一般消費'],
    supportedPayments: VIRTUAL_MERCHANT_PAYMENTS,
    excludedFromGeneralSpend: false,
    generalSpendNote:
      '「' +
      cleanName +
      '」尚未收錄於精選通路資料庫，目前以所選消費情境進行回饋推估；若為網購或國外刷卡，可使用上方情境切換器即時比對，或按「＋ 新增消費地點」自訂專屬條件。',
  };
}

export function searchMerchants(query: string, merchants: Merchant[]): MerchantSearchHit[] {
  const q = normalizeText(query);
  if (!q) {
    return merchants.map((merchant) => ({
      merchant,
      score: merchant.isCustom ? 15 : 10,
      matchedBy: 'name',
    }));
  }

  const hits: MerchantSearchHit[] = [];

  for (const merchant of merchants) {
    const nameNorm = normalizeText(merchant.name);
    let bestScore = 0;
    let matchedBy: MerchantSearchHit['matchedBy'] = 'name';

    if (nameNorm === q) {
      bestScore = 100;
      matchedBy = 'name';
    } else if (nameNorm.startsWith(q)) {
      bestScore = 85;
      matchedBy = 'name';
    } else if (nameNorm.includes(q)) {
      bestScore = 70;
      matchedBy = 'name';
    }

    for (const alias of merchant.aliases) {
      const aliasNorm = normalizeText(alias);
      if (!aliasNorm) continue;
      if (aliasNorm === q && 95 > bestScore) {
        bestScore = 95;
        matchedBy = 'alias';
      } else if (aliasNorm.startsWith(q) && 80 > bestScore) {
        bestScore = 80;
        matchedBy = 'alias';
      } else if (aliasNorm.includes(q) && 65 > bestScore) {
        bestScore = 65;
        matchedBy = 'alias';
      } else if (q.length >= 2 && q.includes(aliasNorm) && aliasNorm.length >= 2 && 55 > bestScore) {
        bestScore = 55;
        matchedBy = 'alias';
      }
    }

    for (const cat of merchant.categories) {
      const catNorm = normalizeText(cat);
      if (catNorm === q && 60 > bestScore) {
        bestScore = 60;
        matchedBy = 'category';
      } else if (catNorm.includes(q) && 45 > bestScore) {
        bestScore = 45;
        matchedBy = 'category';
      }
    }

    if (normalizeText(merchant.id) === q && 90 > bestScore) {
      bestScore = 90;
      matchedBy = 'name';
    }

    if (bestScore > 0) {
      hits.push({ merchant, score: bestScore, matchedBy });
    }
  }

  return hits.sort(
    (a, b) =>
      b.score - a.score ||
      (b.merchant.isCustom ? 1 : 0) - (a.merchant.isCustom ? 1 : 0) ||
      a.merchant.name.localeCompare(b.merchant.name, 'zh-Hant'),
  );
}

export function resolveMerchantFromQuery(
  query: string,
  merchants: Merchant[],
): { merchant: Merchant; isVirtual: boolean } {
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      merchant: createVirtualMerchant('一般國內實體消費'),
      isVirtual: true,
    };
  }

  const hits = searchMerchants(trimmed, merchants);
  if (hits.length > 0 && hits[0].score >= 65) {
    return { merchant: hits[0].merchant, isVirtual: false };
  }

  return {
    merchant: createVirtualMerchant(trimmed),
    isVirtual: true,
  };
}

function isOverseasMerchant(merchant: Merchant): boolean {
  return merchant.categories.some(
    (c) => c === '海外一般' || c === '日本旅遊' || c === '韓國旅遊',
  );
}

function detectTravelTagsFromText(text: string): CategoryName[] {
  const lower = text.toLowerCase();
  const extra: CategoryName[] = [];
  if (JAPAN_KEYWORDS.some((kw) => lower.includes(kw))) {
    extra.push('日本旅遊');
  }
  if (KOREA_KEYWORDS.some((kw) => lower.includes(kw))) {
    extra.push('韓國旅遊');
  }
  return extra;
}

export function applySpendContext(
  merchant: Merchant,
  spendContext: SpendContextMode,
  isVirtualMerchant: boolean,
  queryUsed: string,
): { effectiveMerchant: Merchant; isOverseasContext: boolean } {
  if (spendContext === 'auto') {
    return {
      effectiveMerchant: merchant,
      isOverseasContext: isOverseasMerchant(merchant),
    };
  }

  if (spendContext === 'domestic_physical') {
    const filteredCategories = merchant.categories.filter(
      (c) => c !== '網購' && c !== '海外一般' && c !== '日本旅遊' && c !== '韓國旅遊',
    );
    const categories: CategoryName[] =
      filteredCategories.length > 0 ? filteredCategories : ['一般消費'];

    const physicalPayments = merchant.supportedPayments.filter(
      (p) => p !== '線上刷卡' && p !== 'QUICPay',
    );
    const supportedPayments: PaymentMethod[] =
      physicalPayments.length > 0
        ? uniqueStrings<PaymentMethod>(['實體刷卡', ...physicalPayments])
        : VIRTUAL_MERCHANT_PAYMENTS;

    return {
      effectiveMerchant: {
        ...merchant,
        categories,
        supportedPayments,
      },
      isOverseasContext: false,
    };
  }

  if (spendContext === 'online') {
    const categories = uniqueStrings<CategoryName>([
      ...merchant.categories.filter((c) => c !== '一般消費'),
      '網購',
    ]);
    const existingOnlinePayments = merchant.supportedPayments.filter(
      (p) => p !== '實體刷卡' && p !== '悠遊卡' && p !== 'QUICPay',
    );
    const supportedPayments = uniqueStrings<PaymentMethod>([
      ...existingOnlinePayments,
      ...ONLINE_DEFAULT_PAYMENTS,
    ]);

    const effectiveMerchant: Merchant = {
      ...merchant,
      categories,
      supportedPayments,
    };

    return {
      effectiveMerchant,
      isOverseasContext: isOverseasMerchant(effectiveMerchant),
    };
  }

  // spendContext === 'overseas'
  const textPool = [merchant.name, ...merchant.aliases, queryUsed].join(' ');
  const travelCategories = detectTravelTagsFromText(textPool);
  const categories = uniqueStrings<CategoryName>([
    ...merchant.categories.filter((c) => c !== '一般消費'),
    '海外一般',
    ...travelCategories,
  ]);

  const overseasPayments = uniqueStrings<PaymentMethod>([
    ...merchant.supportedPayments,
    ...OVERSEAS_DEFAULT_PAYMENTS,
    ...(travelCategories.includes('日本旅遊') ? (['QUICPay'] as PaymentMethod[]) : []),
  ]);

  // If user forced overseas context on an unlisted query, don't carry domestic exclusion unless built-in
  const excludedFromGeneralSpend = isVirtualMerchant
    ? false
    : merchant.excludedFromGeneralSpend;

  return {
    effectiveMerchant: {
      ...merchant,
      categories,
      supportedPayments: overseasPayments,
      excludedFromGeneralSpend,
    },
    isOverseasContext: true,
  };
}

function isSmallPaymentMerchant(merchant: Merchant): boolean {
  return (
    merchant.excludedFromGeneralSpend &&
    (merchant.generalSpendNote.includes('小額支付') ||
      merchant.categories.includes('速食') ||
      merchant.categories.includes('咖啡'))
  );
}

function stripParentheses(value: string): string {
  return value.replace(/[（(][^）)]*[）)]/g, '').trim();
}

function isExclusionHit(exclusions: string[] | undefined, merchant: Merchant): boolean {
  if (!exclusions || exclusions.length === 0) return false;

  const merchantIdNorm = normalizeText(merchant.id);
  const merchantNameNorm = normalizeText(merchant.name);
  const baseNameNorm = normalizeText(stripParentheses(merchant.name));
  const aliasNorms = merchant.aliases.map(normalizeText).filter((a) => a.length > 0);
  const categoryNorms = merchant.categories.map(normalizeText);
  const smallPayment = isSmallPaymentMerchant(merchant);

  for (const rawEx of exclusions) {
    const ex = normalizeText(rawEx);
    if (!ex) continue;

    if (
      ex === merchantIdNorm ||
      ex === merchantNameNorm ||
      (baseNameNorm && ex === baseNameNorm)
    ) {
      return true;
    }
    if (aliasNorms.some((a) => a === ex)) {
      return true;
    }
    if (categoryNorms.some((c) => c === ex)) {
      return true;
    }
    if (smallPayment && (ex.includes('小額支付') || ex === '小額')) {
      return true;
    }
  }

  return false;
}

function matchesDirectMerchant(ruleMerchants: string[] | undefined, merchant: Merchant): boolean {
  if (!ruleMerchants || ruleMerchants.length === 0) return false;

  const idNorm = normalizeText(merchant.id);
  const nameNorm = normalizeText(merchant.name);
  const baseNameNorm = normalizeText(stripParentheses(merchant.name));
  const aliasNorms = merchant.aliases.map(normalizeText).filter((a) => a.length > 0);

  for (const rawTarget of ruleMerchants) {
    const target = normalizeText(rawTarget);
    if (!target) continue;

    if (
      target === idNorm ||
      target === nameNorm ||
      (baseNameNorm && target === baseNameNorm) ||
      aliasNorms.some((a) => a === target)
    ) {
      return true;
    }
  }

  return false;
}

function getPaymentIntersection(rule: CardRule, merchant: Merchant): string[] {
  const rulePayments = Array.isArray(rule.paymentMethods) ? rule.paymentMethods : [];
  if (rulePayments.length === 0) {
    return [];
  }
  const supported = new Set<string>(merchant.supportedPayments);
  return rulePayments.filter((pm) => supported.has(pm));
}

function evaluateRule(rule: CardRule, merchant: Merchant): MatchedRuleOption | null {
  if (isExclusionHit(rule.exclusions, merchant)) {
    return null;
  }

  const paymentIntersection = getPaymentIntersection(rule, merchant);
  if (paymentIntersection.length === 0) {
    return null;
  }

  const ruleCats = Array.isArray(rule.categories) ? rule.categories : [];
  const directMatch = matchesDirectMerchant(rule.merchants, merchant);

  let matchType: MatchType | null = null;
  let cautionNote: string | undefined;
  let effectivePayments = paymentIntersection;

  if (directMatch) {
    matchType = 'merchant';
  } else if (
    ruleCats.length === 0 &&
    (!Array.isArray(rule.merchants) || rule.merchants.length === 0) &&
    paymentIntersection.includes('悠遊卡')
  ) {
    matchType = 'category';
    effectivePayments = ['悠遊卡'];
  } else {
    const nonGeneralCatHit = ruleCats.some((cat) => {
      if (cat === '一般消費' || cat === '行動支付') return false;
      return merchant.categories.includes(cat as CategoryName);
    });

    const generalCatHit =
      ruleCats.includes('一般消費') &&
      merchant.categories.includes('一般消費') &&
      !merchant.excludedFromGeneralSpend;

    if (nonGeneralCatHit || generalCatHit) {
      matchType = 'category';
    } else if (ruleCats.includes('行動支付')) {
      const mobileIntersection = paymentIntersection.filter((p) => MOBILE_WALLETS.has(p));
      const hasRestrictedCategory = merchant.categories.some((c) =>
        RESTRICTED_MOBILE_PASS_CATEGORIES.has(c),
      );
      const isSpecialBlockedMerchant = SPECIAL_BLOCKED_MOBILE_MERCHANTS.has(merchant.id);

      if (
        mobileIntersection.length > 0 &&
        !isSpecialBlockedMerchant &&
        (merchant.categories.includes('行動支付') || !hasRestrictedCategory)
      ) {
        matchType = 'mobile_pay';
        effectivePayments = mobileIntersection;
        if (merchant.excludedFromGeneralSpend) {
          cautionNote =
            '此商家多屬小額支付平台，結帳前請再次確認該卡行動支付活動未排除「小額支付」通路。';
        }
      }
    }
  }

  if (!matchType) {
    return null;
  }

  const rate = typeof rule.rate === 'number' ? rule.rate : 0;
  const maxRate = typeof rule.maxRate === 'number' ? rule.maxRate : rate;

  return {
    ruleTitle: getRuleTitle(rule),
    rate,
    maxRate,
    matchType,
    recommendedPayments: effectivePayments,
    cap: rule.cap,
    minSpend: rule.minSpend,
    condition: getRuleConditionText(rule),
    note: rule.note,
    planName: rule.planName,
    cautionNote,
    exclusions:
      Array.isArray(rule.exclusions) && rule.exclusions.length > 0
        ? rule.exclusions
        : undefined,
    cycleType: rule.cycleType,
    maxEligibleSpend: rule.maxEligibleSpend ?? null,
    maxRewardAmount: rule.maxRewardAmount ?? null,
    minSpendAmount: rule.minSpendAmount ?? null,
    sharedCapGroup: rule.sharedCapGroup,
  };
}

function evaluateBaseRate(
  card: CardDetail,
  merchant: Merchant,
  isOverseasContext: boolean,
): MatchedRuleOption | null {
  if (merchant.excludedFromGeneralSpend) {
    return null;
  }

  const overseas = isOverseasContext || isOverseasMerchant(merchant);
  const baseInfo = getBaseRateInfo(
    overseas ? card.baseRates?.overseas : card.baseRates?.domestic,
  );

  if (isExclusionHit(baseInfo.exclusions, merchant)) {
    return null;
  }

  const basePayments = merchant.supportedPayments.filter((p) =>
    GENERAL_CARD_PAYMENTS.has(p),
  );
  const recommendedPayments =
    basePayments.length > 0 ? basePayments : merchant.supportedPayments.slice(0, 3);

  if (recommendedPayments.length === 0) {
    return null;
  }

  return {
    ruleTitle: overseas ? '海外一般消費保底回饋' : '國內一般消費保底回饋',
    rate: baseInfo.rate,
    maxRate: baseInfo.maxRate ?? baseInfo.rate,
    matchType: overseas ? 'base_overseas' : 'base_domestic',
    recommendedPayments,
    cap: baseInfo.cap,
    minSpend: baseInfo.minSpend,
    condition: baseInfo.condition,
    note: baseInfo.note,
    exclusions:
      Array.isArray(baseInfo.exclusions) && baseInfo.exclusions.length > 0
        ? baseInfo.exclusions
        : undefined,
  };
}

const MATCH_PRIORITY: Record<MatchType, number> = {
  merchant: 5,
  category: 4,
  mobile_pay: 3,
  base_overseas: 2,
  base_domestic: 1,
};

export function recommendForMerchant(
  merchant: Merchant,
  cards: CardDetail[],
  myCardIds: string[],
  options?: {
    isVirtualMerchant?: boolean;
    queryUsed?: string;
    spendContext?: SpendContextMode;
    cardSettings?: UserCardSettings;
    regChecks?: RegistrationCheckMap;
    preferredPayments?: PaymentMethod[];
  },
): RecommendationOutput {
  const mySet = new Set(myCardIds);
  const isVirtualMerchant = options?.isVirtualMerchant ?? false;
  const queryUsed = options?.queryUsed ?? merchant.name;
  const spendContext = options?.spendContext ?? 'auto';
  const cardSettings = options?.cardSettings;
  const regChecks = options?.regChecks;
  const allowedPaymentSet =
    options?.preferredPayments !== undefined
      ? new Set<string>(options.preferredPayments)
      : null;

  const { effectiveMerchant, isOverseasContext } = applySpendContext(
    merchant,
    spendContext,
    isVirtualMerchant,
    queryUsed,
  );

  const allCardsResults: CardRecommendation[] = cards.map((card) => {
    const isOwned = mySet.has(card.id);
    const ownedSetting = isOwned ? cardSettings?.[card.id] : undefined;
    const effectiveNet = isOwned ? getEffectiveNetwork(card, ownedSetting) : undefined;
    const effectiveTransit = isOwned
      ? getEffectiveTransitCard(card, ownedSetting)
      : undefined;

    const matched: MatchedRuleOption[] = [];
    const otherPlanMatches: MatchedRuleOption[] = [];
    const unregisteredPromosRaw: UnregisteredPromoOption[] = [];

    const selectedPlanName = isOwned ? ownedSetting?.selectedPlan : undefined;
    const planOptions = getCardPlanOptions(card);
    const activeTier = isOwned ? getEffectiveTier(card, ownedSetting) : undefined;
    const activeTierPlan =
      selectedPlanName && card.planMode === 'tier'
        ? planOptions.find((p) => p.name === selectedPlanName)
        : undefined;
    const isExclusivePlanActive = Boolean(
      selectedPlanName &&
        card.planMode === 'exclusive' &&
        planOptions.some((p) => p.name === selectedPlanName),
    );

    for (const rule of card.rules) {
      if (isOwned && !matchesCardVariant(rule, card, ownedSetting)) {
        continue;
      }

      const evaluated = evaluateRule(rule, effectiveMerchant);
      if (evaluated) {
        let payments = evaluated.recommendedPayments;
        if (allowedPaymentSet) {
          payments = payments.filter((pm) => allowedPaymentSet.has(pm));
        }
        if (isOwned && effectiveNet && effectiveNet !== 'JCB') {
          payments = payments.filter((pm) => pm !== 'QUICPay');
        }
        if (isOwned && effectiveTransit && effectiveTransit !== '悠遊卡') {
          payments = payments.filter((pm) => pm !== '悠遊卡');
        }
        if (payments.length === 0) {
          continue;
        }

        let adjusted: MatchedRuleOption =
          payments === evaluated.recommendedPayments
            ? evaluated
            : { ...evaluated, recommendedPayments: payments };

        if (activeTier?.rulePatches) {
          for (const patch of activeTier.rulePatches) {
            if (matchesTierPatch(adjusted.ruleTitle, adjusted.sharedCapGroup, patch)) {
              adjusted = {
                ...adjusted,
                rate: patch.rate ?? adjusted.rate,
                maxRate: patch.maxRate ?? patch.rate ?? adjusted.maxRate,
                maxEligibleSpend:
                  patch.maxEligibleSpend !== undefined
                    ? patch.maxEligibleSpend
                    : adjusted.maxEligibleSpend,
                maxRewardAmount:
                  patch.maxRewardAmount !== undefined
                    ? patch.maxRewardAmount
                    : adjusted.maxRewardAmount,
              };
            }
          }
        }

        if (activeTierPlan && adjusted.planName) {
          const overrideRate = activeTierPlan.rateOverride ?? adjusted.rate;
          adjusted = {
            ...adjusted,
            rate: overrideRate,
            maxRate: overrideRate,
            planName: activeTierPlan.name,
            maxEligibleSpend:
              activeTierPlan.maxEligibleSpendOverride ?? adjusted.maxEligibleSpend,
            maxRewardAmount:
              activeTierPlan.maxRewardAmountOverride ?? adjusted.maxRewardAmount,
          };
        }

        // 若規則需要搶登／主動登錄，且使用者持有此卡卻尚未勾選「已登錄」，自動降權為待搶登提示，避免洗版第 1 名
        if (isOwned && rule.requiresRegistrationId) {
          const regItem = (card.registrations ?? []).find(
            (r) => r.id === rule.requiresRegistrationId,
          );
          if (regItem) {
            const pKey = getRegistrationPeriodKey(card.id, regItem);
            if (!regChecks?.[pKey]) {
              unregisteredPromosRaw.push({
                regId: regItem.id,
                periodKey: pKey,
                regTitle: regItem.title,
                ruleTitle: adjusted.ruleTitle,
                rate: adjusted.rate,
                maxRate: adjusted.maxRate,
                recommendedPayments: adjusted.recommendedPayments,
              });
              continue;
            }
          }
        }

        if (
          isExclusivePlanActive &&
          adjusted.planName &&
          adjusted.planName !== selectedPlanName
        ) {
          otherPlanMatches.push(adjusted);
        } else {
          matched.push(adjusted);
        }
      }
    }

    const baseMatch = evaluateBaseRate(card, effectiveMerchant, isOverseasContext);
    if (baseMatch) {
      let basePayments = baseMatch.recommendedPayments;
      if (allowedPaymentSet) {
        basePayments = basePayments.filter((pm) => allowedPaymentSet.has(pm));
      }
      if (basePayments.length > 0) {
        let adjustedBase: MatchedRuleOption =
          basePayments === baseMatch.recommendedPayments
            ? baseMatch
            : { ...baseMatch, recommendedPayments: basePayments };
        if (activeTier) {
          const isOverseas = adjustedBase.matchType === 'base_overseas';
          const overrideBase = isOverseas
            ? activeTier.overseasBaseOverride
            : activeTier.domesticBaseOverride;
          if (typeof overrideBase === 'number') {
            adjustedBase = {
              ...adjustedBase,
              rate: overrideBase,
              maxRate: overrideBase,
            };
          }
        }
        matched.push(adjustedBase);
      }
    }

    const sortRuleOptions = (a: MatchedRuleOption, b: MatchedRuleOption) => {
      if (b.rate !== a.rate) return b.rate - a.rate;
      if (b.maxRate !== a.maxRate) return b.maxRate - a.maxRate;
      return MATCH_PRIORITY[b.matchType] - MATCH_PRIORITY[a.matchType];
    };

    matched.sort(sortRuleOptions);
    otherPlanMatches.sort(sortRuleOptions);

    const bestRule = matched[0] ?? null;
    const alternativeRules = matched.slice(1);
    const effectiveRate = bestRule ? bestRule.rate : 0;

    const unregisteredPromos = unregisteredPromosRaw
      .filter((p) => p.rate > effectiveRate || effectiveRate === 0)
      .sort((a, b) => b.rate - a.rate);

    let switchPlanSuggestion: SwitchPlanSuggestion | undefined;
    if (isExclusivePlanActive && otherPlanMatches.length > 0) {
      const topOther = otherPlanMatches[0];
      if (topOther.planName && topOther.rate > effectiveRate) {
        switchPlanSuggestion = {
          targetPlan: topOther.planName,
          rate: topOther.rate,
          maxRate: topOther.maxRate,
          ruleTitle: topOther.ruleTitle,
        };
      }
    }

    return {
      card,
      isOwned,
      bestRule,
      alternativeRules,
      effectiveRate,
      effectiveMaxRate: bestRule ? bestRule.maxRate : 0,
      switchPlanSuggestion,
      unregisteredPromos:
        unregisteredPromos.length > 0 ? unregisteredPromos : undefined,
    };
  });

  allCardsResults.sort((a, b) => {
    const aHas = a.bestRule !== null && a.effectiveRate > 0 ? 1 : 0;
    const bHas = b.bestRule !== null && b.effectiveRate > 0 ? 1 : 0;
    if (bHas !== aHas) return bHas - aHas;
    if (b.effectiveRate !== a.effectiveRate) return b.effectiveRate - a.effectiveRate;
    if (b.effectiveMaxRate !== a.effectiveMaxRate) return b.effectiveMaxRate - a.effectiveMaxRate;
    return a.card.rank - b.card.rank;
  });

  return {
    merchant: effectiveMerchant,
    isVirtualMerchant,
    spendContext,
    isOverseasContext,
    queryUsed,
    myCardsResults: allCardsResults.filter((r) => r.isOwned),
    otherCardsResults: allCardsResults.filter((r) => !r.isOwned),
    allCardsResults,
  };
}
