(() => {
  'use strict';

  const APP_VERSION = '1.3.2';
  const STORAGE_KEY = 'invest_5k_state_v1';
  const GOAL_USD = 5000;

  const WALLET_META = [
    {
      id: 'global66',
      name: 'Global66 (USD)',
      subtitle: 'Colchón en dólares • Hasta 6% E.A.',
      currency: 'USD',
      url: 'https://www.global66.com/co/',
      fields: [{ key: 'global66Usd', label: 'Saldo USD' }]
    },
    {
      id: 'nu',
      name: 'Cuenta Nu (Cajitas)',
      subtitle: 'Escudo emergencias • 9.35% E.A. en COP',
      currency: 'COP',
      url: 'https://nu.com.co/',
      fields: [{ key: 'nuCop', label: 'Saldo en Pesos (COP)' }]
    },
    {
      id: 'binance',
      name: 'Binance DCA (BTC + USDC)',
      subtitle: 'Alcancía semanal + reserva estable',
      currency: 'USD',
      url: 'https://app.binance.com/',
      fields: [
        { key: 'binanceBtcUsd', label: 'BTC (valor en USD)' },
        { key: 'binanceUsdc', label: 'USDC / USDT (USD)' }
      ]
    },
    {
      id: 'pocket',
      name: 'Binance Bot Futures 1x (USDT)',
      subtitle: 'Semillero/Músculo Bot v4.0 (Meta Etapa 1: $60 USDT)',
      currency: 'USD',
      url: 'https://app.binance.com/',
      fields: [{ key: 'pocketUsd', label: 'Saldo USDT del Bot' }]
    },
    {
      id: 'cryptocom',
      name: 'Crypto.com',
      subtitle: 'Alcancía quieta (no mover por comisiones)',
      currency: 'USD',
      url: 'https://crypto.com/app',
      fields: [{ key: 'cryptoComUsd', label: 'Saldo USD' }]
    }
  ];

  function getAppLinkAttrs(walletId) {
    const w = WALLET_META.find((item) => item.id === walletId);
    if (!w) return { href: '#', targetAttr: 'target="_blank" rel="noopener noreferrer"' };
    return { href: w.url, targetAttr: 'target="_blank" rel="noopener noreferrer"' };
  }

  function parseLocaleNumber(raw, isIntegerCurrency = false) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    const str = String(raw || '').trim().replace(/\s+/g, '');
    if (!str) return 0;
    if (isIntegerCurrency) {
      const digitsOnly = str.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');
      const n = Number(digitsOnly);
      return Number.isFinite(n) ? n : 0;
    }
    const normalized = str.replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }

  function getWeekKey(date = new Date()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function getMonthKey(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function getWeekNumberIndex(date = new Date()) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    return Math.floor(d.getTime() / (7 * 86400000));
  }

  function defaultState() {
    return {
      trm: 4200,
      trmDate: '',
      trmSource: 'Manual',
      balances: {
        global66Usd: 0,
        nuCop: 0,
        binanceBtcUsd: 0,
        binanceUsdc: 0,
        pocketUsd: 0,
        cryptoComUsd: 30
      },
      weekly: {
        weekKey: getWeekKey(),
        weekIndex: getWeekNumberIndex(),
        checks: {
          global66: false,
          binance: false,
          nu: false,
          pocket: false
        },
        carryOver: {
          global66: 0,
          binance: 0,
          nu: 0,
          pocket: 0
        },
        pocketOverflow: false,
        overflowTarget: 'global66'
      },
      global66MonthlyDone: {},
      binanceTargetBtc: 70,
      botMode: 'SIMULATION',
      projection: {
        annualYield: 10,
        extraMonthly: 60
      },
      history: [
        { date: todayIso(), totalUsd: 30 }
      ],
      sessions: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      const merged = {
        ...base,
        ...parsed,
        balances: { ...base.balances, ...(parsed.balances || {}) },
        weekly: {
          ...base.weekly,
          ...(parsed.weekly || {}),
          checks: { ...base.weekly.checks, ...((parsed.weekly && parsed.weekly.checks) || {}) },
          carryOver: { ...base.weekly.carryOver, ...((parsed.weekly && parsed.weekly.carryOver) || {}) }
        },
        projection: { ...base.projection, ...(parsed.projection || {}) }
      };
      const currentWeek = getWeekKey();
      const currentIdx = getWeekNumberIndex();
      if (merged.weekly.weekKey !== currentWeek) {
        const prevIdx = Number.isFinite(merged.weekly.weekIndex) ? merged.weekly.weekIndex : (currentIdx - 1);
        const weeksPassed = Math.max(1, Math.min(12, currentIdx - prevIdx));
        ['global66', 'binance', 'nu', 'pocket'].forEach((k) => {
          const missedPrevWeek = merged.weekly.checks[k] ? 0 : 1;
          const extraMissedWeeks = Math.max(0, weeksPassed - 1);
          const addedDebt = (missedPrevWeek + extraMissedWeeks) * 5;
          merged.weekly.carryOver[k] = (Number(merged.weekly.carryOver[k]) || 0) + addedDebt;
        });
        merged.weekly.weekKey = currentWeek;
        merged.weekly.weekIndex = currentIdx;
        merged.weekly.checks = { global66: false, binance: false, nu: false, pocket: false };
      } else if (!Number.isFinite(merged.weekly.weekIndex)) {
        merged.weekly.weekIndex = currentIdx;
      }
      return merged;
    } catch {
      return defaultState();
    }
  }

  let state = loadState();

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function formatUsd(val) {
    return '$' + Number(val || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function getTotalUsd() {
    const b = state.balances;
    const nuUsd = (Number(b.nuCop) || 0) / (Number(state.trm) || 4200);
    return (
      (Number(b.global66Usd) || 0) +
      nuUsd +
      (Number(b.binanceBtcUsd) || 0) +
      (Number(b.binanceUsdc) || 0) +
      (Number(b.pocketUsd) || 0) +
      (Number(b.cryptoComUsd) || 0)
    );
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  // ---- Navigation ----
  const navButtons = document.querySelectorAll('.nav-btn');
  const tabViews = document.querySelectorAll('.tab-view');

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      navButtons.forEach((b) => b.classList.toggle('active', b === btn));
      tabViews.forEach((v) => v.classList.toggle('active', v.id === `tab-${target}`));
      if (target === 'progreso') {
        renderProgressView();
      }
    });
  });

  // ---- TAB 1: HOY ----
  function renderHero() {
    const total = getTotalUsd();
    const pct = Math.min(100, (total / GOAL_USD) * 100);
    const remaining = Math.max(0, GOAL_USD - total);

    document.getElementById('headerTotal').textContent = formatUsd(total);
    document.getElementById('heroTotalUsd').textContent = formatUsd(total);
    document.getElementById('heroPctBadge').textContent = `${pct.toFixed(1)}%`;
    document.getElementById('heroMetaSub').textContent = `${pct.toFixed(1)}% de $5,000 USD • Faltan ${formatUsd(remaining)}`;
    document.getElementById('heroProgressBar').style.width = `${Math.max(1, pct)}%`;
  }

  function renderWeeklyChecks() {
    const container = document.getElementById('weeklyChecksList');
    const overflowOn = state.weekly.pocketOverflow;
    const targetNames = {
      global66: 'Global66 (USD)',
      binance: 'Binance DCA (BTC/USDC)',
      nu: 'Nu Cajitas (COP)'
    };

    const due = (k) => 5 + (Number(state.weekly.carryOver[k]) || 0);

    const items = [
      {
        key: 'global66',
        amount: due('global66'),
        carry: Number(state.weekly.carryOver.global66) || 0,
        title: `Global66 — $${due('global66')} USD`,
        desc: 'Meter COP y convertir a USD (6% E.A.)',
        walletId: 'global66'
      },
      {
        key: 'binance',
        amount: due('binance'),
        carry: Number(state.weekly.carryOver.binance) || 0,
        title: `Binance DCA — $${due('binance')} USD`,
        desc: 'Compra semanal BTC / USDC según rebalanceo',
        walletId: 'binance'
      },
      {
        key: 'nu',
        amount: due('nu'),
        carry: Number(state.weekly.carryOver.nu) || 0,
        title: `Nu Cajitas — $${due('nu')} USD (en COP)`,
        desc: `~$${Math.round(due('nu') * state.trm).toLocaleString('es-CO')} COP al escudo 9.35% E.A.`,
        walletId: 'nu'
      },
      {
        key: 'pocket',
        amount: due('pocket'),
        carry: Number(state.weekly.carryOver.pocket) || 0,
        title: overflowOn
          ? `Desborde Bot → ${targetNames[state.weekly.overflowTarget]} ($${due('pocket')})`
          : `Binance Bot Futures 1x — $${due('pocket')} USD`,
        desc: overflowOn
          ? 'Bot ya tiene capital/ganancia: redirige este aporte a tu cajita elegida'
          : 'Acumular USDT para el Bot v4.0 (ETH/BTC/BNB 4H)',
        walletId: overflowOn ? state.weekly.overflowTarget : 'pocket'
      }
    ];

    container.innerHTML = '';
    let doneCount = 0;
    let totalPlannedWeek = 0;

    items.forEach((item) => {
      const checked = Boolean(state.weekly.checks[item.key]);
      if (checked) doneCount++;
      totalPlannedWeek += item.amount;
      const link = getAppLinkAttrs(item.walletId);

      const carryBadge = !checked && item.carry > 0
        ? `<span class="carry-pill">Incluye $${item.carry} acumulado de semanas previas</span>`
        : '';

      const card = document.createElement('div');
      card.className = `check-card${checked ? ' done' : ''}`;
      card.innerHTML = `
        <div class="check-left">
          <div>
            <div class="tile-title">${checked ? '✓ ' : ''}${item.title}</div>
            <div class="muted tiny">${item.desc}</div>
            ${carryBadge}
          </div>
        </div>
        <div class="check-actions">
          <button type="button" class="mark-btn${checked ? ' done-btn' : ''}" data-toggle-key="${item.key}">
            ${checked ? 'Deshacer' : 'Hecho'}
          </button>
          <a class="mini-link" href="${link.href}" ${link.targetAttr}>Abrir</a>
        </div>
      `;
      container.appendChild(card);
    });

    container.querySelectorAll('[data-toggle-key]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const key = e.currentTarget.dataset.toggleKey;
        const currentlyDone = Boolean(state.weekly.checks[key]);
        if (currentlyDone) {
          const ok = window.confirm('¿Seguro que deseas desmarcar este aporte semanal?');
          if (!ok) return;
          state.weekly.checks[key] = false;
          saveState();
          renderWeeklyChecks();
          showToast('Aporte desmarcado');
        } else {
          state.weekly.checks[key] = true;
          state.weekly.carryOver[key] = 0;
          saveState();
          renderWeeklyChecks();
          showToast('Aporte semanal confirmado y protegido');
        }
      });
    });

    document.getElementById('weekLabel').textContent = `Semana ${state.weekly.weekKey} • $${totalPlannedWeek} USD por cubrir`;
    document.getElementById('weeklyDoneCount').textContent = `${doneCount} / 4`;

    const toggle = document.getElementById('togglePocketOverflow');
    const targetRow = document.getElementById('overflowTargetRow');
    const targetSelect = document.getElementById('overflowTargetSelect');
    toggle.checked = overflowOn;
    targetSelect.value = state.weekly.overflowTarget;
    targetRow.classList.toggle('hidden', !overflowOn);
  }

  document.getElementById('togglePocketOverflow').addEventListener('change', (e) => {
    state.weekly.pocketOverflow = e.target.checked;
    saveState();
    renderWeeklyChecks();
  });

  document.getElementById('overflowTargetSelect').addEventListener('change', (e) => {
    state.weekly.overflowTarget = e.target.value;
    saveState();
    renderWeeklyChecks();
  });

  function renderGlobal66Monthly() {
    const mk = getMonthKey();
    const isDone = Boolean(state.global66MonthlyDone[mk]);
    const btn = document.getElementById('btnGlobal66Monthly');
    btn.textContent = isDone ? 'Listo este mes' : 'Pendiente';
    btn.classList.toggle('ok', isDone);
  }

  document.getElementById('btnGlobal66Monthly').addEventListener('click', () => {
    const mk = getMonthKey();
    state.global66MonthlyDone[mk] = !state.global66MonthlyDone[mk];
    saveState();
    renderGlobal66Monthly();
    showToast(state.global66MonthlyDone[mk] ? 'Cuota de manejo Global66 evitada este mes' : 'Marcado como pendiente');
  });

  function renderBinanceAdvice() {
    const btcTarget = Math.max(0, Math.min(100, Number(state.binanceTargetBtc) || 70));
    const usdcTarget = 100 - btcTarget;
    document.getElementById('binanceTargetBtc').value = btcTarget;
    document.getElementById('binanceTargetUsdc').value = usdcTarget;

    const btc = Number(state.balances.binanceBtcUsd) || 0;
    const usdc = Number(state.balances.binanceUsdc) || 0;
    const total = btc + usdc;
    const box = document.getElementById('binanceAdviceBox');

    if (btcTarget === 100) {
      box.innerHTML = `Modo <strong>100% BTC</strong> activo: destina todo tu aporte semanal de Binance DCA a comprar <strong>Bitcoin (BTC)</strong>. Solo pasarás a USDC cuando tomes ganancias parciales en ciclo alcista.`;
      return;
    }

    if (total <= 0) {
      const buyBtc = (5 * btcTarget / 100).toFixed(2);
      const buyUsdc = (5 * usdcTarget / 100).toFixed(2);
      box.innerHTML = `Con tu aporte semanal de <strong>$5 USD</strong>: destina <strong>$${buyBtc}</strong> a BTC y <strong>$${buyUsdc}</strong> a USDC (o compra 100% BTC por 2 semanas y USDC la 3ra para evitar mínimos).`;
      return;
    }

    const currentBtcPct = (btc / total) * 100;
    const diff = currentBtcPct - btcTarget;
    const targetBtcUsd = (total + 5) * (btcTarget / 100);
    const neededBtc = Math.max(0, targetBtcUsd - btc);

    if (Math.abs(diff) <= 5) {
      box.innerHTML = `Balance actual: <strong>${currentBtcPct.toFixed(0)}% BTC / ${(100 - currentBtcPct).toFixed(0)}% USDC</strong> (en rango). Con tus $5 semanales compra <strong>$${Math.min(5, neededBtc).toFixed(2)} en BTC</strong> y el resto en USDC.`;
    } else if (diff > 5) {
      const moveUsd = ((diff / 100) * total).toFixed(2);
      box.innerHTML = `BTC está sobreponderado (<strong>${currentBtcPct.toFixed(0)}%</strong> vs ${btcTarget}%). Deja tus <strong>$5 semanales en USDC</strong> y, si quieres rebalancear ya, convierte <strong>$${moveUsd} de BTC → USDC</strong> en Spot.`;
    } else {
      box.innerHTML = `BTC está por debajo del objetivo (<strong>${currentBtcPct.toFixed(0)}%</strong> vs ${btcTarget}%). Destina el <strong>100% de tus $5 semanales a BTC</strong> hasta volver al ${btcTarget}%.`;
    }
  }

  document.getElementById('binanceTargetBtc').addEventListener('input', (e) => {
    const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
    state.binanceTargetBtc = val;
    saveState();
    renderBinanceAdvice();
  });

  // ---- Calendar .ics Generator & Local Notification ----
  document.getElementById('btnExportIcs').addEventListener('click', () => {
    const now = new Date();
    const dtStamp = now.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Invest 5K//Plan Hibrido v1.3//ES',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:weekly-4x5-${y}${m}${d}@invest5k`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${y}${m}${d}T080000`,
      `DURATION:PT15M`,
      'RRULE:FREQ=WEEKLY;BYDAY=MO',
      'SUMMARY:Invest 5K — 4 Aportes de $5 USD (Global66, Binance DCA, Nu, Bot)',
      'DESCRIPTION:Ejecuta tus 4 aportes semanales de $5 USD. Si el Bot Binance tiene capital/ganancia, activa el Desborde en Invest 5K.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Hora de tus 4 aportes semanales de $5 USD',
      'END:VALARM',
      'END:VEVENT',
      'BEGIN:VEVENT',
      `UID:bot-4h-check-${y}${m}${d}@invest5k`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${y}${m}${d}T170000`,
      `DURATION:PT10M`,
      'RRULE:FREQ=WEEKLY;BYDAY=WE,SU',
      'SUMMARY:Invest 5K — Revisar Radar Bot 4H (ETH/BNB/BTC)',
      'DESCRIPTION:Abre Invest 5K -> Pestaña Bot 4H y escanea el Tridente Spot (EMA 100 + Supertrend).',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Revisión rápida del Bot Binance Spot 4H',
      'END:VALARM',
      'END:VEVENT',
      'BEGIN:VEVENT',
      `UID:weekly-skim-${y}${m}${d}@invest5k`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${y}${m}${d}T180000`,
      `DURATION:PT15M`,
      'RRULE:FREQ=WEEKLY;BYDAY=FR',
      'SUMMARY:Invest 5K — Drenaje 75% Ganancias Bot + Actualizar Saldos',
      'DESCRIPTION:Si el Bot cerró operaciones en verde, mueve el 75% a Global66/Nu/DCA y actualiza tus saldos en Invest 5K.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Cierre semanal Invest 5K',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Invest5K_Alertas_v1.3.ics';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Archivo .ics descargado — ábrelo para importar al Calendario');
  });

  document.getElementById('btnEnableNotif').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('Usa el botón .ics para alertas garantizadas en tu calendario');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('Invest 5K v1.3.0 activo', {
        body: '4 aportes de $5 USD semanales + Bot Spot 4H (ETH/BNB/BTC).',
        icon: './icon-192.png'
      });
      showToast('Notificación local enviada');
    } else {
      showToast('Permiso no concedido; usa las alertas .ics en tu calendario');
    }
  });

  // ---- TAB 2: BOT 4H (RADAR EN VIVO EMA 100 + SUPERTREND) ----
  function calcEMA(values, length) {
    const out = new Array(values.length).fill(null);
    if (values.length < length) return out;
    let sum = 0;
    for (let i = 0; i < length; i++) sum += values[i];
    let ema = sum / length;
    out[length - 1] = ema;
    const k = 2 / (length + 1);
    for (let i = length; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
      out[i] = ema;
    }
    return out;
  }

  function calcATR(candles, length) {
    const tr = candles.map((c, i) => {
      if (i === 0) return c.high - c.low;
      const pc = candles[i - 1].close;
      return Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
    });
    const out = new Array(candles.length).fill(null);
    if (tr.length < length) return out;
    let sum = 0;
    for (let i = 0; i < length; i++) sum += tr[i];
    let rma = sum / length;
    out[length - 1] = rma;
    for (let i = length; i < tr.length; i++) {
      rma = (rma * (length - 1) + tr[i]) / length;
      out[i] = rma;
    }
    return out;
  }

  function calcSupertrendDir(candles, factor = 3.0, atrLen = 10) {
    const atr = calcATR(candles, atrLen);
    const n = candles.length;
    const ub = new Array(n).fill(null);
    const lb = new Array(n).fill(null);
    const st = new Array(n).fill(null);
    const dir = new Array(n).fill(null);

    for (let i = 0; i < n; i++) {
      if (atr[i] === null) continue;
      const hl2 = (candles[i].high + candles[i].low) / 2;
      const bu = hl2 + factor * atr[i];
      const bl = hl2 - factor * atr[i];
      if (i === 0 || ub[i - 1] === null) {
        ub[i] = bu; lb[i] = bl; dir[i] = 1; st[i] = bu;
        continue;
      }
      const pc = candles[i - 1].close;
      ub[i] = (bu < ub[i - 1] || pc > ub[i - 1]) ? bu : ub[i - 1];
      lb[i] = (bl > lb[i - 1] || pc < lb[i - 1]) ? bl : lb[i - 1];
      dir[i] = st[i - 1] === ub[i - 1]
        ? (candles[i].close > ub[i] ? -1 : 1)
        : (candles[i].close < lb[i] ? 1 : -1);
      st[i] = dir[i] === -1 ? lb[i] : ub[i];
    }
    return dir;
  }

  function renderBotModePills() {
    document.querySelectorAll('.bot-mode-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === state.botMode);
    });
  }

  document.querySelectorAll('.bot-mode-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.botMode = btn.dataset.mode;
      saveState();
      renderBotModePills();
      showToast(`Modo Bot actualizado a ${state.botMode}`);
    });
  });

  async function scanBotMarket() {
    const btn = document.getElementById('btnScanBotMarket');
    const list = document.getElementById('botRadarList');
    btn.textContent = 'Escaneando Binance 4H...';
    btn.disabled = true;

    const symbols = ['ETHUSDT', 'BNBUSDT', 'BTCUSDT'];
    const cards = [];

    for (const sym of symbols) {
      try {
        const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=4h&limit=160`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const raw = await res.json();
        const candles = raw.slice(0, -1).map((k) => ({
          high: Number(k[2]),
          low: Number(k[3]),
          close: Number(k[4])
        }));
        const livePrice = Number(raw[raw.length - 1][4]);
        const closes = candles.map((c) => c.close);
        const ema = calcEMA(closes, 100);
        const dir = calcSupertrendDir(candles, 3.0, 10);
        const lastEma = ema[ema.length - 1];
        const lastDir = dir[dir.length - 1];
        const bull = livePrice > lastEma;
        const stGreen = lastDir === -1;
        const statusText = bull && stGreen
          ? 'ZONA COMPRA ACTIVA'
          : bull
            ? 'ARRIBA EMA 100 (Esperar ST Verde)'
            : 'BAJISTA (Protegiendo USDT)';
        const badgeClass = bull && stGreen ? 'badge-emerald' : 'badge-blue';

        cards.push(`
          <div class="check-card${bull && stGreen ? ' done' : ''}">
            <div>
              <div class="tile-title">${sym} — ${formatUsd(livePrice)}</div>
              <div class="muted tiny">EMA 100: ${formatUsd(lastEma)} • ST: ${stGreen ? 'VERDE' : 'ROJO'}</div>
              <div class="tiny mt-6" style="color:${bull && stGreen ? '#10b981' : '#94a3b8'}">${statusText}</div>
            </div>
            <span class="badge ${badgeClass}">${bull ? 'ALCISTA' : 'BAJISTA'}</span>
          </div>
        `);
      } catch {
        cards.push(`
          <div class="check-card">
            <div class="tile-title">${sym}</div>
            <span class="muted tiny">Sin conexión</span>
          </div>
        `);
      }
    }

    list.innerHTML = cards.join('');
    btn.textContent = 'Escanear Mercado 4H en Vivo';
    btn.disabled = false;
    showToast('Radar 4H actualizado desde Binance');
  }

  document.getElementById('btnScanBotMarket').addEventListener('click', scanBotMarket);

  document.getElementById('btnSaveBotLog').addEventListener('click', () => {
    const sym = document.getElementById('botLogSymbol').value;
    const pnl = parseLocaleNumber(document.getElementById('botLogPnl').value);
    const note = document.getElementById('botLogNote').value.trim() || 'Operación Bot v3.1';
    if (!document.getElementById('botLogPnl').value.trim()) {
      showToast('Ingresa el resultado en USD');
      return;
    }
    state.sessions.unshift({
      date: todayIso(),
      slot: `${sym} (${state.botMode})`,
      pnl: Number(pnl.toFixed(2)),
      reason: note
    });
    if (state.sessions.length > 40) state.sessions.length = 40;
    document.getElementById('botLogPnl').value = '';
    document.getElementById('botLogNote').value = '';
    saveState();
    renderSessionsHistory();
    showToast('Operación guardada en Bitácora del Bot');
  });

  function renderSessionsHistory() {
    const list = document.getElementById('sessionsHistoryList');
    document.getElementById('sessionsCountLabel').textContent = `${state.sessions.length} registradas`;
    if (!state.sessions.length) {
      list.innerHTML = '<p class="muted small">Aún no hay operaciones registradas.</p>';
      return;
    }
    list.innerHTML = state.sessions.slice(0, 10).map((s) => `
      <div class="history-item">
        <div class="row-between">
          <strong>${s.date} • ${s.slot}</strong>
          <strong style="color:${s.pnl >= 0 ? '#10b981' : '#f87171'}">${s.pnl >= 0 ? '+' : '-'}${formatUsd(Math.abs(s.pnl))}</strong>
        </div>
        <div class="muted tiny mt-6">${s.reason || ''}</div>
      </div>
    `).join('');
  }

  document.getElementById('btnCalcSkim').addEventListener('click', () => {
    const val = parseLocaleNumber(document.getElementById('weeklyProfitInput').value);
    const box = document.getElementById('skimResultBox');
    if (val <= 0) {
      box.classList.add('hidden');
      showToast('Ingresa una ganancia neta positiva');
      return;
    }
    const withdraw = val * 0.75;
    const keep = val * 0.25;
    box.innerHTML = `Retira <strong>${formatUsd(withdraw)} (75%)</strong> hacia Global66 / Nu / Binance DCA y deja <strong>${formatUsd(keep)} (25%)</strong> creciendo en el Bot Spot. Activa el <em>Desborde</em> en Hoy para redirigir los $5 semanales.`;
    box.classList.remove('hidden');
  });

  // ---- TAB 3: BILLETERAS + TRM OFICIAL ----
  function renderWallets() {
    document.getElementById('trmInput').value = state.trm;
    const container = document.getElementById('walletsContainer');
    container.innerHTML = '';

    WALLET_META.forEach((w) => {
      let usdEquiv = 0;
      if (w.id === 'nu') {
        usdEquiv = (Number(state.balances.nuCop) || 0) / (Number(state.trm) || 4200);
      } else {
        usdEquiv = w.fields.reduce((acc, f) => acc + (Number(state.balances[f.key]) || 0), 0);
      }

      const fieldsHtml = w.fields.map((f) => `
        <div>
          <label class="tiny muted" for="inp-${f.key}">${f.label}</label>
          <input id="inp-${f.key}" data-balance-key="${f.key}" data-currency="${w.currency}" type="text" inputmode="${w.currency === 'COP' ? 'numeric' : 'decimal'}" class="input-field" value="${state.balances[f.key]}" placeholder="${w.currency === 'COP' ? 'Ej: 50000' : 'Ej: 8.6 o 8,6'}" />
        </div>
      `).join('');

      const seedBarHtml = w.id === 'pocket'
        ? (() => {
            const pctSeed = Math.min(100, (usdEquiv / 60) * 100);
            const seedMsg = usdEquiv >= 60
              ? '¡Etapa 1 lista ($60+ USDT)!'
              : `Semillero Etapa 1: ${formatUsd(usdEquiv)} / $60.00 (${pctSeed.toFixed(0)}%)`;
            return `
              <div class="mt-8">
                <div class="tiny muted">${seedMsg}</div>
                <div class="progress-track" style="margin-top:4px;height:6px;">
                  <div class="progress-fill" style="width:${pctSeed.toFixed(1)}%"></div>
                </div>
              </div>
            `;
          })()
        : '';

      const link = getAppLinkAttrs(w.id);
      const card = document.createElement('div');
      card.className = 'wallet-card';
      card.innerHTML = `
        <div class="wallet-top">
          <div>
            <div class="tile-title">${w.name}</div>
            <div class="muted tiny">${w.subtitle}</div>
          </div>
          <div class="row-gap">
            <span class="wallet-usd-badge">${formatUsd(usdEquiv)}</span>
            <a class="mini-link" href="${link.href}" ${link.targetAttr}>Abrir App</a>
          </div>
        </div>
        <div class="${w.fields.length > 1 ? 'grid-2' : ''}">
          ${fieldsHtml}
        </div>
        ${seedBarHtml}
      `;
      container.appendChild(card);
    });
  }

  function renderTrmAdvice() {
    const trm = Number(state.trm) || 4200;
    const copPer5 = Math.round(5 * trm).toLocaleString('es-CO');
    const metaEl = document.getElementById('trmMetaLabel');
    const box = document.getElementById('trmAdviceBox');
    if (metaEl) {
      metaEl.textContent = state.trmDate
        ? `TRM ${state.trmSource} (${state.trmDate}) • $5 USD ≈ $${copPer5} COP`
        : `Tasa manual • $5 USD ≈ $${copPer5} COP`;
    }
    if (!box) return;
    if (trm <= 4050) {
      box.innerHTML = `<strong>Dólar económico ($${Math.round(trm).toLocaleString('es-CO')}):</strong> Buen momento para convertir COP → USD en <strong>Global66</strong> o comprar USDT en <strong>Binance</strong>. Hoy tus $5 USD cuestan ~$${copPer5} COP.`;
    } else if (trm >= 4350) {
      box.innerHTML = `<strong>Dólar alto ($${Math.round(trm).toLocaleString('es-CO')}):</strong> Conviene priorizar tu aporte en pesos en <strong>Nu Cajitas (9.35% E.A.)</strong> y mantener solo el movimiento mínimo en Global66. Hoy $5 USD ≈ $${copPer5} COP.`;
    } else {
      box.innerHTML = `<strong>Dólar en zona neutra ($${Math.round(trm).toLocaleString('es-CO')}):</strong> Sigue tu distribución normal (4 aportes de $5 USD ≈ $${copPer5} COP c/u).`;
    }
  }

  async function fetchOfficialTrm(silent = false) {
    const btn = document.getElementById('btnFetchTrm');
    if (btn && !silent) btn.textContent = 'Consultando TRM...';
    try {
      const res = await fetch('https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=1');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data[0] && data[0].valor) {
          state.trm = Math.round(Number(data[0].valor));
          state.trmDate = String(data[0].vigenciadesde || todayIso()).slice(0, 10);
          state.trmSource = 'BanRep/SFC';
          saveState();
          renderWallets();
          renderHero();
          renderWeeklyChecks();
          renderTrmAdvice();
          if (!silent) showToast(`TRM oficial actualizada: $${state.trm.toLocaleString('es-CO')} COP`);
          return;
        }
      }
      const res2 = await fetch('https://open.er-api.com/v6/latest/USD');
      if (res2.ok) {
        const data2 = await res2.json();
        if (data2 && data2.rates && data2.rates.COP) {
          state.trm = Math.round(Number(data2.rates.COP));
          state.trmDate = todayIso();
          state.trmSource = 'Mercado USD/COP';
          saveState();
          renderWallets();
          renderHero();
          renderWeeklyChecks();
          renderTrmAdvice();
          if (!silent) showToast(`Tasa actualizada: $${state.trm.toLocaleString('es-CO')} COP`);
          return;
        }
      }
      if (!silent) showToast('No se pudo consultar la TRM; puedes ingresarla manualmente');
    } catch {
      if (!silent) showToast('Sin conexión para consultar TRM; usando valor guardado');
    } finally {
      if (btn) btn.textContent = 'Actualizar TRM Oficial Hoy';
    }
  }

  document.getElementById('btnFetchTrm').addEventListener('click', () => fetchOfficialTrm(false));

  document.getElementById('trmInput').addEventListener('change', (e) => {
    state.trm = Math.max(2000, parseLocaleNumber(e.target.value, true) || 4200);
    state.trmSource = 'Manual';
    state.trmDate = todayIso();
    saveState();
    renderWallets();
    renderHero();
    renderWeeklyChecks();
    renderTrmAdvice();
  });

  document.getElementById('btnSaveBalances').addEventListener('click', () => {
    document.querySelectorAll('[data-balance-key]').forEach((inp) => {
      const k = inp.dataset.balanceKey;
      const isCop = inp.dataset.currency === 'COP';
      state.balances[k] = Math.max(0, parseLocaleNumber(inp.value, isCop));
    });
    const total = Number(getTotalUsd().toFixed(2));
    const today = todayIso();
    const last = state.history[state.history.length - 1];
    if (last && last.date === today) {
      last.totalUsd = total;
    } else {
      state.history.push({ date: today, totalUsd: total });
    }
    saveState();
    renderHero();
    renderWallets();
    renderBinanceAdvice();
    showToast(`Saldos guardados (${formatUsd(total)}) y registrados en la gráfica`);
  });

  // ---- TAB 4: PROGRESO Y GRÁFICA (CON ZOOM + FECHAS LIMPIAS) ----
  const chartView = {
    mode: 'proj', // 'proj' | 'real'
    zoomIdx: 1,   // index in [0.5, 1, 1.5, 2, 3]
    zoomSteps: [0.5, 1, 1.5, 2, 3]
  };

  function formatShortDay(isoDate) {
    const parts = String(isoDate || '').split('-');
    if (parts.length !== 3) return isoDate || '';
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace('.', '');
  }

  function formatShortMonth(monthsFromNow) {
    const d = new Date();
    d.setMonth(d.getMonth() + monthsFromNow);
    return d.toLocaleDateString('es-CO', { month: 'short', year: '2-digit' }).replace('.', '');
  }

  function updateChartControlsUi() {
    const btnProj = document.getElementById('btnChartModeProj');
    const btnReal = document.getElementById('btnChartModeReal');
    const zoomLbl = document.getElementById('zoomLevelLabel');
    if (btnProj) btnProj.classList.toggle('active', chartView.mode === 'proj');
    if (btnReal) btnReal.classList.toggle('active', chartView.mode === 'real');
    if (zoomLbl) zoomLbl.textContent = `${Math.round(chartView.zoomSteps[chartView.zoomIdx] * 100)}%`;
  }

  document.getElementById('btnChartModeProj').addEventListener('click', () => {
    chartView.mode = 'proj';
    chartView.zoomIdx = 1;
    renderProgressView();
  });

  document.getElementById('btnChartModeReal').addEventListener('click', () => {
    chartView.mode = 'real';
    chartView.zoomIdx = 1;
    renderProgressView();
  });

  document.getElementById('btnZoomIn').addEventListener('click', () => {
    if (chartView.zoomIdx < chartView.zoomSteps.length - 1) {
      chartView.zoomIdx++;
      renderProgressView();
    }
  });

  document.getElementById('btnZoomOut').addEventListener('click', () => {
    if (chartView.zoomIdx > 0) {
      chartView.zoomIdx--;
      renderProgressView();
    }
  });

  function computeMonthlyPace() {
    const plannedMonthly = 86.6 + (Number(state.projection.extraMonthly) || 0);
    if (state.history.length < 2) {
      return plannedMonthly;
    }
    const first = state.history[0];
    const last = state.history[state.history.length - 1];
    const days = Math.max(1, (new Date(last.date) - new Date(first.date)) / 86400000);
    if (days < 14) return plannedMonthly;
    const observedMonthly = ((last.totalUsd - first.totalUsd) / days) * 30.4375;
    return observedMonthly > 10 ? observedMonthly : plannedMonthly;
  }

  function renderProgressView() {
    document.getElementById('projAnnualYield').value = state.projection.annualYield;
    document.getElementById('projExtraMonthly').value = state.projection.extraMonthly;

    const currentTotal = getTotalUsd();
    const monthlyPace = computeMonthlyPace();
    const annualYield = (Number(state.projection.annualYield) || 0) / 100;
    const monthlyRate = annualYield / 12;

    const projPoints = [{ monthOffset: 0, value: currentTotal }];
    let simVal = currentTotal;
    let monthsToGoal = 0;

    if (simVal < GOAL_USD) {
      for (let m = 1; m <= 72; m++) {
        simVal = simVal * (1 + monthlyRate) + monthlyPace;
        projPoints.push({ monthOffset: m, value: simVal });
        if (simVal >= GOAL_USD && monthsToGoal === 0) {
          monthsToGoal = m;
          break;
        }
      }
    }

    const etaDate = new Date();
    etaDate.setMonth(etaDate.getMonth() + (monthsToGoal || 0));
    const etaLabel = currentTotal >= GOAL_USD
      ? '¡Logrado!'
      : monthsToGoal > 0
        ? etaDate.toLocaleDateString('es-CO', { month: 'short', year: 'numeric' })
        : '+6 años';

    document.getElementById('metricMonthlyPace').textContent = formatUsd(monthlyPace);
    document.getElementById('metricEtaDate').textContent = etaLabel;
    document.getElementById('metricMonthsLeft').textContent = currentTotal >= GOAL_USD ? '0' : (monthsToGoal || '>72');
    document.getElementById('metricYieldLabel').textContent = `${state.projection.annualYield}%`;
    document.getElementById('etaBadge').textContent = `ETA: ${etaLabel}`;

    updateChartControlsUi();
    drawGoalChart(projPoints, monthsToGoal || 36);
    renderAllocationBars(currentTotal);
  }

  function drawGoalChart(projPoints, horizonMonths) {
    const canvas = document.getElementById('goalChart');
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(280, rect.width - 16);
    const height = Math.max(200, rect.height - 16);
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const pad = { top: 18, right: 16, bottom: 28, left: 48 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;
    const zoom = chartView.zoomSteps[chartView.zoomIdx];

    // Modo SOLO REAL (muestra fechas exactas por dia, sin superposicion)
    if (chartView.mode === 'real') {
      const fullHist = state.history.length ? state.history : [{ date: todayIso(), totalUsd: getTotalUsd() }];
      const visibleCount = Math.max(2, Math.round(fullHist.length / zoom));
      const hist = fullHist.slice(-visibleCount);
      const maxReal = Math.max(100, ...hist.map((p) => p.totalUsd)) * 1.25;
      const steps = Math.max(1, hist.length - 1);

      const xOf = (i) => pad.left + (hist.length === 1 ? chartW / 2 : (i / steps) * chartW);
      const yOf = (val) => pad.top + chartH - (val / maxReal) * chartH;

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1;
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';

      for (let t = 0; t <= 4; t++) {
        const v = (maxReal / 4) * t;
        const y = yOf(v);
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(width - pad.right, y);
        ctx.stroke();
        ctx.fillText(`$${Math.round(v)}`, 4, y + 3);
      }

      // Curva real
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      hist.forEach((pt, i) => {
        const x = xOf(i);
        const y = yOf(pt.totalUsd);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      hist.forEach((pt, i) => {
        ctx.beginPath();
        ctx.arc(xOf(i), yOf(pt.totalUsd), 4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Etiquetas de fechas en eje X con distancia minima anti-solapamiento
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'center';
      let lastLabelX = -999;
      hist.forEach((pt, i) => {
        const x = xOf(i);
        const isLast = i === hist.length - 1;
        if (x - lastLabelX >= 56 || (isLast && x - lastLabelX >= 42)) {
          ctx.fillText(formatShortDay(pt.date), Math.min(width - 26, Math.max(pad.left + 16, x)), height - 8);
          lastLabelX = x;
        }
      });
      ctx.textAlign = 'left';
      return;
    }

    // Modo CON PROYECCION (Zoom controla cuantos meses hacia adelante se visualizan)
    const visibleMonths = Math.max(4, Math.min(72, Math.round(horizonMonths / zoom)));
    const visibleProj = projPoints.filter((p) => p.monthOffset <= visibleMonths);
    const maxVal = Math.max(
      zoom >= 1.5 ? Math.max(...visibleProj.map((p) => p.value)) * 1.15 : GOAL_USD * 1.1,
      200
    );

    const histCount = Math.min(6, Math.max(0, state.history.length - 1));
    const totalSteps = Math.max(4, histCount + visibleMonths);

    const xOf = (step) => pad.left + (step / totalSteps) * chartW;
    const yOf = (val) => pad.top + chartH - (Math.min(maxVal, val) / maxVal) * chartH;

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';

    for (let t = 0; t <= 4; t++) {
      const v = (maxVal / 4) * t;
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      const label = v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${Math.round(v)}`;
      ctx.fillText(label, 4, y + 3);
    }

    // Linea de Meta ($5,000) si cabe en el zoom actual
    if (GOAL_USD <= maxVal) {
      const yGoal = yOf(GOAL_USD);
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pad.left, yGoal);
      ctx.lineTo(width - pad.right, yGoal);
      ctx.stroke();
      ctx.restore();
    }

    // Historia real reciente
    const recentHist = state.history.slice(-(histCount + 1));
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    recentHist.forEach((pt, idx) => {
      const x = xOf(idx);
      const y = yOf(pt.totalUsd);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = '#10b981';
    recentHist.forEach((pt, idx) => {
      ctx.beginPath();
      ctx.arc(xOf(idx), yOf(pt.totalUsd), 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Curva de proyeccion
    const startStep = recentHist.length - 1;
    ctx.save();
    ctx.strokeStyle = '#3b82f6';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    visibleProj.forEach((pt, idx) => {
      const x = xOf(startStep + pt.monthOffset);
      const y = yOf(pt.value);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    // Etiquetas eje X anti-solapamiento (fecha actual + hitos intermedios + fecha final)
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    const ticks = [
      { step: startStep, text: formatShortDay(todayIso()) },
      { step: startStep + Math.round(visibleMonths / 3), text: formatShortMonth(Math.round(visibleMonths / 3)) },
      { step: startStep + Math.round((visibleMonths * 2) / 3), text: formatShortMonth(Math.round((visibleMonths * 2) / 3)) },
      { step: startStep + visibleMonths, text: formatShortMonth(visibleMonths) }
    ];
    let lastX = -999;
    ticks.forEach((tk) => {
      const x = Math.min(width - 26, Math.max(pad.left + 16, xOf(tk.step)));
      if (x - lastX >= 58) {
        ctx.fillText(tk.text, x, height - 8);
        lastX = x;
      }
    });
    ctx.textAlign = 'left';
  }

  function renderAllocationBars(totalUsd) {
    const b = state.balances;
    const rows = [
      { label: 'Global66 (USD)', usd: Number(b.global66Usd) || 0 },
      { label: 'Nu Cajitas (COP→USD)', usd: (Number(b.nuCop) || 0) / (Number(state.trm) || 4200) },
      { label: 'Binance DCA (BTC + USDC)', usd: (Number(b.binanceBtcUsd) || 0) + (Number(b.binanceUsdc) || 0) },
      { label: 'Binance Bot Futures 1x (USDT)', usd: Number(b.pocketUsd) || 0 },
      { label: 'Crypto.com', usd: Number(b.cryptoComUsd) || 0 }
    ];

    const container = document.getElementById('allocationBars');
    container.innerHTML = rows.map((r) => {
      const pct = totalUsd > 0 ? (r.usd / totalUsd) * 100 : 0;
      return `
        <div class="alloc-row">
          <div class="row-between small">
            <span>${r.label}</span>
            <strong>${formatUsd(r.usd)} (${pct.toFixed(0)}%)</strong>
          </div>
          <div class="progress-track" style="margin-top:2px;height:7px;">
            <div class="progress-fill" style="width:${pct.toFixed(1)}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  ['projAnnualYield', 'projExtraMonthly'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      state.projection.annualYield = Math.max(0, Number(document.getElementById('projAnnualYield').value) || 0);
      state.projection.extraMonthly = Math.max(0, Number(document.getElementById('projExtraMonthly').value) || 0);
      saveState();
      renderProgressView();
    });
  });

  // ---- Backup Export / Import ----
  document.getElementById('btnExportJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Invest5K_Respaldo_${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON exportado');
  });

  document.getElementById('inputImportJson').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if (!imported.balances) throw new Error('Formato inválido');
        state = { ...defaultState(), ...imported };
        saveState();
        initRender();
        showToast('Respaldo restaurado correctamente');
      } catch {
        showToast('No se pudo importar: archivo inválido');
      }
    };
    reader.readAsText(file);
  });

  // ---- PWA Install & Service Worker ----
  let deferredPrompt = null;
  const btnInstall = document.getElementById('btnInstallPwa');

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btnInstall.classList.remove('hidden');
  });

  btnInstall.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    btnInstall.classList.add('hidden');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ---- Init ----
  function initRender() {
    const verEl = document.getElementById('appVersionBadge');
    if (verEl) verEl.textContent = `v${APP_VERSION}`;
    renderHero();
    renderWeeklyChecks();
    renderGlobal66Monthly();
    renderBinanceAdvice();
    renderBotModePills();
    renderSessionsHistory();
    renderWallets();
    renderTrmAdvice();
    if (state.trmDate !== todayIso()) {
      fetchOfficialTrm(true);
    }
  }

  initRender();
})();
