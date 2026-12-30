import type { CardDetail } from '../types/creditCard';

export type ExpiryStatus = 'expired' | 'expiring_soon' | 'active' | 'unknown';

export interface ExpiryStatusInfo {
  status: ExpiryStatus;
  endDate: Date | null;
  endDateFormatted: string | null;
  daysRemaining: number | null;
  daysExpired: number | null;
  badgeText: string;
}

export interface CardsExpirySummary {
  total: number;
  confirmed2027Count: number;
  pending2027Count: number;
  expiredCount: number;
  expiringSoonCount: number;
  activeCount: number;
  unknownCount: number;
}

function buildValidDate(year: number, month: number, day: number): Date | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatDateYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

export function parseValidPeriodEndDate(validPeriod: string | undefined): Date | null {
  if (!validPeriod || typeof validPeriod !== 'string') return null;

  const fullDateMatches: Date[] = [];

  // Match YYYY/MM/DD, YYYY-MM-DD, YYYY.MM.DD
  const slashDashRegex = /(\d{4})[./-](\d{1,2})[./-](\d{1,2})/g;
  for (const match of validPeriod.matchAll(slashDashRegex)) {
    const parsed = buildValidDate(Number(match[1]), Number(match[2]), Number(match[3]));
    if (parsed) fullDateMatches.push(parsed);
  }

  // Match YYYY年M月D日
  const zhFullRegex = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g;
  for (const match of validPeriod.matchAll(zhFullRegex)) {
    const parsed = buildValidDate(Number(match[1]), Number(match[2]), Number(match[3]));
    if (parsed) fullDateMatches.push(parsed);
  }

  if (fullDateMatches.length > 0) {
    return fullDateMatches[fullDateMatches.length - 1];
  }

  // Fallback: YYYY/MM, YYYY-MM, or YYYY年M月 -> last day of month
  const ymMatches: Date[] = [];
  const ymRegex = /(\d{4})(?:[./-](\d{1,2})(?![./-]\d)|\s*年\s*(\d{1,2})\s*月(?!\s*\d))/g;
  for (const match of validPeriod.matchAll(ymRegex)) {
    const year = Number(match[1]);
    const month = Number(match[2] || match[3]);
    if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12) {
      ymMatches.push(new Date(year, month, 0));
    }
  }
  if (ymMatches.length > 0) {
    return ymMatches[ymMatches.length - 1];
  }

  // Fallback: YYYYH1 / YYYY上半年 / YYYYH2 / YYYY下半年
  const halfYearRegex = /(\d{4})\s*(?:([Hh])([12])|(上半年)|(下半年))/g;
  const halfMatches: Date[] = [];
  for (const match of validPeriod.matchAll(halfYearRegex)) {
    const year = Number(match[1]);
    const isH1 = match[3] === '1' || Boolean(match[4]);
    halfMatches.push(new Date(year, isH1 ? 5 : 11, isH1 ? 30 : 31));
  }
  if (halfMatches.length > 0) {
    return halfMatches[halfMatches.length - 1];
  }

  return null;
}

export function getCardExpiryStatus(
  validPeriod: string | undefined,
  referenceDate: Date = new Date(),
): ExpiryStatusInfo {
  const endDate = parseValidPeriodEndDate(validPeriod);
  if (!endDate) {
    return {
      status: 'unknown',
      endDate: null,
      endDateFormatted: null,
      daysRemaining: null,
      daysExpired: null,
      badgeText: '期限未明確標示',
    };
  }

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const endMidnight = new Date(
    endDate.getFullYear(),
    endDate.getMonth(),
    endDate.getDate(),
  );

  const msPerDay = 24 * 60 * 60 * 1000;
  const diffDays = Math.round((endMidnight.getTime() - todayMidnight.getTime()) / msPerDay);
  const endDateFormatted = formatDateYMD(endMidnight);

  if (diffDays < 0) {
    const daysExpired = Math.abs(diffDays);
    return {
      status: 'expired',
      endDate: endMidnight,
      endDateFormatted,
      daysRemaining: diffDays,
      daysExpired,
      badgeText: '⚠️ 優惠已過期，請核對最新公告',
    };
  }

  if (diffDays <= 30) {
    return {
      status: 'expiring_soon',
      endDate: endMidnight,
      endDateFormatted,
      daysRemaining: diffDays,
      daysExpired: null,
      badgeText: diffDays === 0 ? '⏳ 今日到期' : `⏳ 剩 ${diffDays} 天到期`,
    };
  }

  return {
    status: 'active',
    endDate: endMidnight,
    endDateFormatted,
    daysRemaining: diffDays,
    daysExpired: null,
    badgeText: '有效期間內',
  };
}

export function summarizeCardsExpiry(
  cards: CardDetail[],
  referenceDate: Date = new Date(),
): CardsExpirySummary {
  let confirmed2027Count = 0;
  let pending2027Count = 0;
  let expiredCount = 0;
  let expiringSoonCount = 0;
  let activeCount = 0;
  let unknownCount = 0;

  for (const card of cards) {
    if (card.status2027 === 'confirmed_2027') {
      confirmed2027Count += 1;
    } else {
      pending2027Count += 1;
    }

    const expiry = getCardExpiryStatus(card.validPeriod, referenceDate);
    if (expiry.status === 'expired') expiredCount += 1;
    else if (expiry.status === 'expiring_soon') expiringSoonCount += 1;
    else if (expiry.status === 'active') activeCount += 1;
    else unknownCount += 1;
  }

  return {
    total: cards.length,
    confirmed2027Count,
    pending2027Count,
    expiredCount,
    expiringSoonCount,
    activeCount,
    unknownCount,
  };
}
