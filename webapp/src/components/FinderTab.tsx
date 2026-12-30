import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Info,
  MapPin,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CardDetail,
  CardRecommendation,
  Merchant,
  SpendContextMode,
} from '../types/creditCard';
import {
  recommendForMerchant,
  resolveMerchantFromQuery,
  searchMerchants,
} from '../utils/recommender';
import { getCardExpiryStatus } from '../utils/expiry';
import { AddMerchantModal } from './AddMerchantModal';

interface FinderTabProps {
  merchants: Merchant[];
  customMerchants: Merchant[];
  cards: CardDetail[];
  myCardIds: string[];
  expiredCount: number;
  onToggleOwned: (cardId: string) => void;
  onSelectCardDetail: (card: CardDetail) => void;
  onGoToWallet: () => void;
  onApplyStarterPack: () => void;
  onAddCustomMerchant: (merchant: Merchant) => void;
  onDeleteCustomMerchant: (merchantId: string) => void;
  onOpenDataSync: () => void;
}

interface QuickChip {
  label: string;
  merchantId: string;
}

const HOT_MERCHANT_CHIPS: QuickChip[] = [
  { label: '麥當勞', merchantId: 'mcdonalds' },
  { label: '7-ELEVEN', merchantId: '7_eleven' },
  { label: '全聯', merchantId: 'pxmart' },
  { label: 'momo購物網', merchantId: 'momo' },
  { label: '蝦皮購物', merchantId: 'shopee' },
  { label: 'Uber Eats', merchantId: 'uber_eats' },
  { label: '星巴克', merchantId: 'starbucks' },
  { label: '日本實體消費', merchantId: 'japan_in_store' },
  { label: '歐美 / 全球海外消費', merchantId: 'global_overseas' },
  { label: '中油直營', merchantId: 'cpc' },
];

const CONTEXT_OPTIONS: Array<{
  id: SpendContextMode;
  label: string;
  hint: string;
}> = [
  { id: 'auto', label: '全部 / 自動判斷', hint: '依店家預設屬性' },
  { id: 'domestic_physical', label: '國內實體', hint: '現場刷卡 / 感應 / 掃碼' },
  { id: 'online', label: '網購 / 線上刷卡', hint: '自動納入網購與線上支付' },
  { id: 'overseas', label: '國外消費', hint: '自動納入海外一般與外幣保底' },
];

