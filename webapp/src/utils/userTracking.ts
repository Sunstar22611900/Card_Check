import {
  STANDARD_PAYMENTS,
  type BankBillingDays,
  type CardDetail,
  type CardPlanOption,
  type CardRegistrationItem,
  type CardTierOption,
  type CardTierRulePatch,
  type MatchedRuleOption,
  type Merchant,
  type PaymentMethod,
  type RegistrationCheckMap,
  type RewardKind,
  type SpendLedgerEntry,
  type TransitCardType,
  type UserCardSetting,
  type UserCardSettings,
} from '../types/creditCard';

export const USER_CARD_SETTINGS_KEY = 'my_card_settings_2027';
export const USER_BANK_BILLING_DAYS_KEY = 'my_bank_billing_days_2027';
export const USER_REG_CHECKS_KEY = 'my_card_reg_checks_2027';
export const USER_SPEND_LEDGER_KEY = 'my_card_spend_ledger_2027';
export const USER_PREFERRED_PAYMENTS_KEY = 'my_preferred_payments_2027';

export const BASIC_PREFERRED_PAYMENTS: PaymentMethod[] = [
  '實體刷卡',
  '線上刷卡',
  'Apple Pay',
  'Google Pay',
  'LINE Pay',
  '悠遊卡',
];

export function loadPreferredPayments(): PaymentMethod[] {
  try {
    const raw = window.localStorage.getItem(USER_PREFERRED_PAYMENTS_KEY);
    if (!raw) return [...STANDARD_PAYMENTS];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...STANDARD_PAYMENTS];
    const allowed = new Set<string>(STANDARD_PAYMENTS);
    return parsed.filter(
      (pm): pm is PaymentMethod => typeof pm === 'string' && allowed.has(pm),
    );
  } catch {
    return [...STANDARD_PAYMENTS];
  }
}

