// ─── Popup Script ─────────────────────────────────────────────────────────────

const fmt = (n, currency) => {
  const locale = currency === "brl" ? "pt-BR" : "en-US";
  const sym = currency === "brl" ? "BRL" : "USD";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: sym,
    maximumFractionDigits: 2,
  }).format(n);
};

const fmtChange = (n) =>
  `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

// ── Render prices ──────────────────────────────────────────────────────────────
function renderPrices(prices) {
  if (!prices) return;

  // BTC
  const btcUsd = document.getElementById("btc-usd");
  const btcBrl = document.getElementById("btc-brl");
  const btcChange = document.getElementById("btc-change");

  btcUsd.textContent = fmt(prices.bitcoin.usd, "usd");
  btcUsd.classList.remove("loading");
  btcBrl.textContent = fmt(prices.bitcoin.brl, "brl");
  btcBrl.classList.remove("loading");
  btcChange.textContent = fmtChange(prices.bitcoin.change24h);
  btcChange.className = `coin-change ${prices.bitcoin.change24h >= 0 ? "positive" : "negative"}`;

  // ETH
  const ethUsd = document.getElementById("eth-usd");
  const ethBrl = document.getElementById("eth-brl");
  const ethChange = document.getElementById("eth-change");

  ethUsd.textContent = fmt(prices.ethereum.usd, "usd");
  ethUsd.classList.remove("loading");
  ethBrl.textContent = fmt(prices.ethereum.brl, "brl");
  ethBrl.classList.remove("loading");
  ethChange.textContent = fmtChange(prices.ethereum.change24h);
  ethChange.className = `coin-change ${prices.ethereum.change24h >= 0 ? "positive" : "negative"}`;

  // Update time
  const dt = new Date(prices.updatedAt);
  document.getElementById("updateTime").textContent =
    `${dt.getHours().toString().padStart(2, "0")}:${dt.getMinutes().toString().padStart(2, "0")}`;
}

// ── Render alerts ──────────────────────────────────────────────────────────────
function renderAlerts(alerts) {
  const list = document.getElementById("alertsList");

  if (!alerts || alerts.length === 0) {
    list.innerHTML = `
      <div class="empty-state">
        <span class="emoji">🔔</span>
        Nenhum alerta configurado ainda.<br>
        Adicione um acima para ser notificado!
      </div>`;
    return;
  }

  list.innerHTML = alerts.map((alert) => {
    const coinLabel = alert.coin === "bitcoin" ? "BTC" : "ETH";
    const sym = alert.currency === "brl" ? "R$" : "$";
    const condLabel = alert.condition === "above" ? "acima de" : "abaixo de";
    const price = new Intl.NumberFormat(alert.currency === "brl" ? "pt-BR" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(alert.targetPrice);

    const firedLabel = alert.firedAt
      ? `<div class="alert-status">✓ Disparado às ${new Date(alert.firedAt).toLocaleTimeString("pt-BR")}</div>`
      : `<div class="alert-status">${alert.active ? "Aguardando..." : "Desativado"}</div>`;

    return `
      <div class="alert-item ${!alert.active ? "fired" : ""}">
        <div class="alert-info">
          <span class="alert-coin-badge ${alert.coin === "bitcoin" ? "btc" : "eth"}">${coinLabel}</span>
          <div class="alert-desc">${condLabel} ${sym}${price}</div>
          ${firedLabel}
        </div>
        <div class="alert-actions">
          <button class="icon-btn toggle-btn ${alert.active ? "on" : ""}"
            data-id="${alert.id}" title="${alert.active ? "Desativar" : "Ativar"}">
            ${alert.active ? "●" : "○"}
          </button>
          <button class="icon-btn delete-btn" data-id="${alert.id}" title="Remover">✕</button>
        </div>
      </div>`;
  }).join("");

  // Bind delete
  list.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = parseInt(btn.dataset.id);
      const { alerts = [] } = await chrome.storage.local.get("alerts");
      await chrome.storage.local.set({ alerts: alerts.filter((a) => a.id !== id) });
      loadAlerts();
    });
  });

  // Bind toggle
  list.querySelectorAll(".toggle-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = parseInt(btn.dataset.id);
      const { alerts = [] } = await chrome.storage.local.get("alerts");
      const updated = alerts.map((a) =>
        a.id === id ? { ...a, active: !a.active, firedAt: a.active ? null : a.firedAt } : a
      );
      await chrome.storage.local.set({ alerts: updated });
      loadAlerts();
    });
  });
}

async function loadAlerts() {
  const { alerts = [] } = await chrome.storage.local.get("alerts");
  renderAlerts(alerts);
}

// ── Add alert ──────────────────────────────────────────────────────────────────
document.getElementById("addAlertBtn").addEventListener("click", async () => {
  const coin = document.getElementById("alertCoin").value;
  const condition = document.getElementById("alertCondition").value;
  const price = parseFloat(document.getElementById("alertPrice").value);
  const currency = document.getElementById("alertCurrency").value;

  if (!price || price <= 0) {
    document.getElementById("alertPrice").style.borderColor = "var(--red)";
    setTimeout(() => (document.getElementById("alertPrice").style.borderColor = ""), 1500);
    return;
  }

  const { alerts = [] } = await chrome.storage.local.get("alerts");
  const newAlert = {
    id: Date.now(),
    coin,
    condition,
    targetPrice: price,
    currency,
    active: true,
    firedAt: null,
    createdAt: Date.now(),
  };

  await chrome.storage.local.set({ alerts: [...alerts, newAlert] });
  document.getElementById("alertPrice").value = "";
  loadAlerts();

  // Switch to alerts tab to show the new alert
  document.querySelector('[data-tab="alerts"]').click();
});

// ── Tabs ───────────────────────────────────────────────────────────────────────
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    document.getElementById(`panel-${tab.dataset.tab}`).classList.add("active");
  });
});

// ── Refresh button ─────────────────────────────────────────────────────────────
document.getElementById("refreshBtn").addEventListener("click", () => {
  const btn = document.getElementById("refreshBtn");
  btn.classList.add("spinning");
  chrome.runtime.sendMessage({ type: "FETCH_NOW" }, (res) => {
    btn.classList.remove("spinning");
    if (res?.prices) renderPrices(res.prices);
  });
});

// ── Notification permission check ─────────────────────────────────────────────
function checkNotificationPermission() {
  chrome.notifications.getPermissionLevel((level) => {
    const warning = document.getElementById("notifWarning");
    if (level !== "granted") {
      warning.style.display = "block";
    } else {
      warning.style.display = "none";
    }
  });
}

// ── Test notification button ───────────────────────────────────────────────────
document.getElementById("testNotifBtn").addEventListener("click", () => {
  const btn = document.getElementById("testNotifBtn");
  btn.textContent = "Enviando...";
  btn.disabled = true;
  chrome.runtime.sendMessage({ type: "TEST_NOTIFICATION" }, () => {
    setTimeout(() => {
      btn.textContent = "Testar notificação agora";
      btn.disabled = false;
      checkNotificationPermission();
    }, 1500);
  });
});

// ── Init ───────────────────────────────────────────────────────────────────────
async function init() {
  const { prices } = await chrome.storage.local.get("prices");
  renderPrices(prices);
  loadAlerts();
  checkNotificationPermission();

  // Clear badge when popup opens
  chrome.runtime.sendMessage({ type: "CLEAR_BADGE" });

  // Auto-refresh UI every 30s from cached storage
  setInterval(async () => {
    const { prices } = await chrome.storage.local.get("prices");
    renderPrices(prices);
  }, 30000);
}

init();
