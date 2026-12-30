import {
  STANDARD_PAYMENTS,
  type BankBillingDays,
  type Merchant,
  type PaymentMethod,
  type RegistrationCheckMap,
  type SpendLedgerEntry,
  type UserCardSettings,
} from '../types/creditCard';

export interface UserBackupPayload {
  version: 1;
  exportedAt: string;
  myCardIds: string[];
  cardSettings: UserCardSettings;
  bankBillingDays?: BankBillingDays;
  regChecks: RegistrationCheckMap;
  spendLedger: SpendLedgerEntry[];
  customMerchants: Merchant[];
  preferredPayments?: PaymentMethod[];
}

export type BackupParseResult =
  | { ok: true; payload: UserBackupPayload }
  | { ok: false; error: string };

const SYNC_HASH_PREFIX = '#sync=';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(code: string): Uint8Array {
  const padded = code.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const normalized = padded + '='.repeat(padLen);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function validateBackupPayload(raw: unknown): BackupParseResult {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: '備份內容格式錯誤（非有效 JSON 物件）。' };
  }

  const obj = raw as Record<string, unknown>;
  const myCardIds = Array.isArray(obj.myCardIds)
    ? obj.myCardIds.filter((id): id is string => typeof id === 'string')
    : [];

  const cardSettings =
    obj.cardSettings && typeof obj.cardSettings === 'object' && !Array.isArray(obj.cardSettings)
      ? (obj.cardSettings as UserCardSettings)
      : {};

  const regChecks =
    obj.regChecks && typeof obj.regChecks === 'object' && !Array.isArray(obj.regChecks)
      ? (obj.regChecks as RegistrationCheckMap)
      : {};

  const spendLedger = Array.isArray(obj.spendLedger)
    ? obj.spendLedger.filter(
        (item): item is SpendLedgerEntry =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as SpendLedgerEntry).id === 'string' &&
          typeof (item as SpendLedgerEntry).cardId === 'string' &&
          typeof (item as SpendLedgerEntry).capGroupKey === 'string' &&
          typeof (item as SpendLedgerEntry).cycleKey === 'string' &&
          typeof (item as SpendLedgerEntry).amount === 'number',
      )
    : [];

  const customMerchants = Array.isArray(obj.customMerchants)
    ? obj.customMerchants
        .filter(
          (m): m is Merchant =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof (m as Merchant).id === 'string' &&
            typeof (m as Merchant).name === 'string' &&
            Array.isArray((m as Merchant).categories) &&
            Array.isArray((m as Merchant).supportedPayments),
        )
        .map((m) => ({
          ...m,
          aliases: Array.isArray(m.aliases) ? m.aliases : [],
          excludedFromGeneralSpend: Boolean(m.excludedFromGeneralSpend),
          generalSpendNote: typeof m.generalSpendNote === 'string' ? m.generalSpendNote : '',
          isCustom: true,
        }))
    : [];

  const allowedPayments = new Set<string>(STANDARD_PAYMENTS);
  const preferredPayments = Array.isArray(obj.preferredPayments)
    ? obj.preferredPayments.filter(
        (pm): pm is PaymentMethod => typeof pm === 'string' && allowedPayments.has(pm),
      )
    : undefined;

  let bankBillingDays: BankBillingDays | undefined;
  if (
    obj.bankBillingDays &&
    typeof obj.bankBillingDays === 'object' &&
    !Array.isArray(obj.bankBillingDays)
  ) {
    const parsedBankDays: BankBillingDays = {};
    for (const [bank, val] of Object.entries(obj.bankBillingDays)) {
      if (typeof val === 'number' && Number.isFinite(val) && val >= 1 && val <= 31) {
        parsedBankDays[bank] = Math.round(val);
      }
    }
    bankBillingDays = parsedBankDays;
  }

  if (
    myCardIds.length === 0 &&
    Object.keys(cardSettings).length === 0 &&
    (!bankBillingDays || Object.keys(bankBillingDays).length === 0) &&
    Object.keys(regChecks).length === 0 &&
    spendLedger.length === 0 &&
    customMerchants.length === 0 &&
    preferredPayments === undefined
  ) {
    return {
      ok: false,
      error: '這份備份中沒有任何卡包、設定、速記或自訂地點資料。',
    };
  }

  return {
    ok: true,
    payload: {
      version: 1,
      exportedAt:
        typeof obj.exportedAt === 'string'
          ? obj.exportedAt
          : new Date().toISOString(),
      myCardIds,
      cardSettings,
      ...(bankBillingDays ? { bankBillingDays } : {}),
      regChecks,
      spendLedger,
      customMerchants,
      ...(preferredPayments !== undefined ? { preferredPayments } : {}),
    },
  };
}

