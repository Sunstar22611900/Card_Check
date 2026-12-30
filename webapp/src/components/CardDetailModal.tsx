import { useEffect } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  ExternalLink,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { CardDetail } from '../types/creditCard';
import {
  formatAnnualFee,
  formatCardNetwork,
  getBaseRateInfo,
  getRuleConditionText,
  getRuleTitle,
} from '../utils/dataLoaders';
import { getCardExpiryStatus } from '../utils/expiry';

interface CardDetailModalProps {
  card: CardDetail | null;
  isOwned: boolean;
  onToggleOwned: (cardId: string) => void;
  onClose: () => void;
}

export function CardDetailModal({
  card,
  isOwned,
  onToggleOwned,
  onClose,
}: CardDetailModalProps) {
  useEffect(() => {
    if (!card) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [card, onClose]);

  if (!card) return null;

  const domesticBase = getBaseRateInfo(card.baseRates?.domestic);
  const overseasBase = getBaseRateInfo(card.baseRates?.overseas);
  const isConfirmed = card.status2027 === 'confirmed_2027';
  const expiry = getCardExpiryStatus(card.validPeriod);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-badges-row">
              <span className="rank-pill">熱門排行 #{card.rank}</span>
              <span className={`status-badge ${isConfirmed ? 'status-confirmed' : 'status-pending'}`}>
                {isConfirmed ? (
                  <>
                    <CheckCircle2 size={14} />
                    2027 最新公告
                  </>
                ) : (
                  <>
                    <Clock size={14} />
                    2027 尚未公告，暫列 2026H2 權益
                  </>
                )}
              </span>
              <span className="network-pill">{formatCardNetwork(card.cardNetwork)}</span>
              {expiry.status === 'expired' && (
                <span className="expiry-badge-expired">{expiry.badgeText}</span>
              )}
              {expiry.status === 'expiring_soon' && (
                <span className="expiry-badge-soon">{expiry.badgeText}</span>
              )}
            </div>
            <h2 id="card-modal-title" className="modal-title">
              <span className="bank-prefix">{card.bank}</span> {card.name}
            </h2>
            <p className="valid-period">
              適用期間：{card.validPeriod || '請見銀行公告'}
              {expiry.status === 'expired' && expiry.daysExpired !== null
                ? `（已過期 ${expiry.daysExpired} 天）`
                : ''}
            </p>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="關閉卡片詳情"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-actions-bar">
          <button
            type="button"
            className={`btn ${isOwned ? 'btn-owned' : 'btn-primary'}`}
            onClick={() => onToggleOwned(card.id)}
          >
            {isOwned ? (
              <>
                <Check size={16} />
                已在我的卡包
              </>
            ) : (
              <>
                <Plus size={16} />
                加入我的卡包
              </>
            )}
          </button>

          {card.officialUrl && (
            <a
              href={card.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline"
            >
              前往銀行官網
              <ExternalLink size={15} />
            </a>
          )}
        </div>

        <div className="modal-body">
          <section className="detail-section summary-callout">
            <div className="section-label">
              <Sparkles size={16} />
              一句話白話總結
            </div>
            <p className="summary-text">{card.summary}</p>
            {card.tags.length > 0 && (
              <div className="tag-row">
                {card.tags.map((tag) => (
                  <span key={tag} className="tag-chip">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="detail-section reward-type-box">
            <div className="section-label">
              <Coins size={16} />
              回饋形式：{card.rewardType}
            </div>
            <p className="muted-body">{card.rewardTypeNote}</p>
          </section>

          <section className="detail-section">
            <h3 className="detail-heading">國內 / 海外一般消費保底回饋</h3>
            <div className="base-rate-grid">
              <div className="base-rate-card">
                <div className="base-rate-label">國內一般消費</div>
                <div className="base-rate-value">{domesticBase.rate}%</div>
                {domesticBase.cap && <div className="base-rate-meta">上限：{domesticBase.cap}</div>}
                {domesticBase.condition && (
                  <div className="base-rate-meta">條件：{domesticBase.condition}</div>
                )}
                {domesticBase.note && <div className="base-rate-note">{domesticBase.note}</div>}
              </div>

              <div className="base-rate-card">
                <div className="base-rate-label">海外一般消費</div>
                <div className="base-rate-value">{overseasBase.rate}%</div>
                {overseasBase.cap && <div className="base-rate-meta">上限：{overseasBase.cap}</div>}
                {overseasBase.condition && (
                  <div className="base-rate-meta">條件：{overseasBase.condition}</div>
                )}
                {overseasBase.note && <div className="base-rate-note">{overseasBase.note}</div>}
              </div>
            </div>
          </section>

          <section className="detail-section">
            <h3 className="detail-heading">各通路加碼回饋表</h3>
            {card.rules.length === 0 ? (
              <p className="muted-body">此卡以一般消費保底回饋為主，無額外指定加碼條款。</p>
            ) : (
              <div className="rules-table-wrap">
                <table className="rules-table">
                  <thead>
                    <tr>
                      <th>加碼通路 / 方案</th>
                      <th>回饋率</th>
                      <th>適用支付方式</th>
                      <th>上限與低消</th>
                      <th>條件與說明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {card.rules.map((rule, index) => {
                      const title = getRuleTitle(rule);
                      const cond = getRuleConditionText(rule);
                      const hasMax =
                        typeof rule.maxRate === 'number' && rule.maxRate > rule.rate;
                      return (
                        <tr key={rule.id || `${title}-${index}`}>
                          <td>
                            <div className="rule-name-cell">{title}</div>
                            {rule.planName && (
                              <span className="plan-badge">方案：{rule.planName}</span>
                            )}
                            {rule.categories && rule.categories.length > 0 && (
                              <div className="rule-sub-cats">
                                分類：{rule.categories.join('、')}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="rate-highlight">{rule.rate}%</span>
                            {hasMax && (
                              <div className="rate-sub">最高 {rule.maxRate}%</div>
                            )}
                          </td>
                          <td>
                            <div className="payment-pills-inline">
                              {(rule.paymentMethods || []).map((pm) => (
                                <span key={pm} className="payment-pill-sm">
                                  {pm}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <div className="cap-cell">
                              <div>上限：{rule.cap || '依銀行規定'}</div>
                              {rule.minSpend && <div>低消：{rule.minSpend}</div>}
                            </div>
                          </td>
                          <td>
                            <div className="cond-cell">
                              {cond && <div>{cond}</div>}
                              {rule.note && <div className="rule-note">{rule.note}</div>}
                              {rule.exclusions && rule.exclusions.length > 0 && (
                                <div className="rule-exclusions">
                                  排除：{rule.exclusions.join('、')}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="two-col-detail">
            <section className="detail-section info-card-box">
              <div className="section-label">
                <CreditCard size={16} />
                申辦與回饋門檻
              </div>
              {card.requirements.length > 0 ? (
                <ul className="plain-list">
                  {card.requirements.map((req, idx) => (
                    <li key={idx}>{req}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted-body">無特殊額外門檻。</p>
              )}
            </section>

            <section className="detail-section pitfall-card-box">
              <div className="section-label pitfall-label">
                <ShieldAlert size={16} />
                避坑提醒（容易拿不到回饋的地雷）
              </div>
              {card.pitfalls.length > 0 ? (
                <ul className="plain-list">
                  {card.pitfalls.map((pitfall, idx) => (
                    <li key={idx}>{pitfall}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted-body">無特別排除陷阱，仍建議留意一般消費定義。</p>
              )}
            </section>
          </div>

          <section className="detail-section annual-fee-box">
            <div className="section-label">
              <AlertTriangle size={16} />
              年費說明
            </div>
            <p className="muted-body">{formatAnnualFee(card.annualFee)}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
