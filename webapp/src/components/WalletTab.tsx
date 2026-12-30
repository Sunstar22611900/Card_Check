import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Info,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { CardDetail } from '../types/creditCard';
import { getBaseRateInfo } from '../utils/dataLoaders';

interface WalletTabProps {
  cards: CardDetail[];
  myCardIds: string[];
  onToggleOwned: (cardId: string) => void;
  onClearAll: () => void;
  onApplyStarterPack: () => void;
  onSelectCardDetail: (card: CardDetail) => void;
}

export function WalletTab({
  cards,
  myCardIds,
  onToggleOwned,
  onClearAll,
  onApplyStarterPack,
  onSelectCardDetail,
}: WalletTabProps) {
  const [selectedBank, setSelectedBank] = useState<string>('全部銀行');
  const [keyword, setKeyword] = useState<string>('');

  const mySet = useMemo(() => new Set(myCardIds), [myCardIds]);

  const banks = useMemo(() => {
    const bankList = Array.from(new Set(cards.map((c) => c.bank)));
    return ['全部銀行', ...bankList];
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
    <div className="wallet-tab">
      <div className="tab-header-card">
        <div>
          <h1 className="tab-title">
            <Wallet size={24} />
            我的卡包（已持有 {myCardIds.length} 張）
          </h1>
          <p className="tab-desc">
            勾選你目前手上的信用卡，設定會自動儲存在你的瀏覽器中，回到「消費地點找神卡」即可直接幫你排序最划算的刷法。
          </p>
        </div>

        <div className="wallet-bulk-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onApplyStarterPack}
          >
            <Sparkles size={16} />
            一鍵帶入常見新手組
          </button>
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={onClearAll}
            disabled={myCardIds.length === 0}
          >
            <Trash2 size={16} />
            清空全部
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
            aria-label="搜尋卡包中的卡片"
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

            return (
              <div
                key={card.id}
                className={`wallet-card ${owned ? 'wallet-card-selected' : ''}`}
              >
                <div className="wallet-card-top">
                  <div className="wallet-card-badges">
                    <span className="bank-tag">{card.bank}</span>
                    <span
                      className={`status-pill-mini ${
                        isConfirmed ? 'status-confirmed' : 'status-pending'
                      }`}
                    >
                      {isConfirmed ? (
                        <>
                          <CheckCircle2 size={12} />
                          2027 已公告
                        </>
                      ) : (
                        <>
                          <Clock size={12} />
                          暫列 2026H2
                        </>
                      )}
                    </span>
                  </div>

                  <button
                    type="button"
                    className={`own-toggle-btn ${owned ? 'owned' : ''}`}
                    onClick={() => onToggleOwned(card.id)}
                  >
                    {owned ? (
                      <>
                        <Check size={15} />
                        已持有
                      </>
                    ) : (
                      <>
                        <Plus size={15} />
                        選取
                      </>
                    )}
                  </button>
                </div>

                <h3 className="wallet-card-name">{card.name}</h3>
                <p className="wallet-card-summary">{card.summary}</p>

                <div className="wallet-card-meta">
                  <span>國內基本 {domesticBase.rate}%</span>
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
                    看詳細規則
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
