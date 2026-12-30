import type {
  RegistrationCheckMap,
  SpendLedgerEntry,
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
