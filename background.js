// ─── Background Service Worker ───────────────────────────────────────────────

const COINGECKO_URL =
  "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd,brl&include_24hr_change=true";

let lastPrices = { bitcoin: null, ethereum: null };
let alertsFired = {};

// ── Safe notification helper ──────────────────────────────────────────────────
// Substitua a função sendNotification no seu background.js por esta:
function sendNotification(id, title, message) {
  return new Promise((resolve) => {
    chrome.notifications.create(
      id,
      {
        type: "basic",
        // Um pixel transparente em Base64 para não carregar arquivos externos
        iconUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
        title: title,
        message: message,
        priority: 2,
        requireInteraction: true
      },
      () => {
        if (chrome.runtime.lastError) {
          console.error("Erro na notificação:", chrome.runtime.lastError.message);
        }
        resolve();
      }
    );
  });
}
// Fetch prices from CoinGecko
async function fetchPrices() {
  try {
    const res = await fetch(COINGECKO_URL);
    if (!res.ok) throw new Error("API error");
    const data = await res.json();

    const prices = {
      bitcoin: {
        usd: data.bitcoin.usd,
        brl: data.bitcoin.brl,
        change24h: data.bitcoin.usd_24h_change,
      },
      ethereum: {
        usd: data.ethereum.usd,
        brl: data.ethereum.brl,
        change24h: data.ethereum.usd_24h_change,
      },
      updatedAt: Date.now(),
    };

    await chrome.storage.local.set({ prices });
    lastPrices = prices;
    await checkAlerts(prices);
    return prices;
  } catch (e) {
    console.error("CryptoWatch: fetch failed", e);
  }
}

// Check user alerts
async function checkAlerts(prices) {
  const { alerts = [] } = await chrome.storage.local.get("alerts");

  for (const alert of alerts) {
    if (!alert.active) continue;

    const coin = prices[alert.coin];
    if (!coin) continue;

    const currentPrice = alert.currency === "brl" ? coin.brl : coin.usd;
    const alertKey = `${alert.id}`;
    const symbol = alert.currency === "brl" ? "R$" : "$";
    const coinName = alert.coin === "bitcoin" ? "Bitcoin" : "Ethereum";

    let triggered = false;
    let message = "";

    if (alert.condition === "above" && currentPrice >= alert.targetPrice) {
      triggered = true;
      message = `${coinName} atingiu ${symbol}${currentPrice.toLocaleString("pt-BR")} (acima de ${symbol}${alert.targetPrice.toLocaleString("pt-BR")})`;
    } else if (
      alert.condition === "below" &&
      currentPrice <= alert.targetPrice
    ) {
      triggered = true;
      message = `${coinName} caiu para ${symbol}${currentPrice.toLocaleString("pt-BR")} (abaixo de ${symbol}${alert.targetPrice.toLocaleString("pt-BR")})`;
    }

    if (triggered && !alertsFired[alertKey]) {
      alertsFired[alertKey] = true;

      await sendNotification(
        `alert_${alertKey}_${Date.now()}`,
        `🚨 Alerta de Preço — ${coinName}`,
        message
      );

      // Set badge so user sees alert even if notification was blocked
      chrome.action.setBadgeText({ text: "!" });
      chrome.action.setBadgeBackgroundColor({ color: "#ff4d6d" });

      // Mark alert as fired (deactivate once triggered)
      const updatedAlerts = alerts.map((a) =>
        a.id === alert.id ? { ...a, active: false, firedAt: Date.now(), message } : a
      );
      await chrome.storage.local.set({ alerts: updatedAlerts });
    } else if (!triggered && alertsFired[alertKey]) {
      // Reset if condition no longer met (for re-trigger)
      delete alertsFired[alertKey];
    }
  }
}

// Set up recurring alarm every 60 seconds
chrome.alarms.create("fetchPrices", { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "fetchPrices") fetchPrices();
});

// Fetch immediately on install/startup
chrome.runtime.onInstalled.addListener(() => fetchPrices());
chrome.runtime.onStartup.addListener(() => fetchPrices());

// Clear badge when popup is opened
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "FETCH_NOW") {
    fetchPrices().then((p) => sendResponse({ success: true, prices: p }));
    return true;
  }

  if (msg.type === "CLEAR_BADGE") {
    chrome.action.setBadgeText({ text: "" });
    sendResponse({ success: true });
    return true;
  }

  if (msg.type === "TEST_NOTIFICATION") {
    sendNotification(
      `test_${Date.now()}`,
      "✅ CryptoWatch — Notificações OK",
      "As notificações de alerta de preço estão funcionando corretamente!"
    ).then(() => sendResponse({ success: true }));
    return true;
  }
});
