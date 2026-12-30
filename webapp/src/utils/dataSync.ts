import type { CardDetail } from '../types/creditCard';
import { normalizeCardsDetail } from './dataLoaders';

export const CARDS_REMOTE_CACHE_KEY = 'cards_2027_remote_cache';
export const CARDS_SYNC_META_KEY = 'cards_2027_sync_meta';
export const DEFAULT_REMOTE_CARDS_URL =
  'https://raw.githubusercontent.com/Sunstar22611900/Card_Check/main/data/cards_2027.json';

export interface DataSyncMeta {
  sourceType: 'builtin' | 'remote' | 'imported';
  remoteUrl: string;
  autoCheckOnStartup: boolean;
  lastUpdatedAt: string | null;
  lastCheckedAt: string | null;
  importedFileName?: string;
  cardCount?: number;
}

const DEFAULT_SYNC_META: DataSyncMeta = {
  sourceType: 'builtin',
  remoteUrl: DEFAULT_REMOTE_CARDS_URL,
  autoCheckOnStartup: true,
  lastUpdatedAt: null,
  lastCheckedAt: null,
};

export type ValidationResult =
  | { ok: true; cards: CardDetail[] }
  | { ok: false; error: string };

export function validateCardsPayload(raw: unknown): ValidationResult {
  const normalized = normalizeCardsDetail(raw);
  if (normalized.length === 0) {
    return {
      ok: false,
      error: 'JSON 內容為空，或不符合 cards_2027.json 陣列／{ cards: [...] } 格式。',
    };
  }

  for (let i = 0; i < normalized.length; i += 1) {
    const c = normalized[i];
    if (!c || typeof c !== 'object') {
      return { ok: false, error: `第 ${i + 1} 筆卡片資料不是有效物件。` };
    }
    if (!c.id || typeof c.id !== 'string') {
      return { ok: false, error: `第 ${i + 1} 筆卡片缺少有效 id。` };
    }
    if (!c.bank || typeof c.bank !== 'string' || !c.name || typeof c.name !== 'string') {
      return { ok: false, error: `卡片 ${c.id} 缺少銀行名稱或卡片名稱。` };
    }
    if (
      c.status2027 !== 'confirmed_2027' &&
      c.status2027 !== 'pending_2027_using_2026h2'
    ) {
      return {
        ok: false,
        error: `卡片 ${c.name} 的 status2027 值無效（須為 confirmed_2027 或 pending_2027_using_2026h2）。`,
      };
    }
    if (!c.baseRates || c.baseRates.domestic === undefined || c.baseRates.overseas === undefined) {
      return { ok: false, error: `卡片 ${c.name} 缺少 baseRates.domestic 或 overseas。` };
    }
    if (!Array.isArray(c.rules)) {
      return { ok: false, error: `卡片 ${c.name} 的 rules 欄位必須為陣列。` };
    }
  }

  return { ok: true, cards: normalized };
}

export function loadSyncMeta(): DataSyncMeta {
  try {
    const raw = window.localStorage.getItem(CARDS_SYNC_META_KEY);
    if (!raw) return DEFAULT_SYNC_META;
    const parsed = JSON.parse(raw) as Partial<DataSyncMeta>;
    return {
      sourceType:
        parsed.sourceType === 'remote' || parsed.sourceType === 'imported'
          ? parsed.sourceType
          : 'builtin',
      remoteUrl:
        typeof parsed.remoteUrl === 'string' && parsed.remoteUrl.trim()
          ? parsed.remoteUrl
          : DEFAULT_REMOTE_CARDS_URL,
      autoCheckOnStartup: Boolean(parsed.autoCheckOnStartup),
      lastUpdatedAt: typeof parsed.lastUpdatedAt === 'string' ? parsed.lastUpdatedAt : null,
      lastCheckedAt: typeof parsed.lastCheckedAt === 'string' ? parsed.lastCheckedAt : null,
      importedFileName:
        typeof parsed.importedFileName === 'string' ? parsed.importedFileName : undefined,
      cardCount: typeof parsed.cardCount === 'number' ? parsed.cardCount : undefined,
    };
  } catch {
    return DEFAULT_SYNC_META;
  }
}

