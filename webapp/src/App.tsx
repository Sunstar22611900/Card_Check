import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CreditCard, RefreshCw, Search, Share2, Wallet } from 'lucide-react';
import rawMerchants from './data/merchants.json';
import rawCardsDetail from './data/cards_2027.json';
import rawTop50 from './data/top50_cards.json';
import type {
  BankBillingDays,
  CardDetail,
  Merchant,
  PaymentMethod,
  RegistrationCheckMap,
  SpendLedgerEntry,
  UserCardSetting,
  UserCardSettings,
} from './types/creditCard';
import { normalizeTop50Cards } from './utils/dataLoaders';
import {
  deriveBankBillingDaysFromCardSettings,
  getCardNetworks,
  getCardPlanOptions,
  getCardTierOptions,
  getCardTransitOptions,
  loadBankBillingDays,
  loadPreferredPayments,
  loadRegistrationChecks,
  loadSpendLedger,
  loadUserCardSettings,
  saveBankBillingDays,
  savePreferredPayments,
  saveRegistrationChecks,
  saveSpendLedger,
  saveUserCardSettings,
} from './utils/userTracking';
import { summarizeCardsExpiry } from './utils/expiry';
import {
  DEFAULT_REMOTE_CARDS_URL,
  fetchAndCacheRemoteCards,
  importCardsJsonFile,
  loadEffectiveCards,
  resetToBuiltinCards,
  saveSyncMeta,
  type DataSyncMeta,
} from './utils/dataSync';
import { FinderTab } from './components/FinderTab';
import { WalletTab } from './components/WalletTab';
import { DirectoryTab } from './components/DirectoryTab';
import { CardDetailModal } from './components/CardDetailModal';
import { CardQuickSetupModal } from './components/CardQuickSetupModal';
import { DataSyncModal } from './components/DataSyncModal';
import { UserSyncModal } from './components/UserSyncModal';
import {
  clearSyncHashFromUrl,
  decodeBackupFromCodeAsync,
  extractSyncCodeFromHash,
  mergeUserBackups,
  type UserBackupPayload,
} from './utils/userBackup';

type AppTab = 'finder' | 'wallet' | 'directory';

const STORAGE_KEY = 'my_credit_cards_2027';
const CUSTOM_MERCHANTS_STORAGE_KEY = 'custom_merchants_2027';

const PREFERRED_STARTER_IDS = [
  'cathay-cube',
  'taishin-richart',
  'esun-unicard',
  'sinopac-dawho',
  'ubot-jiho',
];

function loadSavedWalletIds(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

function loadCustomMerchants(): Merchant[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_MERCHANTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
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
        locationRestrictionNote:
          typeof m.locationRestrictionNote === 'string' && m.locationRestrictionNote.trim()
            ? m.locationRestrictionNote.trim()
            : undefined,
        isCustom: true,
      }));
  } catch {
    return [];
  }
}

