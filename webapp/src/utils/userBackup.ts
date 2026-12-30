import {
  STANDARD_PAYMENTS,
  type BankBillingDays,
  type Merchant,
  type PaymentMethod,
  type RegistrationCheckMap,
  type SpendLedgerEntry,
  type TransitCardType,
  type UserCardSetting,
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
const COMPACT_V2_PREFIX = 'c2.';
const DEFLATE_V2_PREFIX = 'z2.';
const TRANSIT_LIST = ['無交通卡', '悠遊卡', '一卡通', 'icash 2.0'] as const satisfies readonly TransitCardType[];

interface CompactCardSetting {
  n?: string;
  t?: number | string;
  p?: string;
  r?: string;
  b?: number;
}

type CompactSpendTuple = [
  string,
  string,
  string,
  number,
  string,
  string,
  string?,
];

interface CompactBackupPayloadV2 {
  v: 2;
  c?: string[];
  s?: Record<string, CompactCardSetting>;
  b?: BankBillingDays;
  g?: string[];
  l?: CompactSpendTuple[];
  m?: Merchant[];
  p?: number;
}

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

function extractCodePart(input: string): string {
  const trimmed = input.trim();
  const hashIdx = trimmed.indexOf(SYNC_HASH_PREFIX);
  if (hashIdx !== -1) {
    return trimmed.slice(hashIdx + SYNC_HASH_PREFIX.length).trim();
  }
  return trimmed;
}

async function deflateRawBytes(input: Uint8Array): Promise<Uint8Array | null> {
  try {
    if (typeof CompressionStream === 'undefined') return null;
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    const stream = new Blob([copy])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function inflateRawBytes(input: Uint8Array): Promise<Uint8Array | null> {
  try {
    if (typeof DecompressionStream === 'undefined') return null;
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    const stream = new Blob([copy])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function compactBackupPayload(payload: UserBackupPayload): CompactBackupPayloadV2 {
  const out: CompactBackupPayloadV2 = { v: 2 };

  if (payload.myCardIds.length > 0) {
    out.c = payload.myCardIds;
  }

  const compactSettings: Record<string, CompactCardSetting> = {};
  for (const [cardId, setting] of Object.entries(payload.cardSettings)) {
    const compact: CompactCardSetting = {};
    if (setting.selectedNetwork) compact.n = setting.selectedNetwork;
    if (setting.selectedTransitCard) {
      const idx = (TRANSIT_LIST as readonly string[]).indexOf(
        setting.selectedTransitCard,
      );
      compact.t = idx >= 0 ? idx : setting.selectedTransitCard;
    }
    if (setting.selectedPlan) compact.p = setting.selectedPlan;
    if (setting.selectedTier) compact.r = setting.selectedTier;
    if (typeof setting.billingDay === 'number') compact.b = setting.billingDay;
    if (Object.keys(compact).length > 0) {
      compactSettings[cardId] = compact;
    }
  }
  if (Object.keys(compactSettings).length > 0) {
    out.s = compactSettings;
  }

  if (payload.bankBillingDays && Object.keys(payload.bankBillingDays).length > 0) {
    out.b = payload.bankBillingDays;
  }

  const activeRegs = Object.entries(payload.regChecks)
    .filter(([, checked]) => Boolean(checked))
    .map(([key]) => key);
  if (activeRegs.length > 0) {
    out.g = activeRegs;
  }

  if (payload.spendLedger.length > 0) {
    out.l = payload.spendLedger.map((item) =>
      item.note
        ? [
            item.cardId,
            item.capGroupKey,
            item.cycleKey,
            item.amount,
            item.merchantName,
            item.dateISO,
            item.note,
          ]
        : [
            item.cardId,
            item.capGroupKey,
            item.cycleKey,
            item.amount,
            item.merchantName,
            item.dateISO,
          ],
    );
  }

  if (payload.customMerchants.length > 0) {
    out.m = payload.customMerchants;
  }

  if (payload.preferredPayments !== undefined) {
    const prefSet = new Set<string>(payload.preferredPayments);
    const allEnabled =
      prefSet.size === STANDARD_PAYMENTS.length &&
      STANDARD_PAYMENTS.every((pm) => prefSet.has(pm));
    if (!allEnabled) {
      let mask = 0;
      STANDARD_PAYMENTS.forEach((pm, idx) => {
        if (prefSet.has(pm)) {
          mask |= 1 << idx;
        }
      });
      out.p = mask;
    }
  }

  return out;
}

function expandCompactPayload(raw: Record<string, unknown>): BackupParseResult {
  if (raw.v !== 2) {
    return validateBackupPayload(raw);
  }

  const myCardIds = Array.isArray(raw.c)
    ? raw.c.filter((id): id is string => typeof id === 'string')
    : [];

  const cardSettings: UserCardSettings = {};
  if (raw.s && typeof raw.s === 'object' && !Array.isArray(raw.s)) {
    for (const [cardId, val] of Object.entries(raw.s)) {
      if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
      const obj = val as Record<string, unknown>;
      const restored: UserCardSetting = {};
      if (typeof obj.n === 'string' && obj.n) restored.selectedNetwork = obj.n;
      if (typeof obj.t === 'number' && Number.isInteger(obj.t)) {
        const mapped = TRANSIT_LIST[obj.t];
        if (mapped) restored.selectedTransitCard = mapped;
      } else if (typeof obj.t === 'string' && obj.t) {
        restored.selectedTransitCard = obj.t as TransitCardType;
      }
      if (typeof obj.p === 'string' && obj.p) restored.selectedPlan = obj.p;
      if (typeof obj.r === 'string' && obj.r) restored.selectedTier = obj.r;
      if (typeof obj.b === 'number' && Number.isFinite(obj.b)) {
        restored.billingDay = Math.round(obj.b);
      }
      if (Object.keys(restored).length > 0) {
        cardSettings[cardId] = restored;
      }
    }
  }

  const regChecks: RegistrationCheckMap = {};
  if (Array.isArray(raw.g)) {
    for (const key of raw.g) {
      if (typeof key === 'string' && key) {
        regChecks[key] = true;
      }
    }
  }

  const spendLedger: SpendLedgerEntry[] = [];
  if (Array.isArray(raw.l)) {
    raw.l.forEach((tuple, idx) => {
      if (!Array.isArray(tuple) || tuple.length < 6) return;
      const [cardId, capGroupKey, cycleKey, amount, merchantName, dateISO, note] = tuple;
      if (
        typeof cardId === 'string' &&
        typeof capGroupKey === 'string' &&
        typeof cycleKey === 'string' &&
        typeof amount === 'number' &&
        Number.isFinite(amount) &&
        typeof merchantName === 'string' &&
        typeof dateISO === 'string'
      ) {
        spendLedger.push({
          id: `sp_imp_${idx}_${dateISO}`,
          cardId,
          capGroupKey,
          cycleKey,
          amount,
          merchantName,
          dateISO,
          ...(typeof note === 'string' && note ? { note } : {}),
        });
      }
    });
  }

  const customMerchants = Array.isArray(raw.m) ? raw.m : [];
  const preferredPayments: PaymentMethod[] =
    typeof raw.p === 'number' && Number.isFinite(raw.p)
      ? STANDARD_PAYMENTS.filter((_, idx) => ((raw.p as number) & (1 << idx)) !== 0)
      : [...STANDARD_PAYMENTS];

  return validateBackupPayload({
    version: 1,
    exportedAt: new Date().toISOString(),
    myCardIds,
    cardSettings,
    ...(raw.b && typeof raw.b === 'object' ? { bankBillingDays: raw.b } : {}),
    regChecks,
    spendLedger,
    customMerchants,
    preferredPayments,
  });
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
  const compact = compactBackupPayload(payload);
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  return `${COMPACT_V2_PREFIX}${bytesToBase64Url(bytes)}`;
}

export async function encodeBackupToCodeAsync(
  payload: UserBackupPayload,
): Promise<string> {
  const compact = compactBackupPayload(payload);
  const json = JSON.stringify(compact);
  const rawBytes = new TextEncoder().encode(json);
  const compressed = await deflateRawBytes(rawBytes);
  if (compressed && compressed.byteLength < rawBytes.byteLength) {
    return `${DEFLATE_V2_PREFIX}${bytesToBase64Url(compressed)}`;
  }
  return `${COMPACT_V2_PREFIX}${bytesToBase64Url(rawBytes)}`;
}

export function decodeBackupFromCode(input: string): BackupParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: '請貼上同步連結或同步代碼。' };
  }

  const code = extractCodePart(trimmed);

  try {
    if (code.startsWith(COMPACT_V2_PREFIX)) {
      const bytes = base64UrlToBytes(code.slice(COMPACT_V2_PREFIX.length));
      const jsonText = new TextDecoder().decode(bytes);
      const parsed: unknown = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: '同步代碼格式錯誤（非有效資料物件）。' };
      }
      return expandCompactPayload(parsed as Record<string, unknown>);
    }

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

export async function decodeBackupFromCodeAsync(
  input: string,
): Promise<BackupParseResult> {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: '請貼上同步連結或同步代碼。' };
  }

  const code = extractCodePart(trimmed);
  if (code.startsWith(DEFLATE_V2_PREFIX)) {
    try {
      const compressed = base64UrlToBytes(code.slice(DEFLATE_V2_PREFIX.length));
      const inflated = await inflateRawBytes(compressed);
      if (!inflated) {
        return {
          ok: false,
          error: '目前瀏覽器不支援解壓縮此同步代碼，請改用較新瀏覽器或匯入 JSON 備份檔。',
        };
      }
      const jsonText = new TextDecoder().decode(inflated);
      const parsed: unknown = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: '同步代碼格式錯誤（非有效資料物件）。' };
      }
      return expandCompactPayload(parsed as Record<string, unknown>);
    } catch {
      return {
        ok: false,
        error: '無法解析這組壓縮同步代碼或連結，請確認是否完整複製（沒有遺漏字元）。',
      };
    }
  }

  return decodeBackupFromCode(trimmed);
}

export function buildSyncUrl(payload: UserBackupPayload): string {
  const code = encodeBackupToCode(payload);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${SYNC_HASH_PREFIX}${code}`;
}

export async function buildSyncUrlAsync(
  payload: UserBackupPayload,
): Promise<string> {
  const code = await encodeBackupToCodeAsync(payload);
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
