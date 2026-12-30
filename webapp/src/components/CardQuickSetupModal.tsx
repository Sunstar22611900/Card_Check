import { useMemo, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import type {
  CardDetail,
  TransitCardType,
  UserCardSetting,
} from '../types/creditCard';
import {
  getCardNetworks,
  getCardPlanOptions,
  getCardTierOptions,
  getCardTransitOptions,
} from '../utils/userTracking';

interface CardQuickSetupModalProps {
  card: CardDetail;
  initialSetting?: UserCardSetting;
  onConfirm: (cardId: string, setting: Partial<UserCardSetting>) => void;
  onSkip: (cardId: string) => void;
}

export function CardQuickSetupModal({
  card,
  initialSetting,
  onConfirm,
  onSkip,
}: CardQuickSetupModalProps) {
  const networks = useMemo(() => getCardNetworks(card), [card]);
  const transitOpts = useMemo(() => getCardTransitOptions(card), [card]);
  const tierOpts = useMemo(() => getCardTierOptions(card), [card]);
  const planOpts = useMemo(() => getCardPlanOptions(card), [card]);

  const [selectedNetwork, setSelectedNetwork] = useState<string>(
    initialSetting?.selectedNetwork || networks[0] || '',
  );
  const [selectedTransitCard, setSelectedTransitCard] = useState<TransitCardType>(
    initialSetting?.selectedTransitCard || transitOpts[0] || '無交通卡',
  );
  const [selectedTier, setSelectedTier] = useState<string>(
    initialSetting?.selectedTier ||
      tierOpts.find((t) => t.isDefault)?.name ||
      tierOpts[0]?.name ||
      '',
  );
  const [selectedPlan, setSelectedPlan] = useState<string>(
    initialSetting?.selectedPlan || '',
  );

  const handleConfirm = () => {
    const patch: Partial<UserCardSetting> = {};
    if (networks.length > 1 && selectedNetwork) {
      patch.selectedNetwork = selectedNetwork;
    }
    if (transitOpts.length > 1 && selectedTransitCard) {
      patch.selectedTransitCard = selectedTransitCard;
    }
    if (tierOpts.length > 0 && selectedTier) {
      patch.selectedTier = selectedTier;
    }
    if (planOpts.length > 0 && selectedPlan) {
      patch.selectedPlan = selectedPlan;
    }
    onConfirm(card.id, patch);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-setup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onSkip(card.id);
      }}
    >
      <div className="modal-panel quick-setup-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="quick-setup-title" className="modal-title">
              <Sparkles size={19} className="inline-title-icon" />
              加入 {card.bank} {card.name}
            </h2>
            <p className="modal-period">
              10 秒快速確認你手上的版本（不確定可直接按「先用預設加入」）
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={() => onSkip(card.id)}
            aria-label="關閉"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body quick-setup-body">
          {networks.length > 1 && (
            <div className="quick-setup-group">
              <div className="quick-setup-label">1. 你這張卡是什麼卡別？</div>
              <div className="quick-pill-row">
                {networks.map((net) => (
                  <button
                    key={net}
                    type="button"
                    className={`quick-choice-pill ${
                      selectedNetwork === net ? 'active' : ''
                    }`}
                    onClick={() => setSelectedNetwork(net)}
                  >
                    {net}
                  </button>
                ))}
              </div>
            </div>
          )}

          {transitOpts.length > 1 && (
            <div className="quick-setup-group">
              <div className="quick-setup-label">
                {networks.length > 1 ? '2. ' : '1. '}有附帶什麼交通卡？
              </div>
              <div className="quick-pill-row">
                {transitOpts.map((tr) => (
                  <button
                    key={tr}
                    type="button"
                    className={`quick-choice-pill ${
                      selectedTransitCard === tr ? 'active' : ''
                    }`}
                    onClick={() => setSelectedTransitCard(tr)}
                  >
                    {tr}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tierOpts.length > 0 && (
            <div className="quick-setup-group">
              <div className="quick-setup-label">
                你符合哪一個{card.tierLabel || '優惠條件'}？
              </div>
              <div className="quick-tier-col">
                {tierOpts.map((tier) => (
                  <button
                    key={tier.name}
                    type="button"
                    className={`quick-tier-btn ${
                      selectedTier === tier.name ? 'active' : ''
                    }`}
                    onClick={() => setSelectedTier(tier.name)}
                  >
                    <span>{tier.label}</span>
                    {selectedTier === tier.name && <Check size={16} />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {planOpts.length > 0 && (
            <div className="quick-setup-group">
              <div className="quick-setup-label">平時常切哪個方案？（可不選，讓系統自動挑最高）</div>
              <select
                className="form-input"
                value={selectedPlan}
                onChange={(e) => setSelectedPlan(e.target.value)}
              >
                <option value="">不限制（查詢時自動挑最高方案）</option>
                {planOpts.map((pl) => (
                  <option key={pl.name} value={pl.name}>
                    {pl.label || pl.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="quick-setup-footer">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => onSkip(card.id)}
          >
            先用預設加入
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleConfirm}
          >
            <Check size={16} />
            完成加入卡包
          </button>
        </div>
      </div>
    </div>
  );
}
