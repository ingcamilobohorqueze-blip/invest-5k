(() => {
  'use strict';

  const APP_VERSION = '1.2.0';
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
      name: 'Binance (BTC + USDC)',
      subtitle: 'Alcancía DCA semanal + reserva estable',
      currency: 'USD',
      url: 'https://app.binance.com/',
      fields: [
        { key: 'binanceBtcUsd', label: 'BTC (valor en USD)' },
        { key: 'binanceUsdc', label: 'USDC / USDT (USD)' }
      ]
    },
    {
      id: 'pocket',
      name: 'Pocket Option',
      subtitle: 'Caja aislada de Trade • Retiro 75% ganancias',
      currency: 'USD',
      url: 'https://pocketoption.com/',
      fields: [{ key: 'pocketUsd', label: 'Saldo USD' }]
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
      // Para COP: "50.000" o "50,000" -> 50000
      const digitsOnly = str.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');
      const n = Number(digitsOnly);
      return Number.isFinite(n) ? n : 0;
    }
    // Para USD: acepta tanto "8,6" como "8.6"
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
        checks: {
          global66: false,
          binance: false,
          nu: false,
          pocket: false
        },
        pocketOverflow: false,
        overflowTarget: 'global66'
      },
      global66MonthlyDone: {},
      binanceTargetBtc: 70,
      tradeSettings: {
        slot: '04:00',
        maxOps: 8,
        stopWin: 5,
        stopLoss: 2,
        stake: 1,
        payout: 85
      },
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
          checks: { ...base.weekly.checks, ...((parsed.weekly && parsed.weekly.checks) || {}) }
        },
        tradeSettings: { ...base.tradeSettings, ...(parsed.tradeSettings || {}) },
        projection: { ...base.projection, ...(parsed.projection || {}) }
      };
      const currentWeek = getWeekKey();
      if (merged.weekly.weekKey !== currentWeek) {
        merged.weekly.weekKey = currentWeek;
        merged.weekly.checks = { global66: false, binance: false, nu: false, pocket: false };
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

  function playAlertTone() {
    try {
      if (navigator.vibrate) navigator.vibrate([180, 90, 180]);
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 660;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // Audio blocked by browser policy
    }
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
      binance: 'Binance (BTC/USDC)',
      nu: 'Nu Cajitas (COP)'
    };

    const items = [
      {
        key: 'global66',
        title: 'Global66 — $5 USD',
        desc: 'Meter COP y convertir a USD (6% E.A.)',
        walletId: 'global66'
      },
      {
        key: 'binance',
        title: 'Binance — $5 USD',
        desc: 'Compra semanal BTC / USDC según rebalanceo',
        walletId: 'binance'
      },
      {
        key: 'nu',
        title: 'Nu Cajitas — $5 USD (en COP)',
        desc: `~$${Math.round(5 * state.trm).toLocaleString('es-CO')} COP al escudo 9.35% E.A.`,
        walletId: 'nu'
      },
      {
        key: 'pocket',
        title: overflowOn ? `Desborde Pocket → ${targetNames[state.weekly.overflowTarget]}` : 'Pocket Option — $5 USD',
        desc: overflowOn
          ? 'Pocket ya tiene saldo/ganancia: redirige estos $5 a tu cajita elegida'
          : 'Solo si necesitas fondear tu caja aislada de Trade',
        walletId: overflowOn ? state.weekly.overflowTarget : 'pocket'
      }
    ];

    container.innerHTML = '';
    let doneCount = 0;

    items.forEach((item) => {
      const checked = Boolean(state.weekly.checks[item.key]);
      if (checked) doneCount++;
      const link = getAppLinkAttrs(item.walletId);

      const card = document.createElement('div');
      card.className = `check-card${checked ? ' done' : ''}`;
      card.innerHTML = `
        <label class="check-left">
          <input type="checkbox" data-check="${item.key}" ${checked ? 'checked' : ''} />
          <div>
            <div class="tile-title">${item.title}</div>
            <div class="muted tiny">${item.desc}</div>
          </div>
        </label>
        <a class="mini-link" href="${link.href}" ${link.targetAttr}>Abrir</a>
      `;
      container.appendChild(card);
    });

    container.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const key = e.target.dataset.check;
        state.weekly.checks[key] = e.target.checked;
        saveState();
        renderWeeklyChecks();
        if (e.target.checked) showToast('Aporte semanal marcado');
      });
    });

    document.getElementById('weekLabel').textContent = `Semana ${state.weekly.weekKey} • $20 USD planificados`;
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
    const slot = state.tradeSettings.slot || '04:00';
    const [hh, mm] = slot.split(':');
    const now = new Date();
    const dtStamp = now.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Invest 5K//Plan Hibrido//ES',
      'CALSCALE:GREGORIAN',
      // Evento 1: Sesión Pocket Option (L-J)
      'BEGIN:VEVENT',
      `UID:pocket-trade-${y}${m}${d}@invest5k`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${y}${m}${d}T${hh}${mm}00`,
      `DURATION:PT25M`,
      'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH',
      'SUMMARY:Invest 5K — Sesión Pocket Option (25 min)',
      'DESCRIPTION:Abre Invest 5K -> Pestaña Trade. Checklist pre-mercado + límite 25 min + Stop Loss estricto.',
      'BEGIN:VALARM',
      'TRIGGER:-PT5M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Prepárate para tu bloque de 25 min en Pocket Option',
      'END:VALARM',
      'END:VEVENT',
      // Evento 2: Aporte Semanal Global66 + Binance + Nu (Lunes 8am)
      'BEGIN:VEVENT',
      `UID:weekly-4x5-${y}${m}${d}@invest5k`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${y}${m}${d}T080000`,
      'DURATION:PT15M',
      'RRULE:FREQ=WEEKLY;BYDAY=MO',
      'SUMMARY:Invest 5K — 4 Aportes de $5 USD (Global66, Binance, Nu, Pocket)',
      'DESCRIPTION:Ejecuta tus 4 aportes semanales de $5 USD. Si Pocket Option tiene saldo/ganancia, redirige los $5 a otra cajita.',
      'BEGIN:VALARM',
      'TRIGGER:PT0M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Hora de tus 4 aportes semanales de $5 USD',
      'END:VALARM',
      'END:VEVENT',
      // Evento 3: Drenaje semanal Pocket Option (Viernes 6pm)
      'BEGIN:VEVENT',
      `UID:weekly-skim-${y}${m}${d}@invest5k`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${y}${m}${d}T180000`,
      'DURATION:PT15M',
      'RRULE:FREQ=WEEKLY;BYDAY=FR',
      'SUMMARY:Invest 5K — Drenaje 75% Ganancias Pocket Option + Actualizar Saldos',
      'DESCRIPTION:Si cerraste la semana en ganancia en Pocket Option, retira el 75% hacia Global66/Binance y actualiza saldos en Invest 5K.',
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
    a.download = 'Invest5K_Alertas.ics';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Archivo .ics descargado — ábrelo para importar a tu Calendario');
  });

  document.getElementById('btnEnableNotif').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('Usa el botón .ics para alertas garantizadas en tu calendario');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification('Invest 5K activo', {
        body: 'Recuerda: 4 aportes semanales de $5 USD y sesiones disciplinadas de 25 min.',
        icon: './icon-192.png'
      });
      showToast('Notificación local enviada');
    } else {
      showToast('Permiso no concedido; usa las alertas .ics en tu calendario');
    }
  });

  // ---- TAB 2: TRADE (POCKET OPTION 25 MIN) ----
  const session = {
    active: false,
    locked: false,
    lockReason: '',
    secondsLeft: 25 * 60,
    timerId: null,
    wins: 0,
    losses: 0,
    consecutiveWins: 0,
    consecutiveLosses: 0,
    pnl: 0
  };

  function updateTradeRuleInputs() {
    const ts = state.tradeSettings;
    document.getElementById('ruleMaxOps').value = ts.maxOps;
    document.getElementById('ruleStopWin').value = ts.stopWin;
    document.getElementById('ruleStopLoss').value = ts.stopLoss;
    document.getElementById('tradeStake').value = ts.stake;
    document.getElementById('tradePayout').value = ts.payout;

    document.querySelectorAll('.pill-choice').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.slot === ts.slot);
    });
  }

  document.querySelectorAll('.pill-choice').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tradeSettings.slot = btn.dataset.slot;
      saveState();
      updateTradeRuleInputs();
      showToast(`Horario fijado a ${btn.textContent}`);
    });
  });

  ['ruleMaxOps', 'ruleStopWin', 'ruleStopLoss', 'tradeStake', 'tradePayout'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      state.tradeSettings.maxOps = Math.max(1, Number(document.getElementById('ruleMaxOps').value) || 8);
      state.tradeSettings.stopWin = Math.max(1, Number(document.getElementById('ruleStopWin').value) || 5);
      state.tradeSettings.stopLoss = Math.max(1, Number(document.getElementById('ruleStopLoss').value) || 2);
      state.tradeSettings.stake = Math.max(0.5, parseLocaleNumber(document.getElementById('tradeStake').value) || 1);
      state.tradeSettings.payout = Math.max(50, Math.min(98, Number(document.getElementById('tradePayout').value) || 85));
      saveState();
      renderTradeStats();
    });
  });

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderTradeStats() {
    const ops = session.wins + session.losses;
    const wr = ops > 0 ? Math.round((session.wins / ops) * 100) : 0;
    document.getElementById('timerDisplay').textContent = formatTimer(session.secondsLeft);
    document.getElementById('statOps').textContent = `${ops} / ${state.tradeSettings.maxOps}`;
    document.getElementById('statWL').textContent = `${session.wins}W / ${session.losses}L`;
    document.getElementById('statWr').textContent = `${wr}%`;
    const pnlEl = document.getElementById('statPnl');
    pnlEl.textContent = `${session.pnl >= 0 ? '+' : '-'}${formatUsd(Math.abs(session.pnl))}`;
    pnlEl.style.color = session.pnl > 0 ? '#10b981' : session.pnl < 0 ? '#f87171' : '#eef2ff';

    const canLog = session.active && !session.locked;
    document.getElementById('btnLogWin').disabled = !canLog;
    document.getElementById('btnLogLoss').disabled = !canLog;
    document.getElementById('btnSaveSession').disabled = ops === 0;

    const payoutWarn = document.getElementById('payoutWarnBanner');
    if (payoutWarn) {
      payoutWarn.classList.toggle('hidden', state.tradeSettings.payout >= 85);
    }

    const overconf = document.getElementById('overconfBanner');
    if (overconf) {
      overconf.classList.toggle('hidden', !(session.active && !session.locked && session.consecutiveWins >= 3));
    }

    const lockBanner = document.getElementById('sessionLockBanner');
    lockBanner.classList.toggle('hidden', !session.locked);
    if (session.locked) {
      document.getElementById('lockReasonTitle').textContent = `SESIÓN CERRADA — ${session.lockReason}`;
    }
  }

  function lockSession(reason) {
    session.active = false;
    session.locked = true;
    session.lockReason = reason;
    clearInterval(session.timerId);
    session.timerId = null;
    document.getElementById('sessionStatusText').textContent = 'Sesión bloqueada por disciplina. Guarda en bitácora y cierra Pocket Option.';
    playAlertTone();
    renderTradeStats();
  }

  document.getElementById('btnStartSession').addEventListener('click', () => {
    const checks = Array.from(document.querySelectorAll('.pre-check'));
    if (!checks.every((c) => c.checked)) {
      showToast('Marca los 3 puntos del Checklist Pre-Mercado primero');
      return;
    }
    if (state.tradeSettings.payout < 85) {
      showToast('Regla #4: el activo debe pagar ≥ 85% para operar');
      renderTradeStats();
      return;
    }
    if (session.locked) {
      showToast('Sesión cerrada. Usa Reiniciar solo en tu próximo bloque.');
      return;
    }
    if (session.active) return;

    session.active = true;
    document.getElementById('sessionStatusText').textContent = `En curso (${state.tradeSettings.slot}) • Respeta tus límites`;
    session.timerId = setInterval(() => {
      session.secondsLeft--;
      if (session.secondsLeft <= 0) {
        session.secondsLeft = 0;
        lockSession('LÍMITE DE 25 MINUTOS');
      } else {
        renderTradeStats();
      }
    }, 1000);
    renderTradeStats();
  });

  function resetSession() {
    clearInterval(session.timerId);
    session.active = false;
    session.locked = false;
    session.lockReason = '';
    session.secondsLeft = 25 * 60;
    session.wins = 0;
    session.losses = 0;
    session.consecutiveWins = 0;
    session.consecutiveLosses = 0;
    session.pnl = 0;
    document.getElementById('sessionStatusText').textContent = 'Completa el checklist para iniciar sesión';
    renderTradeStats();
  }

  document.getElementById('btnResetSession').addEventListener('click', resetSession);

  function evaluateSessionLimits() {
    const ops = session.wins + session.losses;
    if (session.consecutiveLosses >= state.tradeSettings.stopLoss) {
      lockSession(`STOP LOSS (${session.consecutiveLosses} pérdidas seguidas)`);
    } else if (session.wins >= state.tradeSettings.stopWin) {
      lockSession(`STOP WIN (${session.wins} ganadas — ¡asegura utilidad!)`);
    } else if (ops >= state.tradeSettings.maxOps) {
      lockSession(`LÍMITE DE ${state.tradeSettings.maxOps} OPERACIONES`);
    }
  }

  document.getElementById('btnLogWin').addEventListener('click', () => {
    if (!session.active || session.locked) return;
    session.wins++;
    session.consecutiveWins++;
    session.consecutiveLosses = 0;
    session.pnl += state.tradeSettings.stake * (state.tradeSettings.payout / 100);
    evaluateSessionLimits();
    renderTradeStats();
  });

  document.getElementById('btnLogLoss').addEventListener('click', () => {
    if (!session.active || session.locked) return;
    session.losses++;
    session.consecutiveWins = 0;
    session.consecutiveLosses++;
    session.pnl -= state.tradeSettings.stake;
    evaluateSessionLimits();
    renderTradeStats();
  });

  document.getElementById('btnSaveSession').addEventListener('click', () => {
    const ops = session.wins + session.losses;
    if (ops === 0) return;
    const wr = Math.round((session.wins / ops) * 100);
    state.sessions.unshift({
      date: todayIso(),
      slot: state.tradeSettings.slot,
      ops,
      wins: session.wins,
      losses: session.losses,
      wr,
      pnl: Number(session.pnl.toFixed(2)),
      reason: session.lockReason || 'Cierre manual'
    });
    if (state.sessions.length > 30) state.sessions.length = 30;
    saveState();
    renderSessionsHistory();
    resetSession();
    showToast('Sesión guardada en tu bitácora');
  });

  function renderSessionsHistory() {
    const list = document.getElementById('sessionsHistoryList');
    document.getElementById('sessionsCountLabel').textContent = `${state.sessions.length} registradas`;
    if (!state.sessions.length) {
      list.innerHTML = '<p class="muted small">Aún no hay sesiones guardadas.</p>';
      return;
    }
    list.innerHTML = state.sessions.slice(0, 8).map((s) => `
      <div class="history-item">
        <div class="row-between">
          <strong>${s.date} (${s.slot})</strong>
          <strong style="color:${s.pnl >= 0 ? '#10b981' : '#f87171'}">${s.pnl >= 0 ? '+' : '-'}${formatUsd(Math.abs(s.pnl))}</strong>
        </div>
        <div class="muted tiny mt-6">${s.wins}W / ${s.losses}L (${s.wr}% WR) • ${s.reason}</div>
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
    box.innerHTML = `Retira <strong>${formatUsd(withdraw)} (75%)</strong> hacia Global66 / Binance / Nu y deja <strong>${formatUsd(keep)} (25%)</strong> en Pocket Option. Además, activa el <em>Desborde</em> en la pestaña Hoy para redirigir los $5 semanales.`;
    box.classList.remove('hidden');
  });

  // ---- TAB 3: BILLETERAS ----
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
      // 1. Fuente oficial Datos Abiertos Colombia (Superfinanciera / BanRep)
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
      // 2. Respaldo tasa de mercado USD/COP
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

  // ---- TAB 4: PROGRESO Y GRÁFICA ----
  function computeMonthlyPace() {
    // Base plan: 4 x $5/week = $20/week (~$86.6/month) + extraMonthly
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

    // Simulate months until $5,000 (cap at 72 months)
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

    const pad = { top: 20, right: 16, bottom: 28, left: 46 };
    const chartW = width - pad.left - pad.right;
    const chartH = height - pad.top - pad.bottom;

    const maxVal = Math.max(GOAL_USD * 1.1, ...projPoints.map((p) => p.value));
    const histCount = Math.max(1, state.history.length - 1);
    const totalSteps = Math.max(12, histCount + horizonMonths);

    const xOf = (step) => pad.left + (step / totalSteps) * chartW;
    const yOf = (val) => pad.top + chartH - (val / maxVal) * chartH;

    // Grid lines
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';

    [0, 1250, 2500, 3750, 5000].forEach((v) => {
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
      ctx.fillText(`$${v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v}`, 4, y + 3);
    });

    // Goal line ($5,000)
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

    // Real history curve
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    state.history.forEach((pt, idx) => {
      const x = xOf(idx);
      const y = yOf(pt.totalUsd);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Real history dots
    ctx.fillStyle = '#10b981';
    state.history.forEach((pt, idx) => {
      ctx.beginPath();
      ctx.arc(xOf(idx), yOf(pt.totalUsd), 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Projection curve
    const startStep = state.history.length - 1;
    ctx.save();
    ctx.strokeStyle = '#3b82f6';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    projPoints.forEach((pt, idx) => {
      const x = xOf(startStep + pt.monthOffset);
      const y = yOf(pt.value);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    // X-axis labels
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Hoy', xOf(startStep) - 8, height - 8);
    ctx.fillText(`+${horizonMonths}m`, width - pad.right - 26, height - 8);
  }

  function renderAllocationBars(totalUsd) {
    const b = state.balances;
    const rows = [
      { label: 'Global66 (USD)', usd: Number(b.global66Usd) || 0 },
      { label: 'Nu Cajitas (COP→USD)', usd: (Number(b.nuCop) || 0) / (Number(state.trm) || 4200) },
      { label: 'Binance (BTC + USDC)', usd: (Number(b.binanceBtcUsd) || 0) + (Number(b.binanceUsdc) || 0) },
      { label: 'Pocket Option', usd: Number(b.pocketUsd) || 0 },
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

  function applyStaticAppLinks() {
    const binanceLink = document.getElementById('linkBinanceGuide');
    const pocketLink = document.getElementById('linkPocketHeader');
    if (binanceLink) {
      const b = getAppLinkAttrs('binance');
      binanceLink.href = b.href;
    }
    if (pocketLink) {
      const p = getAppLinkAttrs('pocket');
      pocketLink.href = p.href;
    }
  }

  // ---- Init ----
  function initRender() {
    const verEl = document.getElementById('appVersionBadge');
    if (verEl) verEl.textContent = `v${APP_VERSION}`;
    applyStaticAppLinks();
    renderHero();
    renderWeeklyChecks();
    renderGlobal66Monthly();
    renderBinanceAdvice();
    updateTradeRuleInputs();
    renderTradeStats();
    renderSessionsHistory();
    renderWallets();
    renderTrmAdvice();
    if (state.trmDate !== todayIso()) {
      fetchOfficialTrm(true);
    }
  }

  initRender();
})();