export function savePreferredPayments(payments: PaymentMethod[]): void {
  try {
    window.localStorage.setItem(
      USER_PREFERRED_PAYMENTS_KEY,
      JSON.stringify(payments),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUserCardSettings(): UserCardSettings {
  try {
    const raw = window.localStorage.getItem(USER_CARD_SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as UserCardSettings) : {};
  } catch {
    return {};
  }
}

export function saveUserCardSettings(settings: UserCardSettings): void {
  try {
    window.localStorage.setItem(USER_CARD_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function deriveBankBillingDaysFromCardSettings(
  cards: Pick<CardDetail, 'id' | 'bank'>[],
  cardSettings: UserCardSettings,
  base: BankBillingDays = {},
): BankBillingDays {
  const result: BankBillingDays = {};
  for (const [bank, day] of Object.entries(base)) {
    if (typeof day === 'number' && Number.isFinite(day) && day >= 1 && day <= 31) {
      result[bank] = Math.round(day);
    }
  }
  for (const card of cards) {
    const legacyDay = cardSettings[card.id]?.billingDay;
    if (
      typeof legacyDay === 'number' &&
      Number.isFinite(legacyDay) &&
      legacyDay >= 1 &&
      legacyDay <= 31 &&
      !(card.bank in result)
    ) {
      result[card.bank] = Math.round(legacyDay);
    }
  }
  return result;
}

export function loadBankBillingDays(
  cards: Pick<CardDetail, 'id' | 'bank'>[],
  legacyCardSettings?: UserCardSettings,
): BankBillingDays {
  let stored: BankBillingDays = {};
  try {
    const raw = window.localStorage.getItem(USER_BANK_BILLING_DAYS_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const cleaned: BankBillingDays = {};
        for (const [bank, day] of Object.entries(parsed)) {
          if (typeof day === 'number' && Number.isFinite(day) && day >= 1 && day <= 31) {
            cleaned[bank] = Math.round(day);
          }
        }
        stored = cleaned;
      }
    }
  } catch {
    stored = {};
  }
  return deriveBankBillingDaysFromCardSettings(cards, legacyCardSettings || {}, stored);
}

export function saveBankBillingDays(map: BankBillingDays): void {
  try {
    window.localStorage.setItem(USER_BANK_BILLING_DAYS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getEffectiveBillingDay(
  card: Pick<CardDetail, 'id' | 'bank'>,
  bankBillingDays: BankBillingDays,
  cardSetting?: UserCardSetting,
): number | undefined {
  const fromBank = bankBillingDays[card.bank];
  if (typeof fromBank === 'number' && Number.isFinite(fromBank) && fromBank >= 1 && fromBank <= 31) {
    return Math.round(fromBank);
  }
  const fromCard = cardSetting?.billingDay;
  if (typeof fromCard === 'number' && Number.isFinite(fromCard) && fromCard >= 1 && fromCard <= 31) {
    return Math.round(fromCard);
  }
  return undefined;
}

export function loadRegistrationChecks(): RegistrationCheckMap {
  try {
    const raw = window.localStorage.getItem(USER_REG_CHECKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as RegistrationCheckMap) : {};
  } catch {
    return {};
  }
}

export function saveRegistrationChecks(checks: RegistrationCheckMap): void {
  try {
    window.localStorage.setItem(USER_REG_CHECKS_KEY, JSON.stringify(checks));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSpendLedger(): SpendLedgerEntry[] {
  try {
    const raw = window.localStorage.getItem(USER_SPEND_LEDGER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SpendLedgerEntry =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.cardId === 'string' &&
        typeof item.capGroupKey === 'string' &&
        typeof item.cycleKey === 'string' &&
        typeof item.amount === 'number' &&
        Number.isFinite(item.amount),
    );
  } catch {
    return [];
  }
}

export function saveSpendLedger(entries: SpendLedgerEntry[]): void {
  try {
    window.localStorage.setItem(USER_SPEND_LEDGER_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function sumCycleSpend(
  entries: SpendLedgerEntry[],
  cardId: string,
  capGroupKey: string,
  cycleKey: string,
): number {
  let total = 0;
  for (const item of entries) {
    if (
      item.cardId === cardId &&
      item.capGroupKey === capGroupKey &&
      item.cycleKey === cycleKey
    ) {
      total += item.amount;
    }
  }
  return total;
}

export function sumAllCycleSpendForCard(
  entries: SpendLedgerEntry[],
  cardId: string,
  cycleKey: string,
): number {
  let total = 0;
  for (const item of entries) {
    if (item.cardId === cardId && item.cycleKey === cycleKey) {
      total += item.amount;
    }
  }
  return total;
}

export function getCardNetworks(card: CardDetail): string[] {
  if (Array.isArray(card.cardNetwork)) {
    return card.cardNetwork.filter((n) => typeof n === 'string' && n.trim().length > 0);
  }
  if (typeof card.cardNetwork === 'string' && card.cardNetwork.trim()) {
    return [card.cardNetwork.trim()];
  }
  return [];
}

export function getCardTransitOptions(card: CardDetail): TransitCardType[] {
  if (Array.isArray(card.availableTransitCards) && card.availableTransitCards.length > 0) {
    return card.availableTransitCards;
  }
  return ['無交通卡'];
}

export function getEffectiveNetwork(
  card: CardDetail,
  setting?: UserCardSetting,
): string | undefined {
  const nets = getCardNetworks(card);
  if (setting?.selectedNetwork && nets.includes(setting.selectedNetwork)) {
    return setting.selectedNetwork;
  }
  if (nets.length === 1) {
    return nets[0];
  }
  return undefined;
}

export function getEffectiveTransitCard(
  card: CardDetail,
  setting?: UserCardSetting,
): TransitCardType | undefined {
  const opts = getCardTransitOptions(card);
  if (setting?.selectedTransitCard && opts.includes(setting.selectedTransitCard)) {
    return setting.selectedTransitCard;
  }
  if (opts.length === 1) {
    return opts[0];
  }
  return undefined;
}

export function matchesCardVariant(
  req: { requiredNetworks?: string[]; requiredTransitCards?: TransitCardType[] },
  card: CardDetail,
  setting?: UserCardSetting,
): boolean {
  if (Array.isArray(req.requiredNetworks) && req.requiredNetworks.length > 0) {
    const net = getEffectiveNetwork(card, setting);
    if (net && !req.requiredNetworks.includes(net)) {
      return false;
    }
  }

  if (Array.isArray(req.requiredTransitCards) && req.requiredTransitCards.length > 0) {
    const transit = getEffectiveTransitCard(card, setting);
    if (transit && !req.requiredTransitCards.includes(transit)) {
      return false;
    }
  }

  return true;
}

export function getEligibleRegistrations(
  card: CardDetail,
  setting?: UserCardSetting,
): CardRegistrationItem[] {
  const list = card.registrations ?? [];
  return list.filter((item) => matchesCardVariant(item, card, setting));
}

export function getCardPlanOptions(card: CardDetail): CardPlanOption[] {
  return Array.isArray(card.availablePlans) ? card.availablePlans : [];
}

export function getCardTierOptions(card: CardDetail): CardTierOption[] {
  return Array.isArray(card.availableTiers) ? card.availableTiers : [];
}

export function getEffectiveTier(
  card: CardDetail,
  setting?: UserCardSetting,
): CardTierOption | undefined {
  const tiers = getCardTierOptions(card);
  if (tiers.length === 0) return undefined;
  if (setting?.selectedTier) {
    const matched = tiers.find((t) => t.name === setting.selectedTier);
    if (matched) return matched;
  }
  return tiers.find((t) => t.isDefault) ?? tiers[0];
}

export function matchesTierPatch(
  ruleTitle: string,
  sharedCapGroup: string | undefined,
  patch: CardTierRulePatch,
): boolean {
  if (patch.matchSharedCapGroup && sharedCapGroup === patch.matchSharedCapGroup) {
    return true;
  }
  if (patch.matchTitleIncludes && ruleTitle.includes(patch.matchTitleIncludes)) {
    return true;
  }
  return false;
}

export function classifyRewardKind(card: CardDetail): {
  kind: RewardKind;
  shortLabel: string;
  badgeText: string;
} {
  const typeText = card.rewardType || '';
  const noteText = card.rewardTypeNote || '';
  if (/蝦幣|好多金|OPENPOINT|街口幣|mo幣|哩程|旅遊積分|紅利點數|歸零/i.test(typeText)) {
    return {
      kind: 'restricted',
      shortLabel: '限通路/限期點數',
      badgeText: '🎫 限通路/點數',
    };
  }
  if (/現金回饋/.test(typeText)) {
    if (/未折抵完畢.*歸零|限折抵次期/.test(noteText)) {
      return {
        kind: 'restricted',
        shortLabel: '限次期折抵(會歸零)',
        badgeText: '🎫 次期折抵(會歸零)',
      };
    }
    return {
      kind: 'cash',
      shortLabel: '現金折帳單',
      badgeText: '💵 現金',
    };
  }
  return {
    kind: 'flexible_points',
    shortLabel: '通用點數',
    badgeText: '⭐ 通用點數',
  };
}

export function buildAntiPitfallOneLiner(
  card: CardDetail,
  bestRule: MatchedRuleOption | null,
  merchant?: Merchant | null,
): string | null {
  if (
    merchant?.locationRestrictionNote &&
    (!bestRule || bestRule.recommendedPayments.some((pm) => pm === '實體刷卡' || pm === 'Apple Pay' || pm === 'Google Pay' || pm === '悠遊卡'))
  ) {
    return '多數銀行只認獨立街邊店，百貨／賣場／車站內分店常拿不到加碼';
  }

  if (bestRule?.exclusions && bestRule.exclusions.length > 0) {
    return `注意不適用：${bestRule.exclusions.slice(0, 2).join('、')}`;
  }

  if (bestRule?.cautionNote) {
    return bestRule.cautionNote.replace(/。$/, '');
  }

  const pitfalls = card.pitfalls || [];
  const priorityMatchers = [
    /分期/,
    /歐盟|歐洲/,
    /第三方支付|LINE Pay|街口/,
    /歸零|到期|效期/,
    /超商|全聯|小額/,
  ];

  for (const regex of priorityMatchers) {
    const found = pitfalls.find((p) => regex.test(p));
    if (found) {
      const cleaned = found.replace(/\*\*/g, '').split(/[；。]/)[0].trim();
      return cleaned.length > 44 ? `${cleaned.slice(0, 42)}…` : cleaned;
    }
  }

  if (pitfalls.length > 0) {
    const first = pitfalls[0].replace(/\*\*/g, '').split(/[；。]/)[0].trim();
    return first.length > 44 ? `${first.slice(0, 42)}…` : first;
  }

  return null;
}
