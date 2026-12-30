import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DATA_DIR = path.join(ROOT_DIR, 'data');
const WEBAPP_DATA_DIR = path.join(ROOT_DIR, 'webapp', 'src', 'data');
const WEBAPP_PUBLIC_DIR = path.join(ROOT_DIR, 'webapp', 'public');

const CARDS_PATH = path.join(DATA_DIR, 'cards_2027.json');
const TOP50_PATH = path.join(DATA_DIR, 'top50_cards.json');
const MERCHANTS_PATH = path.join(DATA_DIR, 'merchants.json');
const REPORT_PATH = path.join(DATA_DIR, 'expiry_report.md');

const ALLOWED_STATUS = new Set(['confirmed_2027', 'pending_2027_using_2026h2']);
const ALLOWED_PAYMENTS = new Set([
  '實體刷卡',
  'Apple Pay',
  'Google Pay',
  'LINE Pay',
  '街口支付',
  '全支付',
  '台灣 Pay',
  '悠遊付',
  'icash Pay',
  'OPEN錢包',
  'FamiPay',
  'PX Pay',
  '線上刷卡',
  'QUICPay',
  '悠遊卡',
]);
const ALLOWED_CATEGORIES = new Set([
  '一般消費',
  '速食',
  '餐飲',
  '咖啡',
  '外送',
  '超商',
  '超市量販',
  '網購',
  '行動支付',
  '交通',
  '加油',
  '百貨',
  '藥妝',
  '3C家電',
  '影音訂閱',
  '海外一般',
  '日本旅遊',
  '韓國旅遊',
  '保費',
  '繳費',
]);

