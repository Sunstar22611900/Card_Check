import type {
  CardDetail,
  CardPlanOption,
  CardRegistrationItem,
  CardTierOption,
  CardTierRulePatch,
  RegistrationCheckMap,
  SpendLedgerEntry,
  TransitCardType,
  UserCardSetting,
  UserCardSettings,
} from '../types/creditCard';

export const USER_CARD_SETTINGS_KEY = 'my_card_settings_2027';
export const USER_REG_CHECKS_KEY = 'my_card_reg_checks_2027';
export const USER_SPEND_LEDGER_KEY = 'my_card_spend_ledger_2027';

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