export function saveSyncMeta(meta: DataSyncMeta): void {
  try {
    window.localStorage.setItem(CARDS_SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage failures
  }
}

export function loadEffectiveCards(builtinRaw: unknown): {
  cards: CardDetail[];
  meta: DataSyncMeta;
} {
  const builtinCards = normalizeCardsDetail(builtinRaw);
  const meta = loadSyncMeta();

  if (meta.sourceType === 'remote' || meta.sourceType === 'imported') {
    try {
      const cachedRaw = window.localStorage.getItem(CARDS_REMOTE_CACHE_KEY);
      if (cachedRaw) {
        const parsed: unknown = JSON.parse(cachedRaw);
        const validation = validateCardsPayload(parsed);
        if (validation.ok) {
          return { cards: validation.cards, meta };
        }
      }
    } catch {
      // Fallback to builtin if cache corrupted
    }
  }

  return {
    cards: builtinCards,
    meta: { ...meta, sourceType: 'builtin' },
  };
}

export type SyncActionResult =
  | { ok: true; cards: CardDetail[]; meta: DataSyncMeta; message: string }
  | { ok: false; meta: DataSyncMeta; error: string };

export async function fetchAndCacheRemoteCards(
  urlInput: string,
  currentMeta: DataSyncMeta,
): Promise<SyncActionResult> {
  const targetUrl = urlInput.trim() || DEFAULT_REMOTE_CARDS_URL;
  const nowIso = new Date().toISOString();

  try {
    const response = await fetch(targetUrl, { cache: 'no-store' });
    if (!response.ok) {
      const updatedMeta: DataSyncMeta = {
        ...currentMeta,
        remoteUrl: targetUrl,
        lastCheckedAt: nowIso,
      };
      saveSyncMeta(updatedMeta);
      return {
        ok: false,
        meta: updatedMeta,
        error: `遠端請求失敗（HTTP ${response.status}），請確認網址是否正確並允許跨網域存取 (CORS)。`,
      };
    }

    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      const updatedMeta: DataSyncMeta = {
        ...currentMeta,
        remoteUrl: targetUrl,
        lastCheckedAt: nowIso,
      };
      saveSyncMeta(updatedMeta);
      return {
        ok: false,
        meta: updatedMeta,
        error: '遠端回傳內容不是合法的 JSON（請確認檔案存在且非 HTML 網頁）。',
      };
    }

    const validation = validateCardsPayload(parsed);
    if (!validation.ok) {
      const updatedMeta: DataSyncMeta = {
        ...currentMeta,
        remoteUrl: targetUrl,
        lastCheckedAt: nowIso,
      };
      saveSyncMeta(updatedMeta);
      return { ok: false, meta: updatedMeta, error: validation.error };
    }

    window.localStorage.setItem(CARDS_REMOTE_CACHE_KEY, JSON.stringify(validation.cards));
    const updatedMeta: DataSyncMeta = {
      ...currentMeta,
      sourceType: 'remote',
      remoteUrl: targetUrl,
      lastUpdatedAt: nowIso,
      lastCheckedAt: nowIso,
      importedFileName: undefined,
      cardCount: validation.cards.length,
    };
    saveSyncMeta(updatedMeta);

    return {
      ok: true,
      cards: validation.cards,
      meta: updatedMeta,
      message: `已成功更新 ${validation.cards.length} 張信用卡規則資料！`,
    };
  } catch {
    const updatedMeta: DataSyncMeta = {
      ...currentMeta,
      remoteUrl: targetUrl,
      lastCheckedAt: nowIso,
    };
    saveSyncMeta(updatedMeta);
    return {
      ok: false,
      meta: updatedMeta,
      error: '無法連線至遠端資料來源，請檢查網路或網址設定。',
    };
  }
}

export async function importCardsJsonFile(
  file: File,
  currentMeta: DataSyncMeta,
): Promise<SyncActionResult> {
  const nowIso = new Date().toISOString();
  try {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        meta: currentMeta,
        error: '匯入的檔案不是合法的 JSON 格式，請重新確認檔案內容。',
      };
    }

    const validation = validateCardsPayload(parsed);
    if (!validation.ok) {
      return { ok: false, meta: currentMeta, error: validation.error };
    }

    window.localStorage.setItem(CARDS_REMOTE_CACHE_KEY, JSON.stringify(validation.cards));
    const updatedMeta: DataSyncMeta = {
      ...currentMeta,
      sourceType: 'imported',
      lastUpdatedAt: nowIso,
      lastCheckedAt: nowIso,
      importedFileName: file.name,
      cardCount: validation.cards.length,
    };
    saveSyncMeta(updatedMeta);

    return {
      ok: true,
      cards: validation.cards,
      meta: updatedMeta,
      message: `已成功匯入「${file.name}」（共 ${validation.cards.length} 張卡片）！`,
    };
  } catch {
    return {
      ok: false,
      meta: currentMeta,
      error: '讀取檔案時發生錯誤，請再試一次。',
    };
  }
}

export function resetToBuiltinCards(
  builtinRaw: unknown,
  currentMeta: DataSyncMeta,
): { cards: CardDetail[]; meta: DataSyncMeta } {
  try {
    window.localStorage.removeItem(CARDS_REMOTE_CACHE_KEY);
  } catch {
    // Ignore storage removal errors
  }

  const builtinCards = normalizeCardsDetail(builtinRaw);
  const updatedMeta: DataSyncMeta = {
    ...currentMeta,
    sourceType: 'builtin',
    lastUpdatedAt: null,
    importedFileName: undefined,
    cardCount: builtinCards.length,
  };
  saveSyncMeta(updatedMeta);

  return { cards: builtinCards, meta: updatedMeta };
}

export function formatSyncTimestamp(isoString: string | null): string {
  if (!isoString) return '尚未同步（使用內建資料）';
  try {
    const date = new Date(isoString);
    return date.toLocaleString('zh-TW', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}
