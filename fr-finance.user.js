// ==UserScript==
// @name         FR Financial Manager
// @namespace    FR Finance Manager
// @author       Faelion
// @version      0.7.0
// @history      0.7.0 - Restored explicit one-time dashboard approval and retry-safe device pairing.
// @history      0.6.1 - Improved secure dashboard-session linking and connection recovery.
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
  const PENDING_DEVICE_CODE_KEY = "frFinancePendingDeviceCode";
  const PENDING_USER_CODE_KEY = "frFinancePendingUserCode";
  const POSITION_KEY = "frFinanceLauncherPosition";
  const DEVICE_NAME = "Torn browser userscript";
  const DASHBOARD_URL = "https://fr-bot-86a.pages.dev/";
  let panel, launcher, statusNode, actionNode, financeData = null;
  let busy = false;
  let pairPolling = false;
  let drag = null;

  const style = document.createElement("style");
  style.textContent = `
    #fr-finance-launcher{position:fixed;right:18px;bottom:18px;z-index:2147483000;width:46px;height:46px;border:1px solid #8e62d2;border-radius:50%;background:radial-gradient(circle at 32% 20%,#36303f 0%,#17131d 42%,#050506 78%);color:#d8b8ff;display:grid;place-items:center;padding:0;font:900 14px/1 system-ui,sans-serif;letter-spacing:-.09em;text-shadow:0 0 7px #c18cff,0 1px 0 #fff8;box-shadow:inset 0 2px 5px #ffffff30,inset 0 -5px 9px #000,0 5px 18px #000b,0 0 0 2px #8c5bd044;cursor:grab;touch-action:none;user-select:none}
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
    #fr-finance-panel .fr-pairing{padding:12px;border:1px solid #5b4772;border-radius:10px;background:#1b1622;margin:0 0 12px;text-align:center}
    #fr-finance-panel .fr-pairing[hidden]{display:none}
    #fr-finance-panel .fr-pair-code{display:block;margin:8px 0;font:800 23px/1.3 ui-monospace,monospace;letter-spacing:.16em;color:#e2caff}
    #fr-finance-panel .fr-pairing a{display:inline-block;margin-top:6px;font-weight:700}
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
    @media(max-width:480px){#fr-finance-launcher{width:44px;height:44px}#fr-finance-panel{right:10px;bottom:76px;width:calc(100vw - 20px);max-height:calc(100vh - 92px)}#fr-finance-panel .fr-tx-title{max-width:185px}}
  `;
  document.head.appendChild(style);

  function request(path, method = "GET", body = null, token = "") {
    return new Promise((resolve, reject) => {
      const headers = { Accept: "application/json" };
      if (body !== null) headers["Content-Type"] = "application/json";
      headers["X-FR-Client"] = "torn-userscript-v1";
      if (token) headers.Authorization = "Bearer " + token;
      GM_xmlhttpRequest({
        method, url: API_BASE + path, headers,
        data: body === null ? undefined : JSON.stringify(body),
        withCredentials: false,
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

  function renderSummary(data, activeTab = "overview") {
    financeData = data;
    const host = panel.querySelector("#fr-finance-content");
    host.replaceChildren();
    const tabs = document.createElement("div");
    tabs.className = "fr-tabs";
    tabs.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:12px 0";
    for (const [key,label] of [["overview","Overview"],["transactions","Transactions"],["inventory","Inventory"],["assets","Assets"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.className = "fr-btn " + (activeTab === key ? "" : "fr-secondary");
      button.style.cssText = "padding:8px 3px;min-height:34px;font-size:10px";
      button.addEventListener("click", () => renderSummary(financeData, key));
      tabs.append(button);
    }
    host.append(tabs);
    const section = document.createElement("div");
    section.className = "fr-list";
    const addCard = (label,value,sub="") => {
      const card=document.createElement("div");card.className="fr-metric";
      const small=document.createElement("small");small.textContent=label;
      const strong=document.createElement("strong");strong.textContent=value;
      card.append(small,strong);
      if(sub){const note=document.createElement("small");note.textContent=sub;card.append(note);}
      section.append(card);
    };
    if (activeTab === "overview") {
      const overview=data.overview||{};
      const grid=document.createElement("div");grid.className="fr-grid";
      const metrics=[
        ["Income",firstNumber(overview,["income","total_income","income_total"])],
        ["Expenses",firstNumber(overview,["expenses","total_expenses","expense_total"])],
        ["Net cash flow",firstNumber(overview,["net_cash_flow","net","profit"])],
        ["Realized profit",firstNumber(overview,["realized_profit","net_profit"])],
        ["Verified entries",firstNumber(overview,["entry_count","entries","transaction_count"])],
        ["Needs review",firstNumber(overview,["review_count"])]
      ];
      for(const [label,value] of metrics){
        const card=document.createElement("div");card.className="fr-metric";
        const small=document.createElement("small");small.textContent=label;
        const strong=document.createElement("strong");strong.textContent=value===null?"—":label==="Verified entries"||label==="Needs review"?Math.round(value).toLocaleString():money(value);
        card.append(small,strong);grid.append(card);
      }
      section.append(grid);
      const note=document.createElement("div");note.className="fr-muted fr-note";
      note.textContent=data.message||"Only verified ledger entries are included. Unclassified raw Torn records are excluded.";
      section.append(note);
    } else if (activeTab === "transactions") {
      const rows=Array.isArray(data.transactions)?data.transactions:[];
      if(!rows.length){section.textContent="No verified transactions yet. Unclassified activity is not included."; }
      for(const row of rows){
        const item=document.createElement("div");item.className="fr-tx";
        const main=document.createElement("div");main.className="fr-tx-main";
        const title=document.createElement("span");title.className="fr-tx-title";title.textContent=row.description||row.category||"Transaction";
        const sub=document.createElement("span");sub.className="fr-tx-sub";
        const stamp=Number(row.source_timestamp||row.timestamp||0);
        sub.textContent=(row.category||row.entry_type||"Finance")+(stamp?" · "+new Date(stamp*1000).toLocaleDateString():"");
        main.append(title,sub);
        const amount=document.createElement("span");const value=Number(row.amount||0);
        amount.className="fr-tx-amount "+(value>=0?"fr-positive":"fr-negative");
        amount.textContent=(value>0?"+":"")+money(value);
        item.append(main,amount);section.append(item);
      }
    } else if (activeTab === "inventory") {
      const rows=Array.isArray(data.inventory)?data.inventory:[];
      if(!rows.length)section.textContent="No verified inventory lots yet. Purchases and sales must be classified before stock is shown.";
      for(const row of rows){
        const item=document.createElement("div");item.className="fr-tx";
        const main=document.createElement("div");main.className="fr-tx-main";
        const title=document.createElement("span");title.className="fr-tx-title";title.textContent=row.item_name||"Item";
        const sub=document.createElement("span");sub.className="fr-tx-sub";sub.textContent="FIFO cost basis";
        main.append(title,sub);
        const value=document.createElement("span");value.className="fr-tx-amount";value.textContent=Number(row.quantity||0).toLocaleString()+" · "+money(row.cost_basis);
        item.append(main,value);section.append(item);
      }
    } else {
      const rows=Array.isArray(data.assets)?data.assets:[];
      if(!rows.length)section.textContent="No verified asset movements recorded yet.";
      for(const row of rows){
        const item=document.createElement("div");item.className="fr-tx";
        const main=document.createElement("div");main.className="fr-tx-main";
        const title=document.createElement("span");title.className="fr-tx-title";title.textContent=(row.category||"Asset")+" · "+(row.account||"account");
        const sub=document.createElement("span");sub.className="fr-tx-sub";sub.textContent=Number(row.entry_count||0).toLocaleString()+" entries";
        main.append(title,sub);
        const value=document.createElement("span");value.className="fr-tx-amount";value.textContent=money(row.net_recorded_movement||0);
        item.append(main,value);section.append(item);
      }
    }
    host.append(section);
    const foot=document.createElement("div");foot.className="fr-foot";
    const refresh=document.createElement("button");refresh.className="fr-btn fr-secondary";refresh.type="button";refresh.textContent="Refresh";refresh.addEventListener("click",loadSummary);
    foot.append(refresh);host.append(foot);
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

  const pause = ms => new Promise(resolve => window.setTimeout(resolve, ms));

  function makeDeviceCode() {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
  }

  function showPairingCode(code) {
    const box = panel?.querySelector("#fr-finance-pairing");
    const node = panel?.querySelector("#fr-finance-pair-code");
    if (node) node.textContent = code || "";
    if (box) box.hidden = !code;
  }

  async function pollPairing(deviceCode) {
    if (pairPolling || !deviceCode) return;
    pairPolling = true;
    const deadline = Date.now() + 5 * 60 * 1000;
    let expired = false;
    try {
      while (Date.now() < deadline) {
        await pause(5000);
        let result;
        try {
          result = await request("/api/finance/script/pair/poll", "POST", { device_code: deviceCode });
        } catch (error) {
          if (/expired|invalid|no longer valid/i.test(error.message)) {
            expired = true;
            break;
          }
          setStatus("Waiting for dashboard approval… " + error.message);
          continue;
        }
        if (result.status === "approved" && result.token) {
          await GM_setValue(TOKEN_KEY, result.token);
          await GM_deleteValue(PENDING_DEVICE_CODE_KEY);
          await GM_deleteValue(PENDING_USER_CODE_KEY);
          showPairingCode("");
          setStatus("Device approved. Connecting securely…", "success");
          actionNode.textContent = "Connecting…";
          await checkStatus();
          return;
        }
        if (result.status === "pending") {
          setStatus("Waiting for you to approve this browser in the FR dashboard.");
          continue;
        }
        if (result.status === "complete") {
          expired = true;
          break;
        }
      }
    } catch (error) {
      setStatus(error.message || "Could not complete device pairing.", "error");
      actionNode.textContent = "Retry approval check";
      actionNode.disabled = false;
      actionNode.onclick = () => pollPairing(deviceCode);
    } finally {
      pairPolling = false;
    }
    if (expired || Date.now() >= deadline) {
      await GM_deleteValue(PENDING_DEVICE_CODE_KEY);
      await GM_deleteValue(PENDING_USER_CODE_KEY);
      showPairingCode("");
      setStatus("This one-time code expired. Create a new code and approve it in the FR dashboard.", "error");
      actionNode.textContent = "Create new code";
      actionNode.disabled = false;
      actionNode.onclick = startOrResumePairing;
    }
  }

  async function startOrResumePairing() {
    if (busy) return;
    busy = true;
    actionNode.disabled = true;
    actionNode.textContent = "Preparing secure link…";
    try {
      let deviceCode = await GM_getValue(PENDING_DEVICE_CODE_KEY, "");
      let userCode = await GM_getValue(PENDING_USER_CODE_KEY, "");
      if (!deviceCode || !userCode) {
        deviceCode = makeDeviceCode();
        await GM_setValue(PENDING_DEVICE_CODE_KEY, deviceCode);
        const started = await request("/api/finance/script/pair/start", "POST", {
          device_code: deviceCode,
          device_name: DEVICE_NAME
        });
        if (!started.user_code) throw new Error("FR did not create a pairing code. Please retry.");
        userCode = started.user_code;
        await GM_setValue(PENDING_USER_CODE_KEY, userCode);
      }
      showPairingCode(userCode);
      setStatus("Enter this one-time code in Financial Manager → Settings → Userscript devices. It expires in 5 minutes.");
      actionNode.textContent = "Waiting for approval…";
      actionNode.disabled = true;
      void pollPairing(deviceCode);
    } catch (error) {
      setStatus(error.message, "error");
      actionNode.textContent = "Retry pairing";
      actionNode.disabled = false;
      actionNode.onclick = startOrResumePairing;
    } finally {
      busy = false;
    }
  }

  async function checkStatus() {
    const token = await GM_getValue(TOKEN_KEY, "");
    const keyBox = panel.querySelector("#fr-finance-key-box");
    const content = panel.querySelector("#fr-finance-content");
    if (!token) {
      keyBox.hidden = true;
      content.hidden = true;
      actionNode.hidden = false;
      const pendingDeviceCode = await GM_getValue(PENDING_DEVICE_CODE_KEY, "");
      const pendingUserCode = await GM_getValue(PENDING_USER_CODE_KEY, "");
      if (pendingDeviceCode && pendingUserCode) {
        showPairingCode(pendingUserCode);
        actionNode.textContent = "Waiting for approval…";
        actionNode.disabled = true;
        actionNode.onclick = startOrResumePairing;
        setStatus("Approve this browser in Financial Manager → Settings → Userscript devices.");
        void pollPairing(pendingDeviceCode);
      } else {
        showPairingCode("");
        actionNode.textContent = "Create pairing code";
        actionNode.disabled = false;
        actionNode.onclick = startOrResumePairing;
        void startOrResumePairing();
      }
      return;
    }
    try {
      const data = await request("/api/finance/script/status", "GET", null, token);
      if (!data.authorized) throw new Error("Browser authorization is not active.");
      showPairingCode("");
      if (data.key_connected) {
        keyBox.hidden = true;
        content.hidden = false;
        actionNode.hidden = true;
        await loadSummary();
      } else {
        keyBox.hidden = false;
        content.hidden = true;
        actionNode.hidden = false;
        actionNode.textContent = "Register API key";
        actionNode.disabled = false;
        actionNode.onclick = registerKey;
        setStatus("Browser approved. Add your dedicated Torn Custom API key.", "success");
      }
    } catch (error) {
      await GM_deleteValue(TOKEN_KEY);
      await GM_deleteValue(PENDING_DEVICE_CODE_KEY);
      await GM_deleteValue(PENDING_USER_CODE_KEY);
      keyBox.hidden = true;
      content.hidden = true;
      actionNode.hidden = false;
      showPairingCode("");
      setStatus(error.message + " Create a new one-time code and approve this browser again.", "error");
      actionNode.textContent = "Create new code";
      actionNode.disabled = false;
      actionNode.onclick = startOrResumePairing;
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
      const x = Math.max(6, Math.min(window.innerWidth - 52, drag.x + dx));
      const y = Math.max(6, Math.min(window.innerHeight - 52, drag.y + dy));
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
        <div id="fr-finance-status" class="fr-state">Preparing a secure one-time device link…</div>
        <div id="fr-finance-pairing" class="fr-pairing" hidden><b>Approve this browser</b><p class="fr-muted" style="margin:5px 0">Enter this one-time code in your signed-in FR dashboard.</p><strong id="fr-finance-pair-code" class="fr-pair-code"></strong><a href="${DASHBOARD_URL}" target="_blank" rel="noopener noreferrer">Open FR dashboard to approve ↗</a></div>
          <div id="fr-finance-key-box" hidden>
          <p class="fr-muted" style="margin:0 0 8px">First select your financial log categories in the FR Finance dashboard, then enter the matching dedicated Torn Custom API key. FR validates it and stores it encrypted; the script never saves the key.</p>
          <input id="fr-finance-api-key" class="fr-input" type="password" autocomplete="off" spellcheck="false" placeholder="Torn Custom API key">
        </div>
        <button id="fr-finance-action" class="fr-btn" type="button" style="width:100%;margin-top:10px">Connect</button>
        <div id="fr-finance-content" hidden></div>
        <div class="fr-foot">
          <a class="fr-btn fr-secondary" href="${DASHBOARD_URL}" target="_blank" rel="noopener noreferrer">Full dashboard ↗</a>
        </div>
        <div class="fr-version">FR Financial Manager · 0.7.0 · Drag the round FR button anywhere</div>
      </div>`;
    statusNode = panel.querySelector("#fr-finance-status");
    actionNode = panel.querySelector("#fr-finance-action");
    panel.querySelector(".fr-close").addEventListener("click", () => panel.classList.remove("open"));
    actionNode.onclick = startOrResumePairing;
    document.body.append(launcher, panel);
    attachDragging();
    restoreLauncherPosition();
  }

  async function initialize() {
    const existingToken = await GM_getValue(TOKEN_KEY, "");
    if (existingToken) await checkStatus();
    else await startOrResumePairing();
  }

  buildPanel();
  initialize();
})();