export function FinderTab({
  merchants,
  customMerchants,
  cards,
  myCardIds,
  expiredCount,
  onToggleOwned,
  onSelectCardDetail,
  onGoToWallet,
  onApplyStarterPack,
  onAddCustomMerchant,
  onDeleteCustomMerchant,
  onOpenDataSync,
}: FinderTabProps) {
  const defaultMerchant = useMemo(
    () => merchants.find((m) => m.id === 'mcdonalds') ?? merchants[0],
    [merchants],
  );

  const [query, setQuery] = useState<string>(defaultMerchant?.name || '');
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(
    defaultMerchant || null,
  );
  const [isVirtual, setIsVirtual] = useState<boolean>(false);
  const [spendContext, setSpendContext] = useState<SpendContextMode>('auto');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [showAllOtherCards, setShowAllOtherCards] = useState<boolean>(false);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const activeMerchant = useMemo(() => {
    if (!selectedMerchant) return defaultMerchant;
    if (
      selectedMerchant.isCustom &&
      !customMerchants.some((m) => m.id === selectedMerchant.id)
    ) {
      return defaultMerchant;
    }
    return selectedMerchant;
  }, [selectedMerchant, customMerchants, defaultMerchant]);

  const handleDeleteCustom = (merchantId: string) => {
    onDeleteCustomMerchant(merchantId);
    if (selectedMerchant?.id === merchantId && defaultMerchant) {
      setSelectedMerchant(defaultMerchant);
      setQuery(defaultMerchant.name);
      setIsVirtual(false);
      setSpendContext('auto');
    }
  };

  const searchHits = useMemo(() => {
    return searchMerchants(query, merchants).slice(0, 10);
  }, [query, merchants]);

  const handleInputChange = (value: string) => {
    setQuery(value);
    setDropdownOpen(true);

    const trimmed = value.trim();
    if (!trimmed) {
      return;
    }

    const resolved = resolveMerchantFromQuery(trimmed, merchants);
    setSelectedMerchant(resolved.merchant);
    setIsVirtual(resolved.isVirtual);
    setShowAllOtherCards(false);
  };

  const handlePickMerchant = (merchant: Merchant) => {
    setQuery(merchant.name);
    setSelectedMerchant(merchant);
    setIsVirtual(false);
    setSpendContext('auto');
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const handleUseVirtualSearch = () => {
    const resolved = resolveMerchantFromQuery(query, merchants);
    setSelectedMerchant(resolved.merchant);
    setIsVirtual(resolved.isVirtual);
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    handleUseVirtualSearch();
  };

  const handleChipClick = (chip: QuickChip) => {
    const target = merchants.find((m) => m.id === chip.merchantId);
    if (target) {
      handlePickMerchant(target);
    } else {
      setQuery(chip.label);
      setSpendContext('auto');
      handleInputChange(chip.label);
    }
  };

  const handleCreatedCustomMerchant = (newMerchant: Merchant) => {
    onAddCustomMerchant(newMerchant);
    setQuery(newMerchant.name);
    setSelectedMerchant(newMerchant);
    setIsVirtual(false);
    setSpendContext('auto');
    setDropdownOpen(false);
    setShowAllOtherCards(false);
  };

  const recommendation = useMemo(() => {
    if (!activeMerchant) return null;
    return recommendForMerchant(activeMerchant, cards, myCardIds, {
      isVirtualMerchant: isVirtual,
      queryUsed: query || activeMerchant.name,
      spendContext,
    });
  }, [activeMerchant, cards, myCardIds, isVirtual, query, spendContext]);

  const toggleExpandRules = (cardId: string) => {
    setExpandedCardIds((prev) => ({
      ...prev,
      [cardId]: !prev[cardId],
    }));
  };

  const visibleOtherCards = useMemo(() => {
    if (!recommendation) return [];
    const list = recommendation.otherCardsResults;
    return showAllOtherCards ? list : list.slice(0, 6);
  }, [recommendation, showAllOtherCards]);

  const renderCardResult = (
    item: CardRecommendation,
    options: { isTopPick?: boolean; showAddButton?: boolean },
  ) => {
    const { card, bestRule, alternativeRules, effectiveRate, effectiveMaxRate } = item;
    const isExpanded = Boolean(expandedCardIds[card.id]);
    const isConfirmed = card.status2027 === 'confirmed_2027';
    const hasReward = bestRule !== null && effectiveRate > 0;
    const expiry = getCardExpiryStatus(card.validPeriod);

    return (
      <article
        key={card.id}
        className={`rec-card ${options.isTopPick && hasReward ? 'rec-card-winner' : ''} ${
          !hasReward ? 'rec-card-muted' : ''
        }`}
      >
        {options.isTopPick && hasReward && (
          <div className="winner-ribbon">
            <Sparkles size={14} />
            你手上的第 1 名最佳刷法
          </div>
        )}

        <div className="rec-card-main">
          <div className="rec-card-left">
            <div className="rec-card-meta-row">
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
              {bestRule?.planName && (
                <span className="plan-pill-mini">須切換「{bestRule.planName}」</span>
              )}
              {expiry.status === 'expired' && (
                <span className="expiry-badge-expired">{expiry.badgeText}</span>
              )}
              {expiry.status === 'expiring_soon' && (
                <span className="expiry-badge-soon">{expiry.badgeText}</span>
              )}
            </div>

            <button
              type="button"
              className="rec-card-title-btn"
              onClick={() => onSelectCardDetail(card)}
            >
              {card.name}
              <ArrowRight size={15} className="title-arrow" />
            </button>

            {bestRule ? (
              <div className="rec-rule-summary">
                <div className="rec-rule-name">{bestRule.ruleTitle}</div>
                <div className="rec-payment-row">
                  <span className="rec-payment-label">建議支付方式：</span>
                  {bestRule.recommendedPayments.map((pm) => (
                    <span key={pm} className="payment-recommend-badge">
                      {pm}
                    </span>
                  ))}
                </div>

                <div className="rec-details-line">
                  {bestRule.cap && <span>上限：{bestRule.cap}</span>}
                  {bestRule.minSpend && <span>低消：{bestRule.minSpend}</span>}
                </div>

                {bestRule.condition && (
                  <div className="rec-condition-text">條件：{bestRule.condition}</div>
                )}

                {bestRule.cautionNote && (
                  <div className="rec-caution-inline">
                    <AlertTriangle size={13} />
                    <span>{bestRule.cautionNote}</span>
                  </div>
                )}

                {bestRule.exclusions && bestRule.exclusions.length > 0 && (
                  <div className="rec-exclusions-inline">
                    <AlertTriangle size={13} />
                    <span>排除／不適用：{bestRule.exclusions.join('、')}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="rec-no-reward-text">
                此卡在「{recommendation?.merchant.name ?? activeMerchant?.name}」無專屬加碼，且該通路不計入一般消費基本回饋（預期 0%）。
              </div>
            )}

            {alternativeRules.length > 0 && (
              <div className="alt-rules-block">
                <button
                  type="button"
                  className="alt-rules-toggle"
                  onClick={() => toggleExpandRules(card.id)}
                >
                  {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  尚有 {alternativeRules.length} 個可用備選規則
                </button>
                {isExpanded && (
                  <ul className="alt-rules-list">
                    {alternativeRules.map((alt, i) => (
                      <li key={i} className="alt-rule-item">
                        <span className="alt-rate">{alt.rate}%</span>
                        <span className="alt-title">{alt.ruleTitle}</span>
                        <span className="alt-pay">
                          （{alt.recommendedPayments.join(' / ')}）
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="rec-card-right">
            <div className="rate-box">
              <div className="rate-number">
                {hasReward ? `${effectiveRate}%` : '0%'}
              </div>
              {effectiveMaxRate > effectiveRate && (
                <div className="rate-max-note">最高 {effectiveMaxRate}%</div>
              )}
              <div className="reward-type-mini">{card.rewardType}</div>
            </div>

            <div className="rec-card-btn-group">
              <button
                type="button"
                className="btn-link-detail"
                onClick={() => onSelectCardDetail(card)}
              >
                看完整規則
              </button>
              {options.showAddButton && (
                <button
                  type="button"
                  className={`btn-mini-owned ${item.isOwned ? 'owned' : ''}`}
                  onClick={() => onToggleOwned(card.id)}
                >
                  {item.isOwned ? (
                    <>
                      <Check size={13} />
                      已持有
                    </>
                  ) : (
                    <>
                      <Plus size={13} />
                      加入卡包
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="finder-tab">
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

      <section className="hero-search-section">
        <div className="hero-top-row">
          <div className="hero-copy">
            <h1>今天在哪裡刷卡？一秒查出最高回饋神卡</h1>
            <p>
              輸入商家名稱、別名（例如「麥當當」「小七」「全聯」）或自訂消費地點，並可切換實體、網購或國外刷卡情境即時試算。
            </p>
          </div>
          <button
            type="button"
            className="add-merchant-hero-btn"
            onClick={() => setAddModalOpen(true)}
          >
            <Plus size={17} />
            新增消費地點
          </button>
        </div>

        <div className="search-box-wrap" ref={searchContainerRef}>
          <form className="search-form" onSubmit={handleSubmitForm}>
            <Search size={20} className="search-icon" />
            <input
              type="text"
              className="hero-search-input"
              value={query}
              onChange={(e) => handleInputChange(e.target.value)}
              onFocus={() => setDropdownOpen(true)}
              placeholder="輸入消費地點，例如：麥當勞、麥當當、蝦皮、日本網站..."
              aria-label="搜尋消費地點或通路"
            />
            {query && (
              <button
                type="button"
                className="clear-search-btn"
                onClick={() => {
                  setQuery('');
                  setDropdownOpen(true);
                }}
                aria-label="清除搜尋"
              >
                <X size={18} />
              </button>
            )}
            <button type="submit" className="search-submit-btn">
              查詢神卡
            </button>
          </form>

          {dropdownOpen && (
            <div className="search-dropdown" role="listbox">
              {searchHits.length > 0 ? (
                <>
                  <div className="dropdown-section-label">
                    {query.trim() ? '符合的消費地點' : '精選常見消費地點'}
                  </div>
                  {searchHits.map(({ merchant, matchedBy }) => (
                    <button
                      key={merchant.id}
                      type="button"
                      className={`dropdown-item ${
                        activeMerchant?.id === merchant.id && !isVirtual ? 'active' : ''
                      }`}
                      onClick={() => handlePickMerchant(merchant)}
                    >
                      <div className="dropdown-item-main">
                        <MapPin size={15} className="dropdown-pin" />
                        <span className="dropdown-name">{merchant.name}</span>
                        {merchant.isCustom && (
                          <span className="custom-badge-mini">自訂</span>
                        )}
                        {matchedBy === 'alias' && (
                          <span className="dropdown-alias-hint">
                            包含：{merchant.aliases.slice(0, 3).join('、')}
                          </span>
                        )}
                      </div>
                      <div className="dropdown-cats">
                        {merchant.categories.map((c) => (
                          <span key={c} className="dropdown-cat-chip">
                            {c}
                          </span>
                        ))}
                      </div>
                    </button>
                  ))}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="dropdown-item virtual-option"
                    onClick={handleUseVirtualSearch}
                  >
                    <div className="dropdown-item-main">
                      <Sparkles size={15} className="dropdown-pin" />
                      <span>
                        直接以目前情境推估「<strong>{query}</strong>」
                      </span>
                    </div>
                    <span className="dropdown-cat-chip">即時推估</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item virtual-option"
                    onClick={() => {
                      setDropdownOpen(false);
                      setAddModalOpen(true);
                    }}
                  >
                    <div className="dropdown-item-main">
                      <Plus size={15} className="dropdown-pin" />
                      <span>
                        將「<strong>{query}</strong>」加入我的自訂消費地點
                      </span>
                    </div>
                    <span className="custom-badge-mini">新增地點</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="context-switcher-bar" role="group" aria-label="消費情境切換">
          <span className="context-switcher-label">消費情境：</span>
          <div className="context-pills">
            {CONTEXT_OPTIONS.map((opt) => {
              const active = spendContext === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`context-pill ${active ? 'active' : ''}`}
                  onClick={() => setSpendContext(opt.id)}
                  title={opt.hint}
                >
                  {opt.id === 'domestic_physical' && <Store size={14} />}
                  {opt.id === 'online' && <ShoppingBag size={14} />}
                  {opt.id === 'overseas' && <Globe size={14} />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="hot-chips-row">
          <span className="hot-chips-label">熱門地點：</span>
          {HOT_MERCHANT_CHIPS.map((chip) => {
            const isActive = !isVirtual && activeMerchant?.id === chip.merchantId;
            return (
              <button
                key={chip.merchantId}
                type="button"
                className={`hot-chip ${isActive ? 'active' : ''}`}
                onClick={() => handleChipClick(chip)}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="custom-merchants-bar">
        <div className="custom-merchants-header">
          <div className="custom-merchants-title">
            <MapPin size={16} />
            <span>我新增的地點</span>
            <span className="custom-count-pill">{customMerchants.length}</span>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setAddModalOpen(true)}
          >
            <Plus size={15} />
            新增消費地點
          </button>
        </div>

        {customMerchants.length === 0 ? (
          <p className="custom-merchants-empty">
            還沒有自訂消費地點。可隨時新增「公司樓下便當店」、「Steam 刷卡」或常逛的海外網站，永久保存在你的瀏覽器中一鍵查詢！
          </p>
        ) : (
          <div className="custom-merchants-list">
            {customMerchants.map((cm) => {
              const isSelected = !isVirtual && activeMerchant?.id === cm.id;
              return (
                <div
                  key={cm.id}
                  className={`custom-merchant-chip-wrap ${isSelected ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    className="custom-merchant-select-btn"
                    onClick={() => handlePickMerchant(cm)}
                  >
                    <span className="custom-badge-mini">自訂</span>
                    <span>{cm.name}</span>
                  </button>
                  <button
                    type="button"
                    className="custom-merchant-delete-btn"
                    onClick={() => handleDeleteCustom(cm.id)}
                    aria-label={`刪除自訂地點 ${cm.name}`}
                    title="刪除此自訂地點"
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {recommendation && (
        <>
          <section className="merchant-context-card">
            <div className="merchant-header-row">
              <div>
                <div className="merchant-title-line">
                  <h2>{recommendation.merchant.name}</h2>
                  {recommendation.merchant.isCustom && (
                    <span className="custom-badge">自訂地點</span>
                  )}
                  {recommendation.isVirtualMerchant ? (
                    <span className="virtual-badge">未收錄商家推估</span>
                  ) : (
                    recommendation.merchant.categories.map((cat) => (
                      <span key={cat} className="merchant-cat-badge">
                        {cat}
                      </span>
                    ))
                  )}
                  {recommendation.spendContext !== 'auto' && (
                    <span className="context-active-badge">
                      情境：{
                        CONTEXT_OPTIONS.find((o) => o.id === recommendation.spendContext)
                          ?.label
                      }
                    </span>
                  )}
                </div>
                <div className="supported-payments-line">
                  <span className="payments-caption">納入比對之結帳方式：</span>
                  {recommendation.merchant.supportedPayments.map((pm) => (
                    <span key={pm} className="supported-pm-chip">
                      {pm}
                    </span>
                  ))}
                </div>
              </div>

              {recommendation.merchant.isCustom && (
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  onClick={() => handleDeleteCustom(recommendation.merchant.id)}
                >
                  <Trash2 size={14} />
                  刪除此自訂地點
                </button>
              )}
            </div>

            {recommendation.isOverseasContext && (
              <div className="alert-banner alert-overseas">
                <Globe size={18} />
                <div>
                  💡 國外消費通常有 1.5% 海外交易手續費，建議優先挑選回饋率 &gt; 1.5% 的卡片。
                </div>
              </div>
            )}

            {recommendation.isVirtualMerchant && (
              <div className="alert-banner alert-info">
                <Info size={18} />
                <div>
                  <strong>未收錄商家推估中：</strong>
                  {recommendation.merchant.generalSpendNote}
                </div>
              </div>
            )}

            {recommendation.merchant.excludedFromGeneralSpend && (
              <div className="alert-banner alert-warning">
                <AlertTriangle size={20} />
                <div>
                  <strong>重要提醒（多數銀行排除一般消費回饋）：</strong>
                  {recommendation.merchant.generalSpendNote}
                </div>
              </div>
            )}

            {recommendation.merchant.locationRestrictionNote && (
              <div className="alert-banner alert-location">
                <Store size={19} />
                <div>
                  <strong>門市限制提醒（限定街邊店／不含賣場百貨門市）：</strong>
                  {recommendation.merchant.locationRestrictionNote}
                </div>
              </div>
            )}

            {!recommendation.isVirtualMerchant &&
              !recommendation.merchant.excludedFromGeneralSpend &&
              recommendation.merchant.generalSpendNote && (
                <div className="alert-banner alert-subtle">
                  <Info size={17} />
                  <div>{recommendation.merchant.generalSpendNote}</div>
                </div>
              )}
          </section>

          <section className="recommendations-section">
            <div className="section-header-bar">
              <div>
                <h3 className="section-heading">
                  <Wallet size={20} />
                  你持有的卡片怎麼刷最划算
                </h3>
                <p className="section-subtitle">
                  {myCardIds.length > 0
                    ? `已依你卡包中的 ${myCardIds.length} 張卡片進行回饋率排序`
                    : '勾選你擁有的信用卡，每次消費直接告訴你拿哪張刷最賺'}
                </p>
              </div>
            </div>

            {myCardIds.length === 0 ? (
              <div className="empty-wallet-cta">
                <div className="empty-wallet-text">
                  <strong>你尚未設定「我的卡包」</strong>
                  <p>
                    先挑選你手上的信用卡，或直接帶入常見新手組，系統就能自動告訴你今天該刷哪一張！
                  </p>
                </div>
                <div className="empty-wallet-actions">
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
                    className="btn btn-outline"
                    onClick={onGoToWallet}
                  >
                    前往「我的卡包」選卡
                  </button>
                </div>
              </div>
            ) : (
              <div className="rec-list">
                {recommendation.myCardsResults.map((item, idx) =>
                  renderCardResult(item, {
                    isTopPick: idx === 0,
                    showAddButton: false,
                  }),
                )}
              </div>
            )}
          </section>

          <section className="recommendations-section">
            <div className="section-header-bar">
              <div>
                <h3 className="section-heading">
                  <Sparkles size={20} />
                  {myCardIds.length > 0
                    ? '全站最高回饋參考（尚未持有）'
                    : '全站推薦高回饋神卡排行'}
                </h3>
                <p className="section-subtitle">
                  比較目前資料庫中最適合「{recommendation.merchant.name}」的高回饋信用卡
                </p>
              </div>
            </div>

            <div className="rec-list">
              {visibleOtherCards.map((item) =>
                renderCardResult(item, {
                  isTopPick: false,
                  showAddButton: true,
                }),
              )}
            </div>

            {recommendation.otherCardsResults.length > 6 && (
              <div className="show-more-row">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowAllOtherCards((prev) => !prev)}
                >
                  {showAllOtherCards
                    ? '收合部分卡片'
                    : `展開其餘 ${recommendation.otherCardsResults.length - 6} 張卡片`}
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {addModalOpen && (
        <AddMerchantModal
          initialName={isVirtual ? query.trim() : ''}
          onClose={() => setAddModalOpen(false)}
          onAddMerchant={handleCreatedCustomMerchant}
        />
      )}
    </div>
  );
}
