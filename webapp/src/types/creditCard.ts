export const STANDARD_PAYMENTS = [
  '實體刷卡',
  '悠遊卡',
  '線上刷卡',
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
] as const;

export const STANDARD_CATEGORIES = [
  '一般消費',
  '速食',
  '餐飲',
  '咖啡',
  '外送',
  '超商',
  '超市量販',
  '網購',
  '行動支付',
  '交通',
  '加油',
  '百貨',
  '藥妝',
  '3C家電',
  '影音訂閱',
  '海外一般',
  '日本旅遊',
  '韓國旅遊',
  '保費',
  '繳費',
] as const;

export type PaymentMethod = (typeof STANDARD_PAYMENTS)[number];

export type CategoryName = (typeof STANDARD_CATEGORIES)[number];

export type RewardKind = 'cash' | 'flexible_points' | 'restricted';

export type SpendContextMode = 'auto' | 'domestic_physical' | 'online' | 'overseas';

export type CardStatus2027 = 'confirmed_2027' | 'pending_2027_using_2026h2';

export type CycleType =
  | 'billing_cycle'
  | 'calendar_month'
  | 'campaign'
  | 'daily'
  | 'unlimited';

export type RegistrationFrequency =
  | 'once'
  | 'monthly'
  | 'quarterly'
  | 'daily_switch'
  | 'campaign';

export type TransitCardType = '悠遊卡' | '一卡通' | 'icash 2.0' | '無交通卡';

export interface CardRegistrationItem {
  id: string;
  title: string;
  frequency: RegistrationFrequency;
  timingNote: string;
  requiredFor?: string;
  url?: string;
  requiredNetworks?: string[];
  requiredTransitCards?: TransitCardType[];
  requiresRegistrationId?: string;
}

export interface CardPlanOption {
  name: string;
  label?: string;
  rateOverride?: number;
  maxEligibleSpendOverride?: number;
  maxRewardAmountOverride?: number;
}

export interface CardTierRulePatch {
  matchTitleIncludes?: string;
  matchCategory?: string;
  matchSharedCapGroup?: string;
  rate?: number;
  maxRate?: number;
  maxEligibleSpend?: number | null;
  maxRewardAmount?: number | null;
}

export interface CardTierOption {
  name: string;
  label: string;
  isDefault?: boolean;
  domesticBaseOverride?: number;
  overseasBaseOverride?: number;
  rulePatches?: CardTierRulePatch[];
}

export interface UserCardSetting {
  billingDay?: number;
  selectedNetwork?: string;
  selectedTransitCard?: TransitCardType;
  selectedPlan?: string;
  selectedTier?: string;
}

export type UserCardSettings = Record<string, UserCardSetting>;

export type BankBillingDays = Record<string, number>;

export type RegistrationCheckMap = Record<string, boolean>;

export interface SpendLedgerEntry {
  id: string;
  cardId: string;
  capGroupKey: string;
  cycleKey: string;
  amount: number;
  merchantName: string;
  dateISO: string;
  note?: string;
}

export type Top50Source =
  | string
  | {
      title?: string;
      name?: string;
      url?: string;
    };

export interface Top50Card {
  rank: number;
  id: string;
  bank: string;
  name: string;
  tier: 'top30' | 'backlog20' | 'core30' | string;
  primaryUses: string[];
  buzzSummary: string;
  sources: Top50Source[];
}

export interface BaseRateInfo {
  rate: number;
  maxRate?: number;
  cap?: string;
  minSpend?: string;
  condition?: string;
  note?: string;
  exclusions?: string[];
}

export interface CardRule {
  id?: string;
  name?: string;
  title?: string;
  label?: string;
  planName?: string;
  rate: number;
  maxRate?: number;
  merchants?: string[];
  categories?: string[];
  paymentMethods?: string[];
  exclusions?: string[];
  cap?: string;
  minSpend?: string;
  condition?: string;
  conditions?: string[];
  note?: string;
  cycleType?: CycleType;
  maxEligibleSpend?: number | null;
  maxRewardAmount?: number | null;
  minSpendAmount?: number | null;
  sharedCapGroup?: string;
  requiredNetworks?: string[];
  requiredTransitCards?: TransitCardType[];
  requiresRegistrationId?: string;
}

export type AnnualFeeInfo =
  | string
  | {
      firstYear?: string;
      subsequent?: string;
      waiver?: string;
      note?: string;
    };

export interface CardDetail {
  id: string;
  rank: number;
  bank: string;
  name: string;
  cardNetwork: string | string[];
  availableTransitCards?: TransitCardType[];
  rewardType: string;
  rewardTypeNote: string;
  status2027: CardStatus2027;
  validPeriod: string;
  officialUrl: string;
  summary: string;
  annualFee: AnnualFeeInfo;
  requirements: string[];
  pitfalls: string[];
  baseRates: {
    domestic: BaseRateInfo | number;
    overseas: BaseRateInfo | number;
  };
  rules: CardRule[];
  tags: string[];
  cycleType?: CycleType;
  cycleNote?: string;
  registrations?: CardRegistrationItem[];
  planMode?: 'exclusive' | 'tier';
  availablePlans?: CardPlanOption[];
  tierLabel?: string;
  availableTiers?: CardTierOption[];
}

export interface Merchant {
  id: string;
  name: string;
  aliases: string[];
  categories: CategoryName[];
  supportedPayments: PaymentMethod[];
  excludedFromGeneralSpend: boolean;
  generalSpendNote: string;
  locationRestrictionNote?: string;
  isCustom?: boolean;
}

export type MatchType =
  | 'merchant'
  | 'category'
  | 'mobile_pay'
  | 'base_domestic'
  | 'base_overseas';

export interface MatchedRuleOption {
  ruleTitle: string;
  rate: number;
  maxRate: number;
  matchType: MatchType;
  recommendedPayments: string[];
  cap?: string;
  minSpend?: string;
  condition?: string;
  note?: string;
  planName?: string;
  cautionNote?: string;
  exclusions?: string[];
  cycleType?: CycleType;
  maxEligibleSpend?: number | null;
  maxRewardAmount?: number | null;
  minSpendAmount?: number | null;
  sharedCapGroup?: string;
  requiredNetworks?: string[];
  requiredTransitCards?: TransitCardType[];
  requiresRegistrationId?: string;
}

export interface SwitchPlanSuggestion {
  targetPlan: string;
  rate: number;
  maxRate: number;
  ruleTitle: string;
}

export interface UnregisteredPromoOption {
  regId: string;
  periodKey: string;
  regTitle: string;
  ruleTitle: string;
  rate: number;
  maxRate: number;
  recommendedPayments: string[];
}

export interface CardRecommendation {
  card: CardDetail;
  isOwned: boolean;
  bestRule: MatchedRuleOption | null;
  alternativeRules: MatchedRuleOption[];
  effectiveRate: number;
  effectiveMaxRate: number;
  switchPlanSuggestion?: SwitchPlanSuggestion;
  unregisteredPromos?: UnregisteredPromoOption[];
}

export interface RecommendationOutput {
  merchant: Merchant;
  isVirtualMerchant: boolean;
  spendContext: SpendContextMode;
  isOverseasContext: boolean;
  queryUsed: string;
  myCardsResults: CardRecommendation[];
  otherCardsResults: CardRecommendation[];
  allCardsResults: CardRecommendation[];
}
