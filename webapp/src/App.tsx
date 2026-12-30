import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CreditCard, Flame, RefreshCw, Search, Share2, Wallet } from 'lucide-react';
import rawMerchants from './data/merchants.json';
import rawCardsDetail from './data/cards_2027.json';
import rawTop50 from './data/top50_cards.json';
import type {
  CardDetail,
  Merchant,
  RegistrationCheckMap,
  SpendLedgerEntry,
  UserCardSetting,
  UserCardSettings,
} from './types/creditCard';
import { normalizeTop50Cards } from './utils/dataLoaders';
import {
  loadRegistrationChecks,
  loadSpendLedger,
  loadUserCardSettings,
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
import { PopularCardsTab } from './components/PopularCardsTab';
import { DirectoryTab } from './components/DirectoryTab';
import { CardDetailModal } from './components/CardDetailModal';
import { DataSyncModal } from './components/DataSyncModal';
import { UserSyncModal } from './components/UserSyncModal';
import {
  clearSyncHashFromUrl,
  decodeBackupFromCode,
  extractSyncCodeFromHash,
  type UserBackupPayload,
} from './utils/userBackup';

type AppTab = 'finder' | 'wallet' | 'popular' | 'directory';

const STORAGE_KEY = 'my_credit_cards_2027';
const CUSTOM_MERCHANTS_STORAGE_KEY = 'custom_merchants_2027';

const PREFERRED_STARTER_IDS = [
  'cathay-cube',
  'taishin-richart',
  'esun-unicard',
  'sinopac-dawho',
  'ubot-jiho',
  'cathay_cube',
  'esun_unicard',
  'taishin_gogo',
  'sinopac_daway',
  'fubon_j',
  'taishin_solar_rose',
  'ctbc_line_pay',
  'hsbc_live_plus',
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
  const [activeTab, setActiveTab] = useState<AppTab>('finder');
  const [myCardIds, setMyCardIds] = useState<string[]>(loadSavedWalletIds);
  const [customMerchants, setCustomMerchants] = useState<Merchant[]>(loadCustomMerchants);
  const [cardSettings, setCardSettings] = useState<UserCardSettings>(loadUserCardSettings);
  const [regChecks, setRegChecks] = useState<RegistrationCheckMap>(loadRegistrationChecks);
  const [spendLedger, setSpendLedger] = useState<SpendLedgerEntry[]>(loadSpendLedger);
  const [selectedCardModal, setSelectedCardModal] = useState<CardDetail | null>(null);
  const [userSyncModalOpen, setUserSyncModalOpen] = useState<boolean>(false);
  const [syncModalTimestamp, setSyncModalTimestamp] = useState<string>('');
  const [pendingIncomingBackup, setPendingIncomingBackup] = useState<UserBackupPayload | null>(
    () => {
      const code = extractSyncCodeFromHash();
      if (!code) return null;
      const parsed = decodeBackupFromCode(code);
      return parsed.ok ? parsed.payload : null;
    },
  );

  const initialData = useMemo(() => loadEffectiveCards(rawCardsDetail), []);
  const [cards, setCards] = useState<CardDetail[]>(initialData.cards);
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

  // Startup auto-check when enabled and remoteUrl is configured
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
      // Ignore storage quota / private mode failures
    }
  }, [myCardIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        CUSTOM_MERCHANTS_STORAGE_KEY,
        JSON.stringify(customMerchants),
      );
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [customMerchants]);

  useEffect(() => {
    saveUserCardSettings(cardSettings);
  }, [cardSettings]);

  useEffect(() => {
    saveRegistrationChecks(regChecks);
  }, [regChecks]);

  useEffect(() => {
    saveSpendLedger(spendLedger);
  }, [spendLedger]);

  const handleSetBillingDay = (cardId: string, billingDay: number | undefined) => {
    setCardSettings((prev) => {
      const next = { ...prev };
      const updated: UserCardSetting = { ...(prev[cardId] || {}) };
      if (billingDay === undefined) {
        delete updated.billingDay;
      } else {
        updated.billingDay = billingDay;
      }
      if (
        updated.billingDay === undefined &&
        !updated.selectedNetwork &&
        !updated.selectedTransitCard &&
        !updated.selectedPlan
      ) {
        delete next[cardId];
      } else {
        next[cardId] = updated;
      }
      return next;
    });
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
      if (
        merged.billingDay === undefined &&
        !merged.selectedNetwork &&
        !merged.selectedTransitCard &&
        !merged.selectedPlan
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

  const handleImportUserBackup = (payload: UserBackupPayload) => {
    setMyCardIds(payload.myCardIds);
    setCardSettings(payload.cardSettings);
    setRegChecks(payload.regChecks);
    setSpendLedger(payload.spendLedger);
    setCustomMerchants(payload.customMerchants);
    setPendingIncomingBackup(null);
    clearSyncHashFromUrl();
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
      regChecks,
      spendLedger,
      customMerchants,
    }),
    [syncModalTimestamp, validMyCardIds, cardSettings, regChecks, spendLedger, customMerchants],
  );

  const handleToggleOwned = (cardId: string) => {
    setMyCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
    );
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
              <div className="brand-title">2027 台灣刷卡攻略</div>
              <div className="brand-subtitle hide-on-mobile">消費地點回饋試算・白話規則圖鑑</div>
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
                <span>消費地點找神卡</span>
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
                className={`nav-tab ${activeTab === 'popular' ? 'active' : ''}`}
                onClick={() => setActiveTab('popular')}
              >
                <Flame size={16} />
                <span>推薦熱門卡片</span>
              </button>

              <button
                type="button"
                className={`nav-tab ${activeTab === 'directory' ? 'active' : ''}`}
                onClick={() => setActiveTab('directory')}
              >
                <BookOpen size={16} />
                <span>卡片規則圖鑑</span>
              </button>
            </nav>

            <button
              type="button"
              className="top-sync-btn"
              onClick={openUserSyncModal}
              title="跨瀏覽器／手機電腦備份與同步我的資料"
            >
              <Share2 size={15} />
              <span className="sync-btn-label hide-on-mobile">備份同步</span>
            </button>

            <button
              type="button"
              className="top-sync-btn"
              onClick={() => {
                setSyncFeedback(null);
                setSyncModalOpen(true);
              }}
              title="查看資料效期與遠端／檔案更新"
            >
              <span className={`sync-status-dot ${syncStatusDotClass}`} aria-hidden="true" />
              <RefreshCw size={15} className={isSyncing ? 'spin-icon' : ''} />
              <span className="sync-btn-label">資料更新</span>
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
                <strong>偵測到跨裝置同步資料：</strong>
                內含 {pendingIncomingBackup.myCardIds.length} 張卡片、
                {pendingIncomingBackup.spendLedger.length} 筆速記、
                {pendingIncomingBackup.customMerchants.length} 個自訂地點（匯出於{' '}
                {new Date(pendingIncomingBackup.exportedAt).toLocaleString('zh-TW')}），是否覆寫目前瀏覽器資料？
              </div>
            </div>
            <div className="incoming-sync-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleImportUserBackup(pendingIncomingBackup)}
              >
                確認匯入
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
            regChecks={regChecks}
            spendLedger={spendLedger}
            onToggleOwned={handleToggleOwned}
            onSelectCardDetail={setSelectedCardModal}
            onGoToWallet={() => setActiveTab('popular')}
            onApplyStarterPack={handleApplyStarterPack}
            onAddCustomMerchant={handleAddCustomMerchant}
            onDeleteCustomMerchant={handleDeleteCustomMerchant}
            onOpenDataSync={() => {
              setSyncFeedback(null);
              setSyncModalOpen(true);
            }}
            onSetBillingDay={handleSetBillingDay}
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
            regChecks={regChecks}
            spendLedger={spendLedger}
            onToggleOwned={handleToggleOwned}
            onClearAll={handleClearWallet}
            onApplyStarterPack={handleApplyStarterPack}
            onSelectCardDetail={setSelectedCardModal}
            onSetBillingDay={handleSetBillingDay}
            onUpdateCardSetting={handleUpdateCardSetting}
            onToggleRegCheck={handleToggleRegCheck}
            onDeleteSpendEntry={handleDeleteSpendEntry}
            onClearCardCycleSpend={handleClearCardCycleSpend}
            onGoToPopular={() => setActiveTab('popular')}
            onOpenUserSync={openUserSyncModal}
          />
        )}

        {activeTab === 'popular' && (
          <PopularCardsTab
            cards={cards}
            myCardIds={validMyCardIds}
            onToggleOwned={handleToggleOwned}
            onApplyStarterPack={handleApplyStarterPack}
            onSelectCardDetail={setSelectedCardModal}
            onGoToWallet={() => setActiveTab('wallet')}
          />
        )}

        {activeTab === 'directory' && (
          <DirectoryTab
            cards={cards}
            top50Cards={top50Cards}
            myCardIds={validMyCardIds}
            expiredCount={expirySummary.expiredCount}
            onToggleOwned={handleToggleOwned}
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
            2027 台灣刷卡攻略｜{builtInMerchants.length} 地點
            {customMerchants.length > 0 ? `＋${customMerchants.length} 自訂` : ''}
            ・{cards.length} 張卡規則
          </span>
          <span className="footer-note hide-on-mobile">
            回饋率、上限與排除項目以各發卡銀行 2027 最新官方公告為準；「暫列 2026H2」卡片將於銀行公告後更新。
          </span>
        </div>
      </footer>

      <nav className="mobile-bottom-nav" aria-label="手機主要功能導覽">
        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'finder' ? 'active' : ''}`}
          onClick={() => setActiveTab('finder')}
        >
          <Search size={18} />
          <span>找神卡</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'wallet' ? 'active' : ''}`}
          onClick={() => setActiveTab('wallet')}
        >
          <span className="mobile-nav-icon-wrap">
            <Wallet size={18} />
            <span className="mobile-nav-badge">{validMyCardIds.length}</span>
          </span>
          <span>我的卡包</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'popular' ? 'active' : ''}`}
          onClick={() => setActiveTab('popular')}
        >
          <Flame size={18} />
          <span>熱門卡</span>
        </button>

        <button
          type="button"
          className={`mobile-nav-btn ${activeTab === 'directory' ? 'active' : ''}`}
          onClick={() => setActiveTab('directory')}
        >
          <BookOpen size={18} />
          <span>圖鑑</span>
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
