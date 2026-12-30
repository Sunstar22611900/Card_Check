import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { CardDetail, Top50Card } from '../types/creditCard';
import { formatSourceItem, getBaseRateInfo } from '../utils/dataLoaders';
import { getCardExpiryStatus } from '../utils/expiry';
import { classifyRewardKind } from '../utils/userTracking';

interface DirectoryTabProps {
  cards: CardDetail[];
  top50Cards: Top50Card[];
  myCardIds: string[];
  expiredCount: number;
  onToggleOwned: (cardId: string) => void;
  onApplyStarterPack: () => void;
  onSelectCardDetail: (card: CardDetail) => void;
  onOpenDataSync: () => void;
}

const PREFERRED_TAGS = ['無腦刷', '網購', '日本', '行動支付', '權益切換'];

export function DirectoryTab({
  cards,
  top50Cards,
  myCardIds,
  expiredCount,
  onToggleOwned,
  onApplyStarterPack,
  onSelectCardDetail,
  onOpenDataSync,
}: DirectoryTabProps) {
  const [selectedBank, setSelectedBank] = useState<string>('全部銀行');
  const [selectedTag, setSelectedTag] = useState<string>('全部標籤');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [onlyCashOrFlex, setOnlyCashOrFlex] = useState<boolean>(false);
  const [keyword, setKeyword] = useState<string>('');
  const [backlogOpen, setBacklogOpen] = useState<boolean>(false);

  const mySet = useMemo(() => new Set(myCardIds), [myCardIds]);

  const banks = useMemo(() => {
    return ['全部銀行', ...Array.from(new Set(cards.map((c) => c.bank)))];
  }, [cards]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>(PREFERRED_TAGS);
    for (const c of cards) {
      for (const t of c.tags) {
        tagSet.add(t);
      }
    }
    return ['全部標籤', ...Array.from(tagSet)];
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return cards.filter((card) => {
      if (selectedBank !== '全部銀行' && card.bank !== selectedBank) {
        return false;
      }
      if (selectedTag !== '全部標籤' && !card.tags.includes(selectedTag)) {
        return false;
      }
      if (selectedStatus !== 'all' && card.status2027 !== selectedStatus) {
        return false;
      }
      if (onlyCashOrFlex && classifyRewardKind(card).kind === 'restricted') {
        return false;
      }
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        card.bank.toLowerCase().includes(q) ||
        card.summary.toLowerCase().includes(q) ||
        card.tags.some((t) => t.toLowerCase().includes(q)) ||
        card.rules.some(
          (r) =>
            (r.title || r.name || '').toLowerCase().includes(q) ||
            (r.merchants || []).some((m) => m.toLowerCase().includes(q)) ||
            (r.categories || []).some((cat) => cat.toLowerCase().includes(q)),
        )
      );
    });
  }, [cards, selectedBank, selectedTag, selectedStatus, onlyCashOrFlex, keyword]);

  const backlogCards = useMemo(() => {
    return top50Cards
      .filter((item) => item.tier === 'backlog20' || item.rank > 32)
      .sort((a, b) => a.rank - b.rank);
  }, [top50Cards]);

  return (
    <div className="directory-tab">
      {expiredCount > 0 && (
        <div className="expired-global-banner" role="alert">
          <div className="expired-global-text">
            <AlertTriangle size={17} />
            <span>目前有 {expiredCount} 張卡片優惠已超過期限，建議檢查更新。</span>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onOpenDataSync}
          >
            檢查更新
          </button>
        </div>
      )}

      <div className="tab-header-card">
        <div>
          <h1 className="tab-title">
            <BookOpen size={22} />
            找新卡 / 熱門圖鑑（{cards.length} 張）
          </h1>
          <p className="tab-desc hide-on-mobile">
            依 2027 社群討論熱度排行，直接篩選「現金／通用點數」或網購、日本旅遊神卡，點選「加入卡包」即可開始個人化試算。
          </p>
        </div>

        <div className="wallet-bulk-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onApplyStarterPack}
          >
            <Sparkles size={16} />
            一鍵帶入新手組
          </button>
        </div>
      </div>

      <div className="directory-filters">
        <div className="filter-bar">
          <div className="filter-input-wrap">
            <Search size={17} className="filter-icon" />
            <input
              type="text"
              className="filter-input"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜尋卡名、銀行、通路或優惠..."
              aria-label="搜尋卡片圖鑑"
            />
          </div>

          <select
            className="filter-select"
            value={selectedBank}
            onChange={(e) => setSelectedBank(e.target.value)}
            aria-label="依銀行篩選"
          >
            {banks.map((bank) => (
              <option key={bank} value={bank}>
                {bank}
              </option>
            ))}
          </select>

          <select
            className="filter-select"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            aria-label="依 2027 公告狀態篩選"
          >
            <option value="all">全部狀態</option>
            <option value="confirmed_2027">2027 最新公告</option>
            <option value="pending_2027_using_2026h2">2027 新規待公告</option>
          </select>

          <button
            type="button"
            className={`filter-owned-btn ${onlyCashOrFlex ? 'active' : ''}`}
            onClick={() => setOnlyCashOrFlex((prev) => !prev)}
          >
            💵 只看現金/通用點數
          </button>
        </div>

        <div className="tag-filter-row">
          {availableTags.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`filter-tag-chip ${selectedTag === tag ? 'active' : ''}`}
              onClick={() => setSelectedTag(tag)}
            >
              {tag === '全部標籤' ? tag : `#${tag}`}
            </button>
          ))}
        </div>
      </div>

      {filteredCards.length === 0 ? (
        <div className="empty-state-box">
          沒有符合條件的卡片，請放寬篩選條件再試一次。
        </div>
      ) : (
        <div className="directory-grid">
          {filteredCards.map((card) => {
            const owned = mySet.has(card.id);
            const isConfirmed = card.status2027 === 'confirmed_2027';
            const domesticBase = getBaseRateInfo(card.baseRates?.domestic);
            const overseasBase = getBaseRateInfo(card.baseRates?.overseas);
            const maxRuleRate = card.rules.reduce(
              (acc, r) => Math.max(acc, r.maxRate ?? r.rate ?? 0),
              0,
            );
            const expiry = getCardExpiryStatus(card.validPeriod);
            const rewardMeta = classifyRewardKind(card);

            return (
              <article key={card.id} className="dir-card">
                <div className="dir-card-header">
                  <div className="dir-card-badges">
                    <span className="rank-pill">#{card.rank}</span>
                    <span className="bank-tag">{card.bank}</span>
                    <span className={`reward-kind-pill kind-${rewardMeta.kind}`}>
                      {rewardMeta.badgeText}
                    </span>
                  </div>
                  <div className="dir-status-stack">
                    <span
                      className={`status-pill-mini ${
                        isConfirmed ? 'status-confirmed' : 'status-pending'
                      }`}
                    >
                      {isConfirmed ? (
                        <>
                          <CheckCircle2 size={12} />
                          2027 最新公告
                        </>
                      ) : (
                        <>
                          <Clock size={12} />
                          2027 新規待公告
                        </>
                      )}
                    </span>
                    {expiry.status === 'expired' && (
                      <span className="expiry-badge-expired">{expiry.badgeText}</span>
                    )}
                    {expiry.status === 'expiring_soon' && (
                      <span className="expiry-badge-soon">{expiry.badgeText}</span>
                    )}
                  </div>
                </div>

                <h3 className="dir-card-name">{card.name}</h3>
                <p className="dir-card-period">適用：{card.validPeriod}</p>
                <p className="dir-card-summary">{card.summary}</p>

                <div className="dir-stats-strip">
                  <div>
                    <span className="strip-label">國內一般消費</span>
                    <strong>{domesticBase.rate}%</strong>
                  </div>
                  <div>
                    <span className="strip-label">國外一般消費</span>
                    <strong>{overseasBase.rate}%</strong>
                  </div>
                  <div>
                    <span className="strip-label">指定加碼最高</span>
                    <strong className="accent-rate">
                      {maxRuleRate > 0 ? `${maxRuleRate}%` : `${domesticBase.rate}%`}
                    </strong>
                  </div>
                </div>

                <div className="tag-row-compact">
                  {card.tags.slice(0, 4).map((tag) => (
                    <span key={tag} className="tag-chip-sm">
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="dir-card-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => onSelectCardDetail(card)}
                  >
                    詳細白話規則
                  </button>
                  <button
                    type="button"
                    className={`own-toggle-btn ${owned ? 'owned' : ''}`}
                    onClick={() => onToggleOwned(card.id)}
                  >
                    {owned ? (
                      <>
                        <Check size={14} />
                        已在卡包
                      </>
                    ) : (
                      <>
                        <Plus size={14} />
                        加入卡包
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="backlog-section">
        <button
          type="button"
          className="backlog-toggle-header"
          onClick={() => setBacklogOpen((prev) => !prev)}
          aria-expanded={backlogOpen}
        >
          <div>
            <h2>第 33–52 名熱門討論待擴充清單</h2>
            <p>
              共 {backlogCards.length} 張網友熱議候補卡別（含熱門用途與討論亮點摘要）
            </p>
          </div>
          <span className="backlog-chevron">
            {backlogOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </span>
        </button>

        {backlogOpen && (
          <div className="backlog-body">
            {backlogCards.length === 0 ? (
              <div className="empty-state-box">尚無候補清單資料。</div>
            ) : (
              <div className="backlog-grid">
                {backlogCards.map((item) => (
                  <div key={item.id} className="backlog-item">
                    <div className="backlog-item-top">
                      <span className="rank-pill">#{item.rank}</span>
                      <span className="bank-tag">{item.bank}</span>
                      <strong className="backlog-name">{item.name}</strong>
                    </div>
                    {item.primaryUses.length > 0 && (
                      <div className="tag-row-compact">
                        {item.primaryUses.map((use) => (
                          <span key={use} className="tag-chip-sm">
                            {use}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="backlog-buzz">{item.buzzSummary}</p>
                    {item.sources.length > 0 && (
                      <div className="backlog-sources">
                        {item.sources.map((src, idx) => {
                          const formatted = formatSourceItem(src);
                          return formatted.url ? (
                            <a
                              key={idx}
                              href={formatted.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="source-link"
                            >
                              {formatted.label}
                              <ExternalLink size={12} />
                            </a>
                          ) : (
                            <span key={idx} className="source-text">
                              {formatted.label}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
