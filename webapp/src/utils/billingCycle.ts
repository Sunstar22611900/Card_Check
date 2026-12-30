import type {
  CardRegistrationItem,
  CycleType,
  RegistrationFrequency,
} from '../types/creditCard';

// 中華民國 115 年底與 116 年（2027）行政院人事行政總處公告國定假日暨連假（全年無補班日）
const TAIWAN_PUBLIC_HOLIDAYS = new Set<string>([
  '2026-12-25', // 行憲紀念日
  '2027-01-01', // 元旦
  '2027-02-04', // 春節連假（小年夜）
  '2027-02-05', // 除夕
  '2027-02-06', // 春節初一
  '2027-02-07', // 春節初二
  '2027-02-08', // 春節初三
  '2027-02-09', // 春節補假
  '2027-02-10', // 春節補假
  '2027-02-28', // 和平紀念日
  '2027-03-01', // 和平紀念日補假
  '2027-04-04', // 兒童節
  '2027-04-05', // 清明節
  '2027-04-06', // 兒童清明補假
  '2027-04-30', // 勞動節補假
  '2027-05-01', // 勞動節
  '2027-06-09', // 端午節
  '2027-09-15', // 中秋節
  '2027-09-28', // 教師節
  '2027-10-10', // 國慶日
  '2027-10-11', // 國慶日補假
  '2027-10-25', // 台灣光復節
  '2027-12-24', // 行憲紀念日連假
  '2027-12-25', // 行憲紀念日
  '2027-12-31', // 2028跨年調整/元旦連假
  '2028-01-01', // 元旦
]);

const HOLIDAY_NAMES: Record<string, string> = {
  '2026-12-25': '行憲紀念日',
  '2027-01-01': '元旦',
  '2027-02-04': '農曆春節連假',
  '2027-02-05': '除夕',
  '2027-02-06': '春節',
  '2027-02-07': '春節',
  '2027-02-08': '春節',
  '2027-02-09': '春節補假',
  '2027-02-10': '春節補假',
  '2027-02-28': '和平紀念日',
  '2027-03-01': '和平紀念日補假',
  '2027-04-04': '兒童節',
  '2027-04-05': '清明節',
  '2027-04-06': '兒童／清明連假',
  '2027-04-30': '勞動節補假',
  '2027-05-01': '勞動節',
  '2027-06-09': '端午節',
  '2027-09-15': '中秋節',
  '2027-09-28': '教師節',
  '2027-10-10': '國慶日',
  '2027-10-11': '國慶補假',
  '2027-10-25': '台灣光復節',
  '2027-12-24': '行憲紀念日連假',
  '2027-12-25': '行憲紀念日',
  '2027-12-31': '跨年連假',
};