export function App() {
  const initialData = useMemo(() => loadEffectiveCards(rawCardsDetail), []);
  const [cards, setCards] = useState<CardDetail[]>(initialData.cards);
  const [activeTab, setActiveTab] = useState<AppTab>('finder');
  const [myCardIds, setMyCardIds] = useState<string[]>(loadSavedWalletIds);
  const [customMerchants, setCustomMerchants] = useState<Merchant[]>(loadCustomMerchants);
  const [cardSettings, setCardSettings] = useState<UserCardSettings>(loadUserCardSettings);
  const [bankBillingDays, setBankBillingDays] = useState<BankBillingDays>(() =>
    loadBankBillingDays(initialData.cards, loadUserCardSettings()),
  );
  const [regChecks, setRegChecks] = useState<RegistrationCheckMap>(loadRegistrationChecks);
  const [spendLedger, setSpendLedger] = useState<SpendLedgerEntry[]>(loadSpendLedger);
  const [preferredPayments, setPreferredPayments] = useState<PaymentMethod[]>(loadPreferredPayments);
  const [selectedCardModal, setSelectedCardModal] = useState<CardDetail | null>(null);
  const [quickSetupCard, setQuickSetupCard] = useState<CardDetail | null>(null);
  const [userSyncModalOpen, setUserSyncModalOpen] = useState<boolean>(false);
  const [syncModalTimestamp, setSyncModalTimestamp] = useState<string>('');
  const [pendingIncomingBackup, setPendingIncomingBackup] = useState<UserBackupPayload | null>(
    null,
  );

  useEffect(() => {
    const code = extractSyncCodeFromHash();
    if (!code) return;
    let cancelled = false;
    decodeBackupFromCodeAsync(code).then((parsed) => {
      if (!cancelled && parsed.ok) {
        setPendingIncomingBackup(parsed.payload);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const [syncMeta, setSyncMeta] = useState<DataSyncMeta>(initialData.meta);
  const [syncModalOpen, setSyncModalOpen] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const builtInMerchants = useMemo(() => rawMerchants as Merchant[], []);
  const allMerchants = useMemo(
    () => [...customMerchants, ...builtInMerchants],
    [customMerchants, builtInMerchants],
  );
  const top50Cards = useMemo(() => normalizeTop50Cards(rawTop50), []);
  const expirySummary = useMemo(() => summarizeCardsExpiry(cards), [cards]);

  const validCardIdSet = useMemo(() => new Set(cards.map((c) => c.id)), [cards]);

  const validMyCardIds = useMemo(
    () => myCardIds.filter((id) => validCardIdSet.has(id)),
    [myCardIds, validCardIdSet],
  );

  useEffect(() => {
    if (!initialData.meta.autoCheckOnStartup || !initialData.meta.remoteUrl.trim()) {
      return;
    }

    let cancelled = false;
    fetchAndCacheRemoteCards(initialData.meta.remoteUrl, initialData.meta).then((result) => {
      if (cancelled) return;
      setSyncMeta(result.meta);
      if (result.ok) {
        setCards(result.cards);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [initialData.meta]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(myCardIds));
    } catch {
      // Ignore storage quota failures
    }
  }, [myCardIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CUSTOM_MERCHANTS_STORAGE_KEY,
        JSON.stringify(customMerchants),
      );
    } catch {
      // Ignore storage quota failures
    }
  }, [customMerchants]);

  useEffect(() => {
    saveUserCardSettings(cardSettings);
  }, [cardSettings]);

  useEffect(() => {
    saveBankBillingDays(bankBillingDays);
  }, [bankBillingDays]);

  useEffect(() => {
    saveRegistrationChecks(regChecks);
  }, [regChecks]);

  useEffect(() => {
    saveSpendLedger(spendLedger);
  }, [spendLedger]);

  useEffect(() => {
    savePreferredPayments(preferredPayments);
  }, [preferredPayments]);

  const handleTogglePreferredPayment = (pm: PaymentMethod) => {
    setPreferredPayments((prev) =>
      prev.includes(pm) ? prev.filter((item) => item !== pm) : [...prev, pm],
    );
  };

  const handleSetPreferredPayments = (list: PaymentMethod[]) => {
    setPreferredPayments(list);
  };

  const handleSetBankBillingDay = (bank: string, billingDay: number | undefined) => {
    setBankBillingDays((prev) => {
      const next = { ...prev };
      if (billingDay === undefined) {
        delete next[bank];
      } else {
        next[bank] = billingDay;
      }
      return next;
    });

    // 清理同銀行卡片舊版逐卡 billingDay，避免清除銀行結帳日後退回舊設定
    const bankCardIds = cards.filter((c) => c.bank === bank).map((c) => c.id);
    if (bankCardIds.length > 0) {
      setCardSettings((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const cid of bankCardIds) {
          const existing = prev[cid];
          if (existing && existing.billingDay !== undefined) {
            changed = true;
            const updated: UserCardSetting = { ...existing };
            delete updated.billingDay;
            if (
              !updated.selectedNetwork &&
              !updated.selectedTransitCard &&
              !updated.selectedPlan &&
              !updated.selectedTier
            ) {
              delete next[cid];
            } else {
              next[cid] = updated;
            }
          }
        }
        return changed ? next : prev;
      });
    }
  };

  const handleUpdateCardSetting = (
    cardId: string,
    patch: Partial<UserCardSetting>,
  ) => {
    setCardSettings((prev) => {
      const next = { ...prev };
      const merged: UserCardSetting = { ...(prev[cardId] || {}), ...patch };
      if (merged.billingDay === undefined) delete merged.billingDay;
      if (!merged.selectedNetwork) delete merged.selectedNetwork;
      if (!merged.selectedTransitCard) delete merged.selectedTransitCard;
      if (!merged.selectedPlan) delete merged.selectedPlan;
      if (!merged.selectedTier) delete merged.selectedTier;
      if (
        merged.billingDay === undefined &&
        !merged.selectedNetwork &&
        !merged.selectedTransitCard &&
        !merged.selectedPlan &&
        !merged.selectedTier
      ) {
        delete next[cardId];
      } else {
        next[cardId] = merged;
      }
      return next;
    });
  };

  const handleToggleRegCheck = (periodKey: string) => {
    setRegChecks((prev) => ({
      ...prev,
      [periodKey]: !prev[periodKey],
    }));
  };

  const handleAddSpendEntry = (entry: Omit<SpendLedgerEntry, 'id'>) => {
    const newEntry: SpendLedgerEntry = {
      ...entry,
      id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    };
    setSpendLedger((prev) => [newEntry, ...prev]);
  };

  const handleDeleteSpendEntry = (entryId: string) => {
    setSpendLedger((prev) => prev.filter((item) => item.id !== entryId));
  };

  const handleClearCardCycleSpend = (cardId: string, cycleKey: string) => {
    setSpendLedger((prev) =>
      prev.filter((item) => !(item.cardId === cardId && item.cycleKey === cycleKey)),
    );
  };

  const openUserSyncModal = () => {
    setSyncModalTimestamp(new Date().toISOString());
    setUserSyncModalOpen(true);
  };

  const currentBackupPayload = useMemo<UserBackupPayload>(
    () => ({
      version: 1,
      exportedAt: syncModalTimestamp,
      myCardIds: validMyCardIds,
      cardSettings,
      bankBillingDays,
      regChecks,
      spendLedger,
      customMerchants,
      preferredPayments,
    }),
    [
      syncModalTimestamp,
      validMyCardIds,
      cardSettings,
      bankBillingDays,
      regChecks,
      spendLedger,
      customMerchants,
      preferredPayments,
    ],
  );

  const handleImportUserBackup = (
    incoming: UserBackupPayload,
    mode: 'merge' | 'overwrite',
  ) => {
    const finalPayload =
      mode === 'merge' ? mergeUserBackups(currentBackupPayload, incoming) : incoming;
    setMyCardIds(finalPayload.myCardIds);
    setCardSettings(finalPayload.cardSettings);
    const nextBankBillingDays = deriveBankBillingDaysFromCardSettings(
      cards,
      finalPayload.cardSettings,
      finalPayload.bankBillingDays || {},
    );
    setBankBillingDays(nextBankBillingDays);
    setRegChecks(finalPayload.regChecks);
    setSpendLedger(finalPayload.spendLedger);
    setCustomMerchants(finalPayload.customMerchants);
    if (finalPayload.preferredPayments) {
      setPreferredPayments(finalPayload.preferredPayments);
    }
    setPendingIncomingBackup(null);
    clearSyncHashFromUrl();
  };

  const handleToggleOwned = (cardId: string) => {
    if (myCardIds.includes(cardId)) {
      setMyCardIds((prev) => prev.filter((id) => id !== cardId));
      return;
    }

    const targetCard = cards.find((c) => c.id === cardId);
    if (targetCard) {
      const hasOptions =
        getCardNetworks(targetCard).length > 1 ||
        getCardTransitOptions(targetCard).length > 1 ||
        getCardTierOptions(targetCard).length > 0 ||
        getCardPlanOptions(targetCard).length > 0;
      if (hasOptions) {
        setQuickSetupCard(targetCard);
        return;
      }
    }

    setMyCardIds((prev) => [...prev, cardId]);
  };

  const handleConfirmQuickSetup = (
    cardId: string,
    setting: Partial<UserCardSetting>,
  ) => {
    setMyCardIds((prev) => (prev.includes(cardId) ? prev : [...prev, cardId]));
    if (Object.keys(setting).length > 0) {
      handleUpdateCardSetting(cardId, setting);
    }
    setQuickSetupCard(null);
  };

  const handleSkipQuickSetup = (cardId: string) => {
    setMyCardIds((prev) => (prev.includes(cardId) ? prev : [...prev, cardId]));
    setQuickSetupCard(null);
  };

  const handleClearWallet = () => {
    setMyCardIds([]);
  };

  const handleApplyStarterPack = () => {
    const availableIds = new Set(cards.map((c) => c.id));
    const picked: string[] = [];

    for (const id of PREFERRED_STARTER_IDS) {
      if (availableIds.has(id) && picked.length < 5) {
        picked.push(id);
      }
    }

    if (picked.length < Math.min(4, cards.length)) {
      for (const card of cards) {
        if (!picked.includes(card.id) && picked.length < Math.min(5, cards.length)) {
          picked.push(card.id);
        }
      }
    }

    setMyCardIds((prev) => Array.from(new Set([...prev, ...picked])));
  };

  const handleAddCustomMerchant = (merchant: Merchant) => {
    setCustomMerchants((prev) => [merchant, ...prev]);
  };

  const handleDeleteCustomMerchant = (merchantId: string) => {
    setCustomMerchants((prev) => prev.filter((m) => m.id !== merchantId));
  };

  const handleSaveSyncSettings = (remoteUrl: string, autoCheckOnStartup: boolean) => {
    const nextMeta: DataSyncMeta = {
      ...syncMeta,
      remoteUrl: remoteUrl.trim() || DEFAULT_REMOTE_CARDS_URL,
      autoCheckOnStartup,
    };
    setSyncMeta(nextMeta);
    saveSyncMeta(nextMeta);
    setSyncFeedback({ type: 'success', text: '已儲存遠端更新設定。' });
  };

  const handleCheckRemoteNow = async (remoteUrl: string, autoCheckOnStartup: boolean) => {
    setIsSyncing(true);
    setSyncFeedback(null);
    const updatedBaseMeta: DataSyncMeta = {
      ...syncMeta,
      remoteUrl: remoteUrl.trim() || DEFAULT_REMOTE_CARDS_URL,
      autoCheckOnStartup,
    };
    const result = await fetchAndCacheRemoteCards(updatedBaseMeta.remoteUrl, updatedBaseMeta);
    setIsSyncing(false);
    setSyncMeta(result.meta);
    if (result.ok) {
      setCards(result.cards);
      setSyncFeedback({ type: 'success', text: result.message });
    } else {
      setSyncFeedback({ type: 'error', text: result.error });
    }
  };

  const handleImportFile = async (file: File) => {
    setIsSyncing(true);
    setSyncFeedback(null);
    const result = await importCardsJsonFile(file, syncMeta);
    setIsSyncing(false);
    setSyncMeta(result.meta);
    if (result.ok) {
      setCards(result.cards);
      setSyncFeedback({ type: 'success', text: result.message });
    } else {
      setSyncFeedback({ type: 'error', text: result.error });
    }
  };

  const handleResetBuiltin = () => {
    const restored = resetToBuiltinCards(rawCardsDetail, syncMeta);
    setCards(restored.cards);
    setSyncMeta(restored.meta);
    setSyncFeedback({
      type: 'success',
      text: `已還原為網站內建版本（共 ${restored.cards.length} 張卡片）。`,
    });
  };

  const syncStatusDotClass =
    expirySummary.expiredCount > 0
      ? 'dot-expired'
      : expirySummary.expiringSoonCount > 0
        ? 'dot-soon'
        : syncMeta.sourceType !== 'builtin'
          ? 'dot-synced'
          : 'dot-builtin';

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="top-nav-inner">
          <div className="brand-block">
            <div className="brand-logo" aria-hidden="true">
              <CreditCard size={20} />
            </div>
            <div>
              <div className="brand-title">2027 刷卡不踩雷</div>
              <div className="brand-subtitle hide-on-mobile">結帳秒查神卡・一般消費者白話版</div>
            </div>
          </div>

          <div className="top-nav-controls">
            <nav className="nav-tabs" aria-label="主要功能頁籤">
              <button
                type="button"
                className={`nav-tab ${activeTab === 'finder' ? 'active' : ''}`}
                onClick={() => setActiveTab('finder')}
              >
                <Search size={16} />
                <span>找神卡</span>
              </button>

              <button
                type="button"
                className={`nav-tab ${activeTab === 'wallet' ? 'active' : ''}`}
                onClick={() => setActiveTab('wallet')}
              >
                <Wallet size={16} />
                <span>我的卡包</span>
                <span className="nav-badge">{validMyCardIds.length}</span>
              </button>

              <button
                type="button"
                className={`nav-tab ${activeTab === 'directory' ? 'active' : ''}`}
                onClick={() => setActiveTab('directory')}
              >
                <BookOpen size={16} />
                <span>找新卡 / 圖鑑</span>
              </button>
            </nav>

            <button
              type="button"
              className="top-sync-btn"
              onClick={openUserSyncModal}
              title="跨瀏覽器／手機電腦備份與同步我的資料"
            >
              <Share2 size={15} />
              <span className="sync-btn-label hide-on-mobile">同步備份</span>
            </button>

            <button
              type="button"
              className="top-sync-btn"
              onClick={() => {
                setSyncFeedback(null);
                setSyncModalOpen(true);
              }}
              title="查看卡片權益更新與效期"
            >
              <span className={`sync-status-dot ${syncStatusDotClass}`} aria-hidden="true" />
              <RefreshCw size={15} className={isSyncing ? 'spin-icon' : ''} />
              <span className="sync-btn-label">優惠更新</span>
              {expirySummary.expiredCount > 0 && (
                <span className="sync-expired-pill">{expirySummary.expiredCount}</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {pendingIncomingBackup && (
          <div className="incoming-sync-banner" role="alert">
            <div className="incoming-sync-text">
              <Share2 size={18} />
              <div>
                <strong>收到其他裝置傳來的資料：</strong>
                含 {pendingIncomingBackup.myCardIds.length} 張卡片、
                {pendingIncomingBackup.spendLedger.length} 筆速記、
                {pendingIncomingBackup.customMerchants.length} 個自訂地點。
              </div>
            </div>
            <div className="incoming-sync-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleImportUserBackup(pendingIncomingBackup, 'merge')}
              >
                智慧合併（保留兩邊）
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => handleImportUserBackup(pendingIncomingBackup, 'overwrite')}
              >
                完全覆寫
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setPendingIncomingBackup(null);
                  clearSyncHashFromUrl();
                }}
              >
                略過
              </button>
            </div>
          </div>
        )}

        {activeTab === 'finder' && (
          <FinderTab
            merchants={allMerchants}
            customMerchants={customMerchants}
            cards={cards}
            myCardIds={validMyCardIds}
            expiredCount={expirySummary.expiredCount}
            cardSettings={cardSettings}
            bankBillingDays={bankBillingDays}
            regChecks={regChecks}
            spendLedger={spendLedger}
            preferredPayments={preferredPayments}
            onToggleOwned={handleToggleOwned}
            onSelectCardDetail={setSelectedCardModal}
            onGoToDirectory={() => setActiveTab('directory')}
            onGoToWallet={() => setActiveTab('wallet')}
            onApplyStarterPack={handleApplyStarterPack}
            onAddCustomMerchant={handleAddCustomMerchant}
            onDeleteCustomMerchant={handleDeleteCustomMerchant}
            onOpenDataSync={() => {
              setSyncFeedback(null);
              setSyncModalOpen(true);
            }}
            onSetBankBillingDay={handleSetBankBillingDay}
            onUpdateCardSetting={handleUpdateCardSetting}
            onToggleRegCheck={handleToggleRegCheck}
            onAddSpendEntry={handleAddSpendEntry}
          />
        )}

        {activeTab === 'wallet' && (
          <WalletTab
            cards={cards}
            myCardIds={validMyCardIds}
            cardSettings={cardSettings}
            bankBillingDays={bankBillingDays}
            regChecks={regChecks}
            spendLedger={spendLedger}
            preferredPayments={preferredPayments}
            onTogglePreferredPayment={handleTogglePreferredPayment}
            onSetPreferredPayments={handleSetPreferredPayments}
            onToggleOwned={handleToggleOwned}
            onClearAll={handleClearWallet}
            onApplyStarterPack={handleApplyStarterPack}
            onSelectCardDetail={setSelectedCardModal}
            onSetBankBillingDay={handleSetBankBillingDay}
            onUpdateCardSetting={handleUpdateCardSetting}
            onToggleRegCheck={handleToggleRegCheck}
            onDeleteSpendEntry={handleDeleteSpendEntry}
            onClearCardCycleSpend={handleClearCardCycleSpend}
            onGoToDirectory={() => setActiveTab('directory')}
            onOpenUserSync={openUserSyncModal}
          />
        )}

        {activeTab === 'directory' && (
          <DirectoryTab
            cards={cards}
            top50Cards={top50Cards}
            myCardIds={validMyCardIds}
            expiredCount={expirySummary.expiredCount}
            onToggleOwned={handleToggleOwned}
            onApplyStarterPack={handleApplyStarterPack}
            onSelectCardDetail={setSelectedCardModal}
            onOpenDataSync={() => {
              setSyncFeedback(null);
              setSyncModalOpen(true);
            }}
          />
        )}
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <span>
            2027 刷卡不踩雷｜{builtInMerchants.length} 地點・{cards.length} 張卡白話攻略
          </span>
          <span className="footer-note hide-on-mobile">
            回饋與限制以各發卡銀行 2027 最新官方公告為準。
          </span>
        </div>
      </footer>

      <nav className="mobile-bottom-nav" aria-label="手機主要功能導覽">
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'finder' ? 'active' : ''}`}
          onClick={() => setActiveTab('finder')}
        >
          <Search size={19} />
          <span>找神卡</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'wallet' ? 'active' : ''}`}
          onClick={() => setActiveTab('wallet')}
        >
          <span className="mobile-nav-icon-wrap">
            <Wallet size={19} />
            <span className="mobile-nav-badge">{validMyCardIds.length}</span>
          </span>
          <span>我的卡包</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'directory' ? 'active' : ''}`}
          onClick={() => setActiveTab('directory')}
        >
          <BookOpen size={19} />
          <span>找新卡/圖鑑</span>
        </button>
      </nav>

      <CardDetailModal
        card={selectedCardModal}
        isOwned={
          selectedCardModal ? validMyCardIds.includes(selectedCardModal.id) : false
        }
        onToggleOwned={handleToggleOwned}
        onClose={() => setSelectedCardModal(null)}
      />

      {quickSetupCard && (
        <CardQuickSetupModal
          card={quickSetupCard}
          initialSetting={cardSettings[quickSetupCard.id]}
          onConfirm={handleConfirmQuickSetup}
          onSkip={handleSkipQuickSetup}
        />
      )}

      {syncModalOpen && (
        <DataSyncModal
          meta={syncMeta}
          expirySummary={expirySummary}
          isSyncing={isSyncing}
          feedbackMessage={syncFeedback}
          onClose={() => setSyncModalOpen(false)}
          onSaveSettings={handleSaveSyncSettings}
          onCheckRemoteNow={handleCheckRemoteNow}
          onImportFile={handleImportFile}
          onResetBuiltin={handleResetBuiltin}
        />
      )}

      {userSyncModalOpen && (
        <UserSyncModal
          payload={currentBackupPayload}
          onImportPayload={handleImportUserBackup}
          onClose={() => setUserSyncModalOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
