import type {
  AnnualFeeInfo,
  BaseRateInfo,
  CardDetail,
  CardRule,
  Top50Card,
  Top50Source,
} from '../types/creditCard';

type RawTop50Payload =
  | Top50Card[]
  | {
      top30?: Top50Card[];
      backlog20?: Top50Card[];
      cards?: Top50Card[];
    };

type RawCardsPayload =
  | CardDetail[]
  | {
      cards?: CardDetail[];
    };

export function normalizeTop50Cards(raw: unknown): Top50Card[] {
  const payload = raw as RawTop50Payload | null | undefined;
  if (!payload) return [];

  let list: Top50Card[] = [];
  if (Array.isArray(payload)) {
    list = payload;
  } else if (Array.isArray(payload.cards)) {
    list = payload.cards;
  } else {
    const top30 = Array.isArray(payload.top30) ? payload.top30 : [];
    const backlog20 = Array.isArray(payload.backlog20) ? payload.backlog20 : [];
    list = [...top30, ...backlog20];
  }

  return list
    .map((item) => ({
      ...item,
      tier: item.tier || (item.rank <= 30 ? 'top30' : 'backlog20'),
      primaryUses: Array.isArray(item.primaryUses) ? item.primaryUses : [],
      sources: Array.isArray(item.sources) ? item.sources : [],
    }))
    .sort((a, b) => a.rank - b.rank);
}

export function normalizeCardsDetail(raw: unknown): CardDetail[] {
  const payload = raw as RawCardsPayload | null | undefined;
  if (!payload) return [];
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray(payload.cards)
      ? payload.cards
      : [];

  return list
    .map((card) => ({
      ...card,
      requirements: Array.isArray(card.requirements) ? card.requirements : [],
      pitfalls: Array.isArray(card.pitfalls) ? card.pitfalls : [],
      rules: Array.isArray(card.rules) ? card.rules : [],
      tags: Array.isArray(card.tags) ? card.tags : [],
    }))
    .sort((a, b) => a.rank - b.rank);
}

export function getBaseRateInfo(base: BaseRateInfo | number | undefined): BaseRateInfo {
  if (typeof base === 'number') {
    return { rate: base, maxRate: base };
  }
  if (!base) {
    return { rate: 0, maxRate: 0 };
  }
  return {
    ...base,
    rate: typeof base.rate === 'number' ? base.rate : 0,
    maxRate: typeof base.maxRate === 'number' ? base.maxRate : base.rate ?? 0,
  };
}

export function getRuleTitle(rule: CardRule): string {
  return (
    rule.title ||
    rule.name ||
    rule.label ||
    (rule.planName ? `${rule.planName} 方案` : '') ||
    (rule.categories?.length ? `${rule.categories.join(' / ')} 加碼` : '') ||
    (rule.merchants?.length ? `${rule.merchants.slice(0, 2).join('、')} 加碼` : '') ||
    '指定通路加碼'
  );
}

export function getRuleConditionText(rule: CardRule): string | undefined {
  const parts: string[] = [];
  if (rule.condition) parts.push(rule.condition);
  if (Array.isArray(rule.conditions) && rule.conditions.length > 0) {
    parts.push(rule.conditions.join('；'));
  }
  return parts.length > 0 ? parts.join('；') : undefined;
}

export function formatCardNetwork(network: string | string[]): string {
  return Array.isArray(network) ? network.join(' / ') : network || '信用卡';
}

export function formatAnnualFee(fee: AnnualFeeInfo): string {
  if (typeof fee === 'string') return fee;
  if (!fee) return '請見銀行官網公告';
  const parts: string[] = [];
  if (fee.firstYear) parts.push(`首年：${fee.firstYear}`);
  if (fee.subsequent) parts.push(`次年起：${fee.subsequent}`);
  if (fee.waiver) parts.push(`免年費條件：${fee.waiver}`);
  if (fee.note) parts.push(fee.note);
  return parts.join('｜') || '請見銀行官網公告';
}

export function formatSourceItem(src: Top50Source): { label: string; url?: string } {
  if (typeof src === 'string') {
    if (src.startsWith('http://') || src.startsWith('https://')) {
      return { label: src.replace(/^https?:\/\//, '').split('/')[0], url: src };
    }
    return { label: src };
  }
  return {
    label: src.title || src.name || src.url || '參考來源',
    url: src.url,
  };
}