function getTaipeiToday() {
  const nowStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  const [y, m, d] = nowStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

function buildValidDate(year, month, day) {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

function parseValidPeriodEndDate(validPeriod) {
  if (!validPeriod || typeof validPeriod !== 'string') return null;

  const fullMatches = [];
  for (const m of validPeriod.matchAll(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/g)) {
    const dt = buildValidDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (dt) fullMatches.push(dt);
  }
  for (const m of validPeriod.matchAll(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g)) {
    const dt = buildValidDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (dt) fullMatches.push(dt);
  }
  if (fullMatches.length > 0) return fullMatches[fullMatches.length - 1];

  const ymMatches = [];
  for (const m of validPeriod.matchAll(/(\d{4})(?:[./-](\d{1,2})(?![./-]\d)|\s*年\s*(\d{1,2})\s*月(?!\s*\d))/g)) {
    const y = Number(m[1]);
    const mo = Number(m[2] || m[3]);
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12) {
      ymMatches.push(new Date(y, mo, 0));
    }
  }
  if (ymMatches.length > 0) return ymMatches[ymMatches.length - 1];

  const halfMatches = [];
  for (const m of validPeriod.matchAll(/(\d{4})\s*(?:([Hh])([12])|(上半年)|(下半年))/g)) {
    const y = Number(m[1]);
    const isH1 = m[3] === '1' || Boolean(m[4]);
    halfMatches.push(new Date(y, isH1 ? 5 : 11, isH1 ? 30 : 31));
  }
  if (halfMatches.length > 0) return halfMatches[halfMatches.length - 1];

  return null;
}

function classifyExpiry(card, today) {
  const endDate = parseValidPeriodEndDate(card.validPeriod);
  if (!endDate) {
    return { status: 'unknown', endDate: null, endDateStr: '未解析', diffDays: null };
  }
  const diffDays = Math.round((endDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) {
    return { status: 'expired', endDate, endDateStr: formatYMD(endDate), diffDays };
  }
  if (diffDays <= 30) {
    return { status: 'expiring_soon', endDate, endDateStr: formatYMD(endDate), diffDays };
  }
  return { status: 'active', endDate, endDateStr: formatYMD(endDate), diffDays };
}

function validateCardObject(card, expectedTemplate) {
  if (!card || typeof card !== 'object') return '卡片不是物件';
  if (card.id !== expectedTemplate.id) return `id 不符 (${card.id} !== ${expectedTemplate.id})`;
  if (card.rank !== expectedTemplate.rank) return `rank 不符 (${card.rank})`;
  if (!card.bank || !card.name) return '缺少 bank 或 name';
  if (!ALLOWED_STATUS.has(card.status2027)) return `status2027 無效: ${card.status2027}`;
  if (typeof card.validPeriod !== 'string' || !card.validPeriod.trim()) return '缺少 validPeriod';
  if (typeof card.officialUrl !== 'string' || !card.officialUrl.startsWith('http')) return 'officialUrl 無效';
  if (typeof card.summary !== 'string' || !card.summary.trim()) return '缺少 summary';
  if (!Array.isArray(card.requirements) || !Array.isArray(card.pitfalls)) return 'requirements 或 pitfalls 須為陣列';
  if (!card.baseRates || card.baseRates.domestic === undefined || card.baseRates.overseas === undefined) {
    return '缺少 baseRates.domestic 或 overseas';
  }
  if (!Array.isArray(card.rules) || card.rules.length === 0) return 'rules 須為非空陣列';

  for (const r of card.rules) {
    if (typeof r.rate !== 'number' || Number.isNaN(r.rate)) return `rule "${r.title}" rate 須為數字`;
    if (r.maxRate !== undefined && (typeof r.maxRate !== 'number' || Number.isNaN(r.maxRate))) {
      return `rule "${r.title}" maxRate 須為數字`;
    }
    if (!Array.isArray(r.paymentMethods) || r.paymentMethods.length === 0) {
      return `rule "${r.title}" paymentMethods 須為非空陣列`;
    }
    for (const pm of r.paymentMethods) {
      if (!ALLOWED_PAYMENTS.has(pm)) return `rule "${r.title}" 含未定義支付方式: ${pm}`;
    }
    if (Array.isArray(r.categories)) {
      for (const cat of r.categories) {
        if (!ALLOWED_CATEGORIES.has(cat)) return `rule "${r.title}" 含未定義分類: ${cat}`;
      }
    }
  }
  return null;
}

function extractJsonObject(text) {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('找不到合法 JSON 物件邊界');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

async function refreshCardWithGemini(card, apiKey, todayStr) {
  const prompt = `今天是 ${todayStr}。請查詢台灣銀行官網最新信用卡權益資訊，核對並更新以下信用卡的權益JSON資料（只允許查詢官方網站或可靠銀行公告，若官網尚未公告新期權益則維持原本的 status2027 與權益勿憑空編造）：

銀行：${card.bank}
卡片：${card.name}
官網參考：${card.officialUrl}
目前暫存資料：
${JSON.stringify(card, null, 2)}

請嚴格遵守以下規格回傳「一個」JSON 物件：
1. 若官網已公布更新的有效期限與規則，請更新 validPeriod、summary、requirements、pitfalls、baseRates、rules，並將 status2027 設為 "confirmed_2027"（注意 2027 年若進入下一期如 2027H2 也要據實反映）。
2. 若官網依然尚未公告新期（僅有舊期公告），請回傳 {"noUpdateAvailable": true}。
3. 回傳完整卡片物件時，必須保留 id="${card.id}", rank=${card.rank}, bank="${card.bank}", name="${card.name}"。
4. rate 與 maxRate 必須為數字；paymentMethods 只能從 [${Array.from(ALLOWED_PAYMENTS).join(', ')}] 挑選；categories 只能從 [${Array.from(ALLOWED_CATEGORIES).join(', ')}] 挑選。
5. 只輸出 JSON，不要有任何額外說明文字。`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.1 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
  if (!rawText.trim()) {
    throw new Error('Gemini API 回傳空內容');
  }

  const parsed = extractJsonObject(rawText);
  if (parsed.noUpdateAvailable === true) {
    return { updated: false, reason: '官網尚無更新版本' };
  }

  const validationErr = validateCardObject(parsed, card);
  if (validationErr) {
    throw new Error(`回傳 Schema 驗證失敗: ${validationErr}`);
  }

  return { updated: true, card: parsed };
}

function writeIfChanged(targetPath, content) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  if (fs.existsSync(targetPath)) {
    const current = fs.readFileSync(targetPath, 'utf8');
    if (current === content) return false;
  }
  fs.writeFileSync(targetPath, content, 'utf8');
  return true;
}

async function main() {
  const today = getTaipeiToday();
  const todayStr = formatYMD(today);

  const top50 = JSON.parse(fs.readFileSync(TOP50_PATH, 'utf8'));
  const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));
  const merchants = JSON.parse(fs.readFileSync(MERCHANTS_PATH, 'utf8'));

  if (!Array.isArray(top50) || top50.length < 50) {
    throw new Error(`top50_cards.json 筆數異常: ${top50?.length}`);
  }
  if (!Array.isArray(cards) || cards.length === 0) {
    throw new Error('cards_2027.json 格式錯誤或為空');
  }
  if (!Array.isArray(merchants) || merchants.length === 0) {
    throw new Error('merchants.json 格式錯誤或為空');
  }

  for (let i = 0; i < cards.length; i += 1) {
    const err = validateCardObject(cards[i], top50[i] || cards[i]);
    if (err) {
      throw new Error(`卡片資料驗證失敗 (${cards[i]?.id}): ${err}`);
    }
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const autoUpdateLog = [];

  if (geminiKey) {
    for (let i = 0; i < cards.length; i += 1) {
      const card = cards[i];
      const info = classifyExpiry(card, today);
      const needsRefresh =
        info.status === 'expired' || card.status2027 === 'pending_2027_using_2026h2';

      if (!needsRefresh) continue;

      try {
        console.log(`[AI 檢查] 查詢 ${card.bank} ${card.name} (${info.status} / ${card.status2027})...`);
        const result = await refreshCardWithGemini(card, geminiKey, todayStr);
        if (result.updated) {
          cards[i] = result.card;
          autoUpdateLog.push(`- ✅ **${card.bank} ${card.name}**：已從官網更新（效期：\`${result.card.validPeriod}\`）`);
        } else {
          autoUpdateLog.push(`- ⏸️ **${card.bank} ${card.name}**：${result.reason}`);
        }
      } catch (err) {
        autoUpdateLog.push(`- ⚠️ **${card.bank} ${card.name}**：自動查詢失敗（${err.message}）`);
      }
    }
  }

  const formattedCardsJson = `${JSON.stringify(cards, null, 2)}\n`;
  const formattedTop50Json = `${JSON.stringify(top50, null, 2)}\n`;
  const formattedMerchantsJson = `${JSON.stringify(merchants, null, 2)}\n`;

  const changedFiles = [];
  if (writeIfChanged(CARDS_PATH, formattedCardsJson)) changedFiles.push('data/cards_2027.json');
  if (writeIfChanged(path.join(WEBAPP_DATA_DIR, 'cards_2027.json'), formattedCardsJson)) {
    changedFiles.push('webapp/src/data/cards_2027.json');
  }
  if (writeIfChanged(path.join(WEBAPP_DATA_DIR, 'top50_cards.json'), formattedTop50Json)) {
    changedFiles.push('webapp/src/data/top50_cards.json');
  }
  if (writeIfChanged(path.join(WEBAPP_DATA_DIR, 'merchants.json'), formattedMerchantsJson)) {
    changedFiles.push('webapp/src/data/merchants.json');
  }
  if (writeIfChanged(path.join(WEBAPP_PUBLIC_DIR, 'cards_2027.json'), formattedCardsJson)) {
    changedFiles.push('webapp/public/cards_2027.json');
  }

  const expiredList = [];
  const expiringSoonList = [];
  const pendingList = [];
  let confirmedCount = 0;

  for (const card of cards) {
    if (card.status2027 === 'confirmed_2027') confirmedCount += 1;
    else pendingList.push(card);

    const exp = classifyExpiry(card, today);
    if (exp.status === 'expired') expiredList.push({ card, exp });
    else if (exp.status === 'expiring_soon') expiringSoonList.push({ card, exp });
  }

  const lines = [
    '# 信用卡優惠效期定期巡檢報告',
    '',
    `- **巡檢日期（台北時間）**：${todayStr}`,
    `- **核對卡片總數**：${cards.length} 張（已確認最新公告：${confirmedCount} 張／暫列前期權益：${pendingList.length} 張）`,
    `- **已超過期限**：${expiredList.length} 張`,
    `- **30 天內即將到期**：${expiringSoonList.length} 張`,
    `- **AI 聯網自動更新**：${geminiKey ? '已啟用（GEMINI_API_KEY）' : '未啟用（未設定 GEMINI_API_KEY Secret，僅執行效期檢查與同步）'}`,
    '',
  ];

  if (autoUpdateLog.length > 0) {
    lines.push('## AI 聯網更新紀錄', '', ...autoUpdateLog, '');
  }

  if (expiredList.length > 0) {
    lines.push('## ⚠️ 已過期卡片（請更新權益）', '');
    for (const { card, exp } of expiredList) {
      lines.push(
        `- **#${card.rank} ${card.bank} ${card.name}**（\`${card.id}\`）：效期 \`${card.validPeriod}\`（已過期 ${Math.abs(exp.diffDays)} 天）— [銀行官網](${card.officialUrl})`
      );
    }
    lines.push('');
  }

  if (expiringSoonList.length > 0) {
    lines.push('## ⏳ 30 天內即將到期卡片', '');
    for (const { card, exp } of expiringSoonList) {
      lines.push(
        `- **#${card.rank} ${card.bank} ${card.name}**（\`${card.id}\`）：效期 \`${card.validPeriod}\`（剩餘 ${exp.diffDays} 天）— [銀行官網](${card.officialUrl})`
      );
    }
    lines.push('');
  }

  if (pendingList.length > 0) {
    lines.push('## 📋 尚未公告新版、暫列前期權益卡片', '');
    for (const card of pendingList) {
      lines.push(
        `- **#${card.rank} ${card.bank} ${card.name}**（\`${card.id}\`）：\`${card.validPeriod}\` — [銀行官網](${card.officialUrl})`
      );
    }
    lines.push('');
  }

  if (expiredList.length === 0 && expiringSoonList.length === 0 && pendingList.length === 0) {
    lines.push('✅ 所有卡片均在有效期限內，無待處理項目。', '');
  }

  const reportContent = lines.join('\n');
  writeIfChanged(REPORT_PATH, reportContent);

  const needsAttention = expiredList.length > 0 || pendingList.length > 0;

  if (process.env.GITHUB_OUTPUT) {
    const outLines = [
      `needs_attention=${needsAttention}`,
      `expired_count=${expiredList.length}`,
      `expiring_soon_count=${expiringSoonList.length}`,
      `pending_count=${pendingList.length}`,
      `changed_count=${changedFiles.length}`,
    ];
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `${outLines.join('\n')}\n`, 'utf8');
  }

  console.log(
    JSON.stringify(
      {
        today: todayStr,
        totalCards: cards.length,
        confirmedCount,
        pendingCount: pendingList.length,
        expiredCount: expiredList.length,
        expiringSoonCount: expiringSoonList.length,
        changedFiles,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('[check-and-update-cards] 失敗:', err);
  process.exit(1);
});