export function toDateOnly(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateSlash(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

export function formatMonthDay(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export function isTaiwanHolidayOrWeekend(date: Date): boolean {
  const day = date.getDay();
  if (day === 0 || day === 6) return true;
  return TAIWAN_PUBLIC_HOLIDAYS.has(formatDateISO(date));
}

export function describeNonBusinessReason(date: Date): string | null {
  const iso = formatDateISO(date);
  if (HOLIDAY_NAMES[iso]) return HOLIDAY_NAMES[iso];
  if (TAIWAN_PUBLIC_HOLIDAYS.has(iso)) return '國定假日';
  const day = date.getDay();
  if (day === 6) return '週六';
  if (day === 0) return '週日';
  return null;
}

export function shiftBackToBusinessDay(date: Date): Date {
  const cursor = toDateOnly(date);
  while (isTaiwanHolidayOrWeekend(cursor)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  return cursor;
}

export function subtractBusinessDays(date: Date, businessDays: number): Date {
  const cursor = toDateOnly(date);
  let remaining = businessDays;
  while (remaining > 0) {
    cursor.setDate(cursor.getDate() - 1);
    if (!isTaiwanHolidayOrWeekend(cursor)) {
      remaining -= 1;
    }
  }
  return cursor;
}

function clampBillingDate(year: number, monthIndex0: number, billingDay: number): Date {
  const lastDayOfMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  return new Date(year, monthIndex0, Math.min(billingDay, lastDayOfMonth));
}

export interface BillingCycleWindow {
  billingDay: number;
  startDate: Date;
  nominalClosingDate: Date;
  adjustedClosingDate: Date;
  safeLastSpendDate: Date;
  nextCycleStartDate: Date;
  nextNominalClosingDate: Date;
  currentCycleKey: string;
  nextCycleKey: string;
  isHolidayAdjusted: boolean;
  holidayReason: string | null;
  isInPostingBufferZone: boolean;
  daysUntilSafeDeadline: number;
  periodLabel: string;
  nextPeriodLabel: string;
  warningMessage: string | null;
}

export function computeBillingCycleWindow(
  billingDay: number,
  referenceDate: Date = new Date(),
): BillingCycleWindow {
  const today = toDateOnly(referenceDate);
  const clampedDay = Math.max(1, Math.min(31, Math.round(billingDay)));

  const thisMonthClose = clampBillingDate(today.getFullYear(), today.getMonth(), clampedDay);
  let prevClose: Date;
  let nominalClosingDate: Date;
  let nextNominalClosingDate: Date;

  if (today.getTime() <= thisMonthClose.getTime()) {
    nominalClosingDate = thisMonthClose;
    prevClose = clampBillingDate(today.getFullYear(), today.getMonth() - 1, clampedDay);
    nextNominalClosingDate = clampBillingDate(
      today.getFullYear(),
      today.getMonth() + 1,
      clampedDay,
    );
  } else {
    prevClose = thisMonthClose;
    nominalClosingDate = clampBillingDate(
      today.getFullYear(),
      today.getMonth() + 1,
      clampedDay,
    );
    nextNominalClosingDate = clampBillingDate(
      today.getFullYear(),
      today.getMonth() + 2,
      clampedDay,
    );
  }

  const startDate = new Date(prevClose.getTime());
  startDate.setDate(startDate.getDate() + 1);

  const nextCycleStartDate = new Date(nominalClosingDate.getTime());
  nextCycleStartDate.setDate(nextCycleStartDate.getDate() + 1);

  const holidayReason = describeNonBusinessReason(nominalClosingDate);
  const adjustedClosingDate = shiftBackToBusinessDay(nominalClosingDate);
  const isHolidayAdjusted =
    adjustedClosingDate.getTime() !== nominalClosingDate.getTime();

  // 考量銀行一般國內入帳需 1~3 個工作天，至少提前 1 個營業日刷卡較保險
  const safeLastSpendDate = subtractBusinessDays(adjustedClosingDate, 1);

  const isInPostingBufferZone =
    today.getTime() > safeLastSpendDate.getTime() &&
    today.getTime() <= nominalClosingDate.getTime();

  const daysUntilSafeDeadline = Math.round(
    (safeLastSpendDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000),
  );

  let warningMessage: string | null = null;
  if (isInPostingBufferZone) {
    warningMessage = isHolidayAdjusted
      ? `結帳日 ${formatMonthDay(nominalClosingDate)} 遇${holidayReason || '假日'}（部分銀行提前至 ${formatMonthDay(adjustedClosingDate)} 結帳），加上請款入帳需 1～3 個工作天，建議最後安全刷卡日為 ${formatMonthDay(safeLastSpendDate)}；今天刷卡很可能會入帳到下一期！`
      : `接近結帳日 ${formatMonthDay(nominalClosingDate)}（建議安全刷卡日為 ${formatMonthDay(safeLastSpendDate)} 前），因請款入帳通常需 1～3 個工作天，今天消費可能會計入下一期帳單。`;
  } else if (isHolidayAdjusted) {
    warningMessage = `本期結帳日 ${formatMonthDay(nominalClosingDate)} 適逢${holidayReason || '週末假日'}，部分銀行將提前於假日前營業日 ${formatMonthDay(adjustedClosingDate)} 結帳；考量入帳時間，建議於 ${formatMonthDay(safeLastSpendDate)} 前刷完較保險。`;
  }

  return {
    billingDay: clampedDay,
    startDate,
    nominalClosingDate,
    adjustedClosingDate,
    safeLastSpendDate,
    nextCycleStartDate,
    nextNominalClosingDate,
    currentCycleKey: `bill_${formatDateISO(nominalClosingDate)}`,
    nextCycleKey: `bill_${formatDateISO(nextNominalClosingDate)}`,
    isHolidayAdjusted,
    holidayReason,
    isInPostingBufferZone,
    daysUntilSafeDeadline,
    periodLabel: `${formatMonthDay(startDate)}～${formatMonthDay(nominalClosingDate)}`,
    nextPeriodLabel: `${formatMonthDay(nextCycleStartDate)}～${formatMonthDay(nextNominalClosingDate)}`,
    warningMessage,
  };
}

export interface CycleDescriptor {
  cycleType: CycleType;
  cycleKey: string;
  nextCycleKey: string | null;
  cycleLabel: string;
  periodText: string;
  needsBillingDay: boolean;
  billingWindow: BillingCycleWindow | null;
}

export function getCycleDescriptor(
  cycleType: CycleType | undefined,
  billingDay: number | undefined,
  referenceDate: Date = new Date(),
): CycleDescriptor {
  const effectiveType: CycleType = cycleType ?? 'calendar_month';
  const today = toDateOnly(referenceDate);

  if (effectiveType === 'billing_cycle') {
    if (typeof billingDay === 'number' && billingDay >= 1 && billingDay <= 31) {
      const win = computeBillingCycleWindow(billingDay, today);
      return {
        cycleType: 'billing_cycle',
        cycleKey: win.currentCycleKey,
        nextCycleKey: win.nextCycleKey,
        cycleLabel: `每月 ${win.billingDay} 日結帳（帳單週期）`,
        periodText: `本期 ${win.periodLabel}｜建議安全刷卡日 ${formatMonthDay(win.safeLastSpendDate)} 前`,
        needsBillingDay: false,
        billingWindow: win,
      };
    }

    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    return {
      cycleType: 'billing_cycle',
      cycleKey: `cal_${y}-${m}`,
      nextCycleKey: null,
      cycleLabel: '帳單週期（尚未設定結帳日，暫以當月累計）',
      periodText: `${y}/${m} 暫計（建議至卡包設定每月結帳日）`,
      needsBillingDay: true,
      billingWindow: null,
    };
  }

  if (effectiveType === 'calendar_month') {
    const y = today.getFullYear();
    const mNum = today.getMonth() + 1;
    const m = String(mNum).padStart(2, '0');
    const lastDay = new Date(y, mNum, 0).getDate();
    return {
      cycleType: 'calendar_month',
      cycleKey: `cal_${y}-${m}`,
      nextCycleKey: null,
      cycleLabel: '每月（日曆月 1 日～月底）',
      periodText: `${y}/${m}/01～${y}/${m}/${String(lastDay).padStart(2, '0')}`,
      needsBillingDay: false,
      billingWindow: null,
    };
  }

  if (effectiveType === 'campaign') {
    const q = Math.floor(today.getMonth() / 3) + 1;
    return {
      cycleType: 'campaign',
      cycleKey: `camp_${today.getFullYear()}Q${q}`,
      nextCycleKey: null,
      cycleLabel: '活動檔期／季度累計',
      periodText: `${today.getFullYear()} Q${q} 活動檔期`,
      needsBillingDay: false,
      billingWindow: null,
    };
  }

  if (effectiveType === 'daily') {
    return {
      cycleType: 'daily',
      cycleKey: `day_${formatDateISO(today)}`,
      nextCycleKey: null,
      cycleLabel: '每日計算',
      periodText: formatDateSlash(today),
      needsBillingDay: false,
      billingWindow: null,
    };
  }

  return {
    cycleType: 'unlimited',
    cycleKey: 'unlimited',
    nextCycleKey: null,
    cycleLabel: '無上限／無特定週期限制',
    periodText: '不限週期',
    needsBillingDay: false,
    billingWindow: null,
  };
}

export function getRegistrationPeriodKey(
  cardId: string,
  item: CardRegistrationItem,
  referenceDate: Date = new Date(),
): string {
  const today = toDateOnly(referenceDate);
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  const q = Math.floor(today.getMonth() / 3) + 1;

  switch (item.frequency) {
    case 'daily_switch':
      return `reg_${cardId}_${item.id}_${y}-${m}-${d}`;
    case 'monthly':
      return `reg_${cardId}_${item.id}_${y}-${m}`;
    case 'quarterly':
      return `reg_${cardId}_${item.id}_${y}-Q${q}`;
    case 'once':
    case 'campaign':
    default:
      return `reg_${cardId}_${item.id}_active`;
  }
}

export function formatFrequencyLabel(freq: RegistrationFrequency): string {
  switch (freq) {
    case 'daily_switch':
      return '每日消費前切換';
    case 'monthly':
      return '每月須確認/領券';
    case 'quarterly':
      return '每季/檔期登錄';
    case 'campaign':
      return '活動期間登錄';
    case 'once':
    default:
      return '一次設定/綁定';
  }
}
