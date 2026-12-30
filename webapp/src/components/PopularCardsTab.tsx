import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Info,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { CardDetail } from '../types/creditCard';
import { getBaseRateInfo } from '../utils/dataLoaders';
import { getCardExpiryStatus } from '../utils/expiry';

interface PopularCardsTabProps {
  cards: CardDetail[];
  myCardIds: string[];
  onToggleOwned: (cardId: string) => void;
  onApplyStarterPack: () => void;
  onSelectCardDetail: (card: CardDetail) => void;
  onGoToWallet: () => void;
}

export function PopularCardsTab({
  cards,
  myCardIds,
  onToggleOwned,
  onApplyStarterPack,
  onSelectCardDetail,
  onGoToWallet,
}: PopularCardsTabProps) {
  const [selectedBank, setSelectedBank] = useState<string>('全部銀行');
  const [keyword, setKeyword] = useState<string>('');

  const mySet = useMemo(() => new Set(myCardIds), [myCardIds]);

  const banks = useMemo(() => {
    return ['全部銀行', ...Array.from(new Set(cards.map((c) => c.bank)))];
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return cards.filter((card) => {
      if (selectedBank !== '全部銀行' && card.bank !== selectedBank) {
        return false;
      }
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        card.bank.toLowerCase().includes(q) ||
        card.summary.toLowerCase().includes(q) ||
        card.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cards, selectedBank, keyword]);

  return (
    <div className="popular-tab">
      <div className="tab-header-card">
        <div>
          <h1 className="tab-title">
            <Flame size={22} />
            推薦熱門卡片（{cards.length} 張）
          </h1>
          <p className="tab-desc hide-on-mobile">
            彙整 PTT、Dcard 與 Threads 最熱門的 2027 台灣推薦信用卡。點選「加入卡包」後即可至「我的卡包」設定結帳日、卡別與等級條件。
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
          <button
            type="button"
            className="btn btn-outline"
            onClick={onGoToWallet}
          >
            查看我的卡包 ({myCardIds.length})
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-input-wrap">
          <Search size={17} className="filter-icon" />
          <input
            type="text"
            className="filter-input"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜尋銀行、卡名或特色標籤..."
            aria-label="搜尋推薦熱門卡片"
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
      </div>

      {filteredCards.length === 0 ? (
        <div className="empty-state-box">
          沒有符合篩選條件的信用卡，請調整銀行或搜尋關鍵字。
        </div>
      ) : (
        <div className="wallet-grid">
          {filteredCards.map((card) => {
            const owned = mySet.has(card.id);
            const isConfirmed = card.status2027 === 'confirmed_2027';
            const domesticBase = getBaseRateInfo(card.baseRates?.domestic);
            const maxRuleRate = card.rules.reduce(
              (acc, r) => Math.max(acc, r.maxRate ?? r.rate ?? 0),
              0,
            );
            const expiry = getCardExpiryStatus(card.validPeriod);

            return (
              <div
                key={card.id}
                className={`wallet-card ${owned ? 'wallet-card-selected' : ''}`}
              >
                <div className="wallet-card-top">
                  <div className="wallet-card-badges">
                    <span className="rank-pill">#{card.rank}</span>
                    <span className="bank-tag">{card.bank}</span>
                    <span
                      className={`status-pill-mini ${
                        isConfirmed ? 'status-confirmed' : 'status-pending'
                      }`}
                    >
                      {isConfirmed ? (
                        <>
                          <CheckCircle2 size={12} />
                          2027
                        </>
                      ) : (
                        <>
                          <Clock size={12} />
                          2026H2
                        </>
                      )}
                    </span>
                    {expiry.status === 'expired' && (
                      <span className="expiry-badge-expired">已過期</span>
                    )}
                  </div>

                  <button
                    type="button"
                    className={`own-toggle-btn ${owned ? 'owned' : ''}`}
                    onClick={() => onToggleOwned(card.id)}
                  >
                    {owned ? (
                      <>
                        <Check size={15} />
                        已在卡包
                      </>
                    ) : (
                      <>
                        <Plus size={15} />
                        加入卡包
                      </>
                    )}
                  </button>
                </div>

                <h3 className="wallet-card-name">{card.name}</h3>
                <p className="wallet-card-summary">{card.summary}</p>

                <div className="wallet-card-meta">
                  <span>國內保底 {domesticBase.rate}%</span>
                  <span>•</span>
                  <span>
                    最高{' '}
                    <strong className="accent-rate">
                      {maxRuleRate > 0 ? `${maxRuleRate}%` : `${domesticBase.rate}%`}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>{card.rewardType}</span>
                </div>

                <div className="wallet-card-footer">
                  <div className="tag-row-compact">
                    {card.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="tag-chip-sm">
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn-link-detail"
                    onClick={() => onSelectCardDetail(card)}
                  >
                    <Info size={14} />
                    詳細規則
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
