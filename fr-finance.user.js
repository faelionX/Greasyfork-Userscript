// ==UserScript==
// @name         FR Financial Manager
// @namespace    FR Finance Manager
// @author       Faelion
// @version      0.5.0
// @history      0.5.0 - Added floating launcher, compact verified ledger view and direct key registration after secure device linking.
// @history      0.4.1 - Set FR Finance Manager namespace and Faelion author metadata.
// @downloadURL  https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @updateURL    https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @description  Floating companion panel for the FR Financial Manager dashboard.
// @match        https://www.torn.com/*
// @match        https://torn.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @connect      fr-dashboard.wispbyte.app
// @noframes
// ==/UserScript==

(() => {
  "use strict";

  const API_BASE = "https://fr-dashboard.wispbyte.app";
  const TOKEN_KEY = "frFinanceDeviceToken";
  const POSITION_KEY = "frFinanceLauncherPosition";
  const DEVICE_NAME = "Torn browser userscript";
  const DASHBOARD_URL = "https://fr-bot-86a.pages.dev/";
  let panel, launcher, statusNode, actionNode, pairNode;
  let busy = false;
  let drag = null;

  const style = document.createElement("style");
  style.textContent = `
    #fr-finance-launcher{position:fixed;right:18px;bottom:18px;z-index:2147483000;width:58px;height:58px;border:1px solid #8060b6;border-radius:50%;background:linear-gradient(145deg,#8b5bd0,#512b83);color:#fff;display:grid;place-items:center;padding:0;font:800 15px/1 system-ui,sans-serif;letter-spacing:-.08em;box-shadow:0 8px 28px #0009,0 0 0 3px #8b5bd022;cursor:grab;touch-action:none;user-select:none}
    #fr-finance-launcher:active{cursor:grabbing;transform:scale(.96)}
    #fr-finance-panel{position:fixed;right:18px;bottom:88px;z-index:2147483000;width:min(365px,calc(100vw - 24px));max-height:min(610px,calc(100vh - 110px));overflow:auto;background:#111016;color:#f4f0fa;border:1px solid #40354d;border-radius:16px;box-shadow:0 18px 60px #000c;font:12px/1.5 system-ui,sans-serif;display:none}
    #fr-finance-panel *{box-sizing:border-box}
    #fr-finance-panel.open{display:block}
    #fr-finance-panel .fr-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #30283a;background:linear-gradient(115deg,#291d38,#15121b)}
    #fr-finance-panel .fr-head b{font-size:13px;letter-spacing:.02em}
    #fr-finance-panel .fr-close{border:0;background:#ffffff0d;color:#ddd;border-radius:8px;font-size:20px;line-height:1;padding:4px 9px;cursor:pointer}
    #fr-finance-panel .fr-body{padding:14px}
    #fr-finance-panel .fr-muted{color:#a9a2b2}
    #fr-finance-panel .fr-state{padding:10px 11px;border:1px solid #393142;border-radius:9px;background:#1a1621;margin:0 0 12px}
    #fr-finance-panel .fr-error{color:#f09b9b}
    #fr-finance-panel .fr-success{color:#91d8ad}
    #fr-finance-panel .fr-btn{border:1px solid #7555a0;background:#7950ad;color:#fff;border-radius:9px;padding:10px 12px;min-height:39px;font:650 11px system-ui,sans-serif;cursor:pointer}
    #fr-finance-panel .fr-btn:disabled{opacity:.5;cursor:not-allowed}
    #fr-finance-panel .fr-secondary{border-color:#453a50;background:#211b29;color:#e7dfef}
    #fr-finance-panel .fr-input{width:100%;padding:11px;border:1px solid #4b4055;border-radius:9px;background:#0d0b11;color:#fff;font:12px system-ui,sans-serif;outline:none}
    #fr-finance-panel .fr-input:focus{border-color:#9a70d2}
    #fr-finance-panel .fr-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}
    #fr-finance-panel .fr-metric{padding:11px;border:1px solid #342b3e;border-radius:11px;background:linear-gradient(145deg,#1c1723,#15121a);min-width:0}
    #fr-finance-panel .fr-metric small{display:block;color:#a9a2b2;font-size:10px}
    #fr-finance-panel .fr-metric strong{display:block;color:#fff;font-size:15px;line-height:1.35;margin-top:4px;overflow-wrap:anywhere}
    #fr-finance-panel .fr-section{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:15px 0 8px}
    #fr-finance-panel .fr-section b{font-size:12px}
    #fr-finance-panel .fr-list{display:grid;gap:7px}
    #fr-finance-panel .fr-tx{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px;border:1px solid #302838;border-radius:9px;background:#19151f}
    #fr-finance-panel .fr-tx-main{min-width:0}
    #fr-finance-panel .fr-tx-title{display:block;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}
    #fr-finance-panel .fr-tx-sub{display:block;color:#a9a2b2;font-size:10px;margin-top:2px}
    #fr-finance-panel .fr-tx-amount{font-weight:750;white-space:nowrap;font-variant-numeric:tabular-nums}
    #fr-finance-panel .fr-positive{color:#8bd4a8}
    #fr-finance-panel .fr-negative{color:#f09b9b}
    #fr-finance-panel .fr-foot{display:flex;gap:8px;margin-top:13px}
    #fr-finance-panel .fr-foot a{flex:1;text-align:center;text-decoration:none}
    #fr-finance-panel .fr-note{font-size:10px;line-height:1.45;margin-top:9px}
    #fr-finance-panel .fr-version{font-size:10px;color:#9e96a8;margin-top:12px;text-align:center}
    #fr-finance-panel a{color:#d5c0f4}
    @media(max-width:480px){#fr-finance-launcher{width:54px;height:54px}#fr-finance-panel{right:10px;bottom:76px;width:calc(100vw - 20px);max-height:calc(100vh - 92px)}#fr-finance-panel .fr-tx-title{max-width:185px}}
  `;
  document.head.appendChild(style);

  function request(path, method = "GET", body = null, token = "") {
    return new Promise((resolve, reject) => {
      const headers = { Accept: "application/json" };
      if (body !== null) headers["Content-Type"] = "application/json";
      if (token) headers.Authorization = "Bearer " + token;
      GM_xmlhttpRequest({
        method, url: API_BASE + path, headers,
        data: body === null ? undefined : JSON.stringify(body),
        timeout: 25000,
        onload: response => {
          let data = {};
          try { data = JSON.parse(response.responseText || "{}"); } catch (_) {}
          if (response.status >= 200 && response.status < 300) resolve(data);
          else reject(new Error(data.error || data.message || ("Request failed (" + response.status + ")")));
        },
        onerror: () => reject(new Error("Could not reach the FR service.")),
        ontimeout: () => reject(new Error("The FR service did not respond in time."))
      });
    });
  }

  function setStatus(message, kind = "") {
    if (!statusNode) return;
    statusNode.textContent = message;
    statusNode.className = "fr-state" + (kind ? " fr-" + kind : "");
  }

  function money(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "—";
    return "$" + Math.round(amount).toLocaleString();
  }

  function firstNumber(obj, keys) {
    for (const key of keys) {
      if (obj && obj[key] !== undefined && obj[key] !== null && obj[key] !== "") return Number(obj[key]);
    }
    return null;
  }

  function renderSummary(data) {
    const host = panel.querySelector("#fr-finance-content");
    host.replaceChildren();
    const overview = data.overview || {};
    const metrics = [
      ["Income", firstNumber(overview, ["income", "total_income", "income_total"])],
      ["Expenses", firstNumber(overview, ["expenses", "total_expenses", "expense_total"])],
      ["Net cash flow", firstNumber(overview, ["net", "net_cash_flow", "profit", "net_profit"])],
      ["Verified entries", firstNumber(overview, ["entry_count", "entries", "transaction_count"])]
    ];
    const grid = document.createElement("div");
    grid.className = "fr-grid";
    for (const [label, value] of metrics) {
      const card = document.createElement("div");
      card.className = "fr-metric";
      const small = document.createElement("small");
      small.textContent = label;
      const strong = document.createElement("strong");
      strong.textContent = value === null ? "—" : label === "Verified entries" ? Math.round(value).toLocaleString() : money(value);
      card.append(small, strong);
      grid.append(card);
    }
    host.append(grid);

    const section = document.createElement("div");
    section.className = "fr-section";
    const heading = document.createElement("b");
    heading.textContent = "Recent transactions";
    const refresh = document.createElement("button");
    refresh.className = "fr-btn fr-secondary";
    refresh.type = "button";
    refresh.textContent = "Refresh";
    refresh.addEventListener("click", loadSummary);
    section.append(heading, refresh);
    host.append(section);

    const list = document.createElement("div");
    list.className = "fr-list";
    const rows = Array.isArray(data.transactions) ? data.transactions : [];
    if (!rows.length) {
      const empty = document.createElement("div");
      empty.className = "fr-muted";
      empty.textContent = "No verified ledger entries yet. Raw Torn records are not counted as income or expenses.";
      list.append(empty);
    } else {
      for (const row of rows.slice(0, 8)) {
        const item = document.createElement("div");
        item.className = "fr-tx";
        const main = document.createElement("div");
        main.className = "fr-tx-main";
        const title = document.createElement("span");
        title.className = "fr-tx-title";
        title.textContent = row.description || row.title || row.category || "Transaction";
        const sub = document.createElement("span");
        sub.className = "fr-tx-sub";
        const stamp = Number(row.source_timestamp || row.occurred_at || row.timestamp || 0);
        sub.textContent = (row.category || row.account || "Finance") + (stamp ? " · " + new Date(stamp * 1000).toLocaleDateString() : "");
        main.append(title, sub);
        const amount = document.createElement("span");
        const numeric = Number(row.amount || row.signed_amount || 0);
        amount.className = "fr-tx-amount " + (numeric >= 0 ? "fr-positive" : "fr-negative");
        amount.textContent = (numeric > 0 ? "+" : "") + money(numeric);
        item.append(main, amount);
        list.append(item);
      }
    }
    host.append(list);

    const note = document.createElement("div");
    note.className = "fr-muted fr-note";
    note.textContent = data.message || "Only verified ledger entries are shown here.";
    host.append(note);
  }

  async function loadSummary() {
    const token = await GM_getValue(TOKEN_KEY, "");
    if (!token) return;
    const host = panel.querySelector("#fr-finance-content");
    host.textContent = "Loading your Finance summary…";
    try {
      const data = await request("/api/finance/script/summary", "GET", null, token);
      renderSummary(data);
      setStatus("Connected to " + (data.torn_name || "your Torn account"), "success");
    } catch (error) {
      host.textContent = error.message;
      if (/authorization expired|revoked/i.test(error.message)) {
        await GM_deleteValue(TOKEN_KEY);
        checkStatus();
      }
    }
  }

  async function checkStatus() {
    const token = await GM_getValue(TOKEN_KEY, "");
    const keyBox = panel.querySelector("#fr-finance-key-box");
    const content = panel.querySelector("#fr-finance-content");
    if (!token) {
      setStatus("Link this browser to your FR dashboard once to establish your account.");
      pairNode.hidden = false;
      keyBox.hidden = true;
      content.hidden = true;
      actionNode.textContent = "Link with FR dashboard";
      actionNode.disabled = false;
      actionNode.onclick = startPairing;
      return;
    }
    try {
      const data = await request("/api/finance/script/status", "GET", null, token);
      if (!data.authorized) throw new Error("Device authorization is not active.");
      pairNode.hidden = true;
      if (data.key_connected) {
        keyBox.hidden = true;
        content.hidden = false;
        await loadSummary();
      } else {
        keyBox.hidden = false;
        content.hidden = true;
        setStatus("Browser linked. Add your dedicated Torn Custom API key to register Finance.", "success");
        actionNode.textContent = "Register API key";
        actionNode.disabled = false;
        actionNode.onclick = registerKey;
      }
    } catch (error) {
      await GM_deleteValue(TOKEN_KEY);
      pairNode.hidden = false;
      keyBox.hidden = true;
      content.hidden = true;
      setStatus(error.message + " Link this browser again.", "error");
      actionNode.textContent = "Link with FR dashboard";
      actionNode.disabled = false;
      actionNode.onclick = startPairing;
    }
  }

  function randomDeviceCode() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  }

  async function startPairing() {
    if (busy) return;
    busy = true;
    actionNode.disabled = true;
    actionNode.textContent = "Starting…";
    try {
      const deviceCode = randomDeviceCode();
      await GM_setValue("frFinancePendingDeviceCode", deviceCode);
      const result = await request("/api/finance/script/pair/start", "POST", {
        device_code: deviceCode, device_name: DEVICE_NAME
      });
      pairNode.replaceChildren();
      const text = document.createElement("div");
      text.className = "fr-muted";
      text.textContent = "Open FR Finance on your dashboard and approve this one-time browser link:";
      const code = document.createElement("div");
      code.style.cssText = "font:800 22px ui-monospace,monospace;letter-spacing:.14em;text-align:center;padding:13px;margin:10px 0;border:1px dashed #8c70ad;border-radius:10px;background:#0d0b11";
      code.textContent = result.user_code;
      const expiry = document.createElement("div");
      expiry.className = "fr-muted";
      expiry.textContent = "Expires in 5 minutes. This is only needed for the first link.";
      pairNode.append(text, code, expiry);
      setStatus("Waiting for the one-time dashboard approval.");
      actionNode.textContent = "Waiting for approval…";
      pollPairing(deviceCode);
    } catch (error) {
      setStatus(error.message, "error");
      actionNode.textContent = "Try linking again";
      actionNode.disabled = false;
    } finally {
      busy = false;
    }
  }

  async function pollPairing(deviceCode) {
    try {
      const result = await request("/api/finance/script/pair/poll", "POST", { device_code: deviceCode });
      if (result.status === "pending") {
        setTimeout(() => pollPairing(deviceCode), 5000);
        return;
      }
      if (result.status === "approved" && result.token) {
        await GM_setValue(TOKEN_KEY, result.token);
        await GM_deleteValue("frFinancePendingDeviceCode");
        setStatus("Browser linked successfully.", "success");
        actionNode.textContent = "Continue";
        await checkStatus();
        return;
      }
      throw new Error("This link request is no longer valid. Start again.");
    } catch (error) {
      if (/wait before polling/i.test(error.message)) {
        setTimeout(() => pollPairing(deviceCode), 5000);
        return;
      }
      setStatus(error.message, "error");
      actionNode.textContent = "Link again";
      actionNode.disabled = false;
      actionNode.onclick = startPairing;
    }
  }

  async function registerKey() {
    if (busy) return;
    const input = panel.querySelector("#fr-finance-api-key");
    const key = String(input.value || "").trim();
    if (!key) {
      setStatus("Paste your dedicated Torn Custom API key first.", "error");
      return;
    }
    busy = true;
    actionNode.disabled = true;
    actionNode.textContent = "Validating with Torn…";
    try {
      const token = await GM_getValue(TOKEN_KEY, "");
      await request("/api/finance/script/import-key", "POST", { key }, token);
      input.value = "";
      setStatus("Key validated and stored securely on FR. The userscript did not save the key.", "success");
      await checkStatus();
    } catch (error) {
      input.value = "";
      setStatus(error.message, "error");
      actionNode.textContent = "Try registering again";
      actionNode.disabled = false;
    } finally {
      busy = false;
    }
  }

  async function restoreLauncherPosition() {
    const pos = await GM_getValue(POSITION_KEY, null);
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
    const x = Math.max(6, Math.min(window.innerWidth - 64, pos.x));
    const y = Math.max(6, Math.min(window.innerHeight - 64, pos.y));
    launcher.style.left = x + "px";
    launcher.style.top = y + "px";
    launcher.style.right = "auto";
    launcher.style.bottom = "auto";
  }

  function attachDragging() {
    launcher.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      const rect = launcher.getBoundingClientRect();
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: rect.left, y: rect.top, moved: false };
      launcher.setPointerCapture(event.pointerId);
    });
    launcher.addEventListener("pointermove", event => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
      if (!drag.moved) return;
      const x = Math.max(6, Math.min(window.innerWidth - 64, drag.x + dx));
      const y = Math.max(6, Math.min(window.innerHeight - 64, drag.y + dy));
      launcher.style.left = x + "px";
      launcher.style.top = y + "px";
      launcher.style.right = "auto";
      launcher.style.bottom = "auto";
    });
    launcher.addEventListener("pointerup", async event => {
      if (!drag || drag.id !== event.pointerId) return;
      const moved = drag.moved;
      drag = null;
      if (moved) {
        const rect = launcher.getBoundingClientRect();
        await GM_setValue(POSITION_KEY, { x: rect.left, y: rect.top });
      } else {
        panel.classList.toggle("open");
        if (panel.classList.contains("open")) checkStatus();
      }
    });
    launcher.addEventListener("pointercancel", () => { drag = null; });
    window.addEventListener("resize", restoreLauncherPosition);
  }

  function buildPanel() {
    launcher = document.createElement("button");
    launcher.id = "fr-finance-launcher";
    launcher.type = "button";
    launcher.textContent = "FR";
    launcher.setAttribute("aria-label", "Open FR Finance Manager");

    panel = document.createElement("section");
    panel.id = "fr-finance-panel";
    panel.innerHTML = `
      <div class="fr-head"><b>FR Finance</b><button class="fr-close" type="button" aria-label="Close">×</button></div>
      <div class="fr-body">
        <div id="fr-finance-status" class="fr-state">Checking connection…</div>
        <div id="fr-finance-pair"></div>
        <div id="fr-finance-key-box" hidden>
          <p class="fr-muted" style="margin:0 0 8px">First select your financial log categories in the FR Finance dashboard, then enter the matching dedicated Torn Custom API key. FR validates it and stores it encrypted; the script never saves the key.</p>
          <input id="fr-finance-api-key" class="fr-input" type="password" autocomplete="off" spellcheck="false" placeholder="Torn Custom API key">
        </div>
        <button id="fr-finance-action" class="fr-btn" type="button" style="width:100%;margin-top:10px">Checking…</button>
        <div id="fr-finance-content" hidden></div>
        <div class="fr-foot">
          <a class="fr-btn fr-secondary" href="${DASHBOARD_URL}" target="_blank" rel="noopener noreferrer">Full dashboard ↗</a>
        </div>
        <div class="fr-version">FR Financial Manager · 0.5.0 · Drag the round FR button anywhere</div>
      </div>`;
    statusNode = panel.querySelector("#fr-finance-status");
    actionNode = panel.querySelector("#fr-finance-action");
    pairNode = panel.querySelector("#fr-finance-pair");
    panel.querySelector(".fr-close").addEventListener("click", () => panel.classList.remove("open"));
    actionNode.onclick = startPairing;
    document.body.append(launcher, panel);
    attachDragging();
    restoreLauncherPosition();
  }

  buildPanel();
  checkStatus();
})();