export function encodeBackupToCode(payload: UserBackupPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeBackupFromCode(input: string): BackupParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: '請貼上同步連結或同步代碼。' };
  }

  let code = trimmed;
  const hashIdx = trimmed.indexOf(SYNC_HASH_PREFIX);
  if (hashIdx !== -1) {
    code = trimmed.slice(hashIdx + SYNC_HASH_PREFIX.length).trim();
  }

  try {
    const bytes = base64UrlToBytes(code);
    const jsonText = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(jsonText);
    return validateBackupPayload(parsed);
  } catch {
    return {
      ok: false,
      error: '無法解析這組同步代碼或連結，請確認是否完整複製（沒有遺漏字元）。',
    };
  }
}

export function buildSyncUrl(payload: UserBackupPayload): string {
  const code = encodeBackupToCode(payload);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${SYNC_HASH_PREFIX}${code}`;
}

export function extractSyncCodeFromHash(): string | null {
  const hash = window.location.hash || '';
  if (!hash.startsWith(SYNC_HASH_PREFIX)) return null;
  const code = hash.slice(SYNC_HASH_PREFIX.length).trim();
  return code || null;
}

export function clearSyncHashFromUrl(): void {
  if (window.location.hash.startsWith(SYNC_HASH_PREFIX)) {
    const cleanUrl = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', cleanUrl);
  }
}

export function downloadBackupJson(payload: UserBackupPayload): void {
  const datePart = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `card-check-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseBackupJsonFile(file: File): Promise<BackupParseResult> {
  try {
    const text = await file.text();
    const parsed: unknown = JSON.parse(text);
    return validateBackupPayload(parsed);
  } catch {
    return { ok: false, error: '無法讀取 JSON 檔案，請確認是從本工具匯出的備份檔。' };
  }
}

export function mergeUserBackups(
  current: UserBackupPayload,
  incoming: UserBackupPayload,
): UserBackupPayload {
  const mergedCardIds = Array.from(
    new Set([...current.myCardIds, ...incoming.myCardIds]),
  );

  const mergedCardSettings: UserCardSettings = { ...current.cardSettings };
  for (const [cardId, incSetting] of Object.entries(incoming.cardSettings)) {
    mergedCardSettings[cardId] = {
      ...(mergedCardSettings[cardId] || {}),
      ...incSetting,
    };
  }

  const mergedRegChecks: RegistrationCheckMap = { ...current.regChecks };
  for (const [key, val] of Object.entries(incoming.regChecks)) {
    if (val) {
      mergedRegChecks[key] = true;
    }
  }

  const ledgerById = new Map<string, SpendLedgerEntry>();
  for (const item of [...current.spendLedger, ...incoming.spendLedger]) {
    ledgerById.set(item.id, item);
  }
  const mergedLedger = Array.from(ledgerById.values()).sort((a, b) =>
    b.dateISO.localeCompare(a.dateISO),
  );

  const merchantMap = new Map<string, Merchant>();
  for (const m of [...current.customMerchants, ...incoming.customMerchants]) {
    const key = m.id || m.name;
    if (!merchantMap.has(key)) {
      merchantMap.set(key, m);
    }
  }

  const mergedPreferred =
    current.preferredPayments && incoming.preferredPayments
      ? Array.from(
          new Set([...current.preferredPayments, ...incoming.preferredPayments]),
        )
      : incoming.preferredPayments ?? current.preferredPayments;

  const mergedBankBillingDays =
    current.bankBillingDays || incoming.bankBillingDays
      ? { ...(current.bankBillingDays || {}), ...(incoming.bankBillingDays || {}) }
      : undefined;

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    myCardIds: mergedCardIds,
    cardSettings: mergedCardSettings,
    ...(mergedBankBillingDays ? { bankBillingDays: mergedBankBillingDays } : {}),
    regChecks: mergedRegChecks,
    spendLedger: mergedLedger,
    customMerchants: Array.from(merchantMap.values()),
    ...(mergedPreferred !== undefined ? { preferredPayments: mergedPreferred } : {}),
  };
}
