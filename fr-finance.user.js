// ==UserScript==
// @name         FR Financial Manager
// @namespace    FR Finance Manager
// @author       Faelion
// @version      1.2.3
// @license      GPL-3.0-only
// @downloadURL  https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @updateURL    https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @description  FR Finance companion for Torn with a draggable launcher and local-first accounting workspace.
// @match        https://www.torn.com/*
// @match        https://torn.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_openInTab
// @connect      fr-bot-86a.pages.dev
// @noframes
// ==/UserScript==

(() => {
  "use strict";

  const API_BASE = "https://fr-bot-86a.pages.dev";
  const TOKEN_KEY = "frFinanceDeviceToken";
  const POSITION_KEY = "frFinanceLauncherPosition";
  const PARKED_PEEK = 10;
  const PANEL_POSITION_KEY = "frFinancePanelPosition";
  const DEVICE_NAME = "Torn browser userscript";
  const DASHBOARD_URL = "https://fr-bot-86a.pages.dev/finance.html";
  let panel, launcher, statusNode, actionNode, financeData = null;
  let busy = false;
  let drag = null;
  let panelDrag = null;

  const style = document.createElement("style");
  style.textContent = `
    #fr-finance-launcher{position:fixed;right:18px;bottom:18px;z-index:2147483000;width:46px;height:46px;border:1px solid #8e62d2;border-radius:50%;background:radial-gradient(circle at 32% 20%,#36303f 0%,#17131d 42%,#050506 78%);color:#d8b8ff;display:grid;place-items:center;padding:0;font:900 14px/1 system-ui,sans-serif;letter-spacing:-.09em;text-shadow:0 0 7px #c18cff,0 1px 0 #fff8;box-shadow:inset 0 2px 5px #ffffff30,inset 0 -5px 9px #000,0 5px 18px #000b,0 0 0 2px #8c5bd044;cursor:grab;touch-action:none;user-select:none;transition:transform .2s ease,box-shadow .2s ease}
    #fr-finance-launcher.parked-right{transform:translateX(calc(100% - 10px))}
    #fr-finance-launcher.parked-left{transform:translateX(calc(-100% + 10px))}
    #fr-finance-launcher.parked-right:active{transform:translateX(calc(100% - 10px)) scale(.96)}
    #fr-finance-launcher.parked-left:active{transform:translateX(calc(-100% + 10px)) scale(.96)}
    #fr-finance-launcher:active{cursor:grabbing;transform:scale(.96)}
    #fr-finance-panel{position:fixed;right:18px;bottom:88px;z-index:2147483000;width:min(365px,calc(100vw - 24px));max-height:min(610px,calc(100vh - 110px));overflow:auto;background:#111016;color:#f4f0fa;border:1px solid #40354d;border-radius:16px;box-shadow:0 18px 60px #000c;font:12px/1.5 system-ui,sans-serif;display:none}
    #fr-finance-panel *{box-sizing:border-box}
    #fr-finance-panel.open{display:block}
    #fr-finance-panel .fr-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #30283a;background:linear-gradient(115deg,#291d38,#15121b);cursor:grab;touch-action:none;user-select:none}#fr-finance-panel .fr-head:active{cursor:grabbing}#fr-finance-panel .fr-head button{touch-action:manipulation;cursor:pointer}
    #fr-finance-panel .fr-head b{font-size:13px;letter-spacing:.02em}
    #fr-finance-panel .fr-close{border:0;background:#ffffff0d;color:#ddd;border-radius:8px;font-size:20px;line-height:1;padding:4px 9px;cursor:pointer}
    #fr-finance-panel .fr-browser-signout{display:none;font:600 10px system-ui,sans-serif;font-size:10px}
    #fr-finance-panel.workspace-open .fr-browser-signout{display:inline-flex;align-items:center;gap:6px}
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
    #fr-finance-panel .fr-tabs{display:flex;gap:6px;margin:0 0 12px;padding:3px;border:1px solid #332a3d;border-radius:10px;background:#0c0a10}
    #fr-finance-panel .fr-tab{flex:1;border:0;border-radius:7px;background:transparent;color:#bcb3c8;padding:8px;font:650 11px system-ui,sans-serif;cursor:pointer}
    #fr-finance-panel .fr-tab[aria-selected="true"]{background:#39264f;color:#fff}
    #fr-finance-panel .fr-setting{padding:11px;border:1px solid #393142;border-radius:10px;background:#19151f;margin:8px 0}
    #fr-finance-panel .fr-setting-title{font-weight:700;margin-bottom:4px}
    #fr-finance-panel .fr-danger{border-color:#754044;background:#3a2027;color:#ffd9dc}
    #fr-finance-panel .fr-setting-actions{display:grid;gap:8px;margin-top:12px}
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
    #fr-finance-panel{background:linear-gradient(155deg,#15121b 0%,#0d0c12 58%,#111019 100%);border:1px solid #514064;border-radius:18px;box-shadow:0 24px 75px #000d,0 0 0 1px #c39aff12;backdrop-filter:blur(18px)}
    #fr-finance-launcher{width:50px;height:50px;border:1px solid #b18be8;background:radial-gradient(circle at 30% 20%,#604a7b 0%,#251b34 48%,#0a0810 100%);color:#eadbff;box-shadow:inset 0 1px 4px #ffffff40,0 8px 26px #000c,0 0 0 4px #a879d21a}
    #fr-finance-panel .fr-head{padding:15px 17px;background:linear-gradient(110deg,#281e36,#17131f 72%);border-bottom:1px solid #41334f}
    #fr-finance-panel .fr-head b{font-size:14px;letter-spacing:.03em}
    #fr-finance-panel .fr-body{padding:16px}
    #fr-finance-panel .fr-state,#fr-finance-panel .fr-setting{background:#17141e;border-color:#383044}
    #fr-finance-panel .fr-btn{background:linear-gradient(135deg,#9364c8,#68449b);border-color:#a77bd8;border-radius:10px;box-shadow:0 4px 14px #0004}
    #fr-finance-panel .fr-secondary{background:#211b2b;border-color:#514261;box-shadow:none}
    #fr-finance-panel .fr-input{background:#0b0910;border-color:#484052;border-radius:10px;min-height:42px}
    #fr-finance-panel .fr-log-restrictions{margin-top:12px;border:1px solid #3b3347;border-radius:11px;background:#15121b;padding:11px}
    #fr-finance-panel .fr-log-restrictions summary{cursor:pointer;font-weight:700;color:#d9c5f5;list-style:none}
    #fr-finance-panel .fr-log-restrictions summary::-webkit-details-marker{display:none}
    #fr-finance-panel .fr-log-restrictions summary:after{content:"＋";float:right;color:#b99adf}
    #fr-finance-panel .fr-log-restrictions[open] summary:after{content:"−"}
    #fr-finance-panel .fr-required-access{display:grid;gap:5px;margin-top:12px;padding:12px;border:1px solid #514261;border-radius:11px;background:linear-gradient(135deg,#211a2c,#17131f)}
    #fr-finance-panel .fr-required-access b{font-size:11px;color:#e5d4fa}
    #fr-finance-panel .fr-required-access span{font-size:11px;color:#e5dfed;line-height:1.55}
    #fr-finance-panel .fr-required-access small{font-size:10px;color:#a9a0b5}
    #fr-finance-panel button:focus-visible,#fr-finance-panel a:focus-visible,#fr-finance-panel input:focus-visible{outline:2px solid #c59aff;outline-offset:2px}

    @media(max-width:480px){#fr-finance-launcher{width:44px;height:44px}#fr-finance-panel{right:10px;bottom:76px;width:calc(100vw - 20px);max-height:calc(100vh - 92px)}#fr-finance-panel .fr-tx-title{max-width:185px}}
    #fr-finance-panel.open.workspace-open{left:10px;top:10px;right:10px;bottom:10px;width:auto;height:auto;max-height:none;overflow:hidden;display:flex;flex-direction:column}
    #fr-finance-panel.workspace-open .fr-body{padding:0;overflow:hidden;flex:1;min-height:0}
    #fr-finance-panel.workspace-open #fr-finance-status,#fr-finance-panel.workspace-open #fr-finance-tabs,#fr-finance-panel.workspace-open #fr-finance-connect-form,#fr-finance-panel.workspace-open #fr-finance-settings,#fr-finance-panel.workspace-open .fr-foot,#fr-finance-panel.workspace-open .fr-version{display:none!important}
    #fr-finance-panel.workspace-open #fr-finance-content{display:block!important;height:100%;min-height:0}
    #fr-finance-panel.workspace-open #fr-finance-content iframe{display:block;width:100%;height:100%;border:0;background:#080808}
    @media(max-width:480px){#fr-finance-panel.open.workspace-open{left:5px;top:5px;right:5px;bottom:5px;width:auto;max-height:none}}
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
        withCredentials: true,
        timeout: 25000,
        onload: response => {
          let data = {};
          try { data = JSON.parse(response.responseText || "{}"); } catch (_) {}
          if (response.status >= 200 && response.status < 300) resolve(data);
          else {
            const responseHeaders = String(response.responseHeaders || "");
            const header = name => {
              const match = responseHeaders.match(new RegExp("^" + name + ":\\s*(.+)$", "im"));
              return match ? match[1].trim() : "";
            };
            const trace = [
              header("X-FR-Proxy-Hop"),
              header("X-FR-Finance-Proxy"),
              header("X-FR-Finance-Service")
            ].filter(Boolean).join(" → ");
            const allowed = header("Allow");
            const diagnostic = [trace, allowed ? "Allowed: " + allowed : ""].filter(Boolean).join(" · ");
            const base = data.error || data.message || ("Request failed (" + response.status + ")");
            const error = new Error(base + (diagnostic ? " [" + diagnostic + "]" : ""));
            error.status = response.status;
            error.response = data;
            reject(error);
          }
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

  async function openSignedDashboard(token, active = true) {
    const handoff = await request("/api/finance/script/session-handoff", "POST", {}, token);
    if (!handoff.code) throw new Error("The secure dashboard sign-in code was not created.");
    return GM_openInTab(
      DASHBOARD_URL + "#finance_handoff=" + encodeURIComponent(handoff.code),
      { active, insert: true }
    );
  }

  async function loadSummary() {
    const token = await GM_getValue(TOKEN_KEY, "");
    if (!token) return;
    const host = panel.querySelector("#fr-finance-content");
    host.hidden = false;
    host.dataset.ready = "1";
    panel.classList.add("open", "workspace-open");
    setStatus("Connected securely. Loading your Finance workspace…", "success");

    let frame = host.querySelector("iframe");
    if (!frame) {
      frame = document.createElement("iframe");
      frame.title = "FR Finance accounting workspace";
      frame.setAttribute("aria-label", "FR Finance accounting workspace");
      frame.referrerPolicy = "no-referrer";
      frame.src = DASHBOARD_URL + "?embedded=userscript";
      frame.addEventListener("load", () => {
        const sendAuth=()=>frame.contentWindow?.postMessage({ type: "FR_FINANCE_AUTH", token }, API_BASE);
        sendAuth();
        // Re-send after the iframe's scripts initialize; the child also emits
        // FR_FINANCE_READY, so either side of the load race can complete auth.
        window.setTimeout(sendAuth, 350);
        window.setTimeout(sendAuth, 1200);
      });
      frame.addEventListener("error", () => setStatus("Finance dashboard could not be loaded. Open the full dashboard link to retry.", "error"));
      host.replaceChildren(frame);
    } else if (frame.contentWindow) {
      frame.contentWindow.postMessage({ type: "FR_FINANCE_AUTH", token }, API_BASE);
    }
  }

  function selectTab(tab) {
    const tabs = panel.querySelector("#fr-finance-tabs");
    const content = panel.querySelector("#fr-finance-content");
    const form = panel.querySelector("#fr-finance-connect-form");
    const settings = panel.querySelector("#fr-finance-settings");
    for (const button of tabs.querySelectorAll("[data-fr-tab]")) {
      button.setAttribute("aria-selected", String(button.dataset.frTab === tab));
    }
    settings.hidden = tab !== "settings";
    content.hidden = tab !== "overview" || !content.dataset.ready;
    form.hidden = tab !== "overview" || form.dataset.visible !== "1";
  }

  function renderSettings(status) {
    const host = panel.querySelector("#fr-finance-settings");
    host.replaceChildren();
    const account = document.createElement("div");
    account.className = "fr-setting";
    const title = document.createElement("div");
    title.className = "fr-setting-title";
    title.textContent = "Torn account";
    const detail = document.createElement("div");
    detail.className = "fr-muted";
    detail.textContent = status.key_invalid
      ? "The saved API key was deleted or revoked."
      : status.key_verification_unavailable
        ? "Torn could not verify the saved API key just now. Try refreshing before relying on its status."
        : status.key_connected
          ? (status.torn_name || "Connected Torn account") + (status.torn_id ? " · " + status.torn_id : "") + " · Key verified"
          : "No API key is currently connected.";
    account.append(title, detail);
    host.append(account);

    const keyActions = document.createElement("div");
    keyActions.className = "fr-setting";
    const keyTitle = document.createElement("div");
    keyTitle.className = "fr-setting-title";
    keyTitle.textContent = "Finance API key";
    const keyHelp = document.createElement("div");
    keyHelp.className = "fr-muted";
    keyHelp.textContent = "Disconnect removes the encrypted API key from FR Finance. Your existing accounting history is kept.";
    keyActions.append(keyTitle, keyHelp);
    if (status.key_connected) {
      const disconnect = document.createElement("button");
      disconnect.type = "button";
      disconnect.className = "fr-btn fr-danger";
      disconnect.textContent = "Disconnect key";
      disconnect.addEventListener("click", async () => {
        if (!window.confirm("Disconnect this Torn API key from FR Finance? Your accounting history will be retained.")) return;
        disconnect.disabled = true;
        disconnect.textContent = "Disconnecting…";
        try {
          const token = await GM_getValue(TOKEN_KEY, "");
          await request("/api/finance/script/disconnect", "POST", {}, token);
          await checkStatus("Torn API key disconnected. Your accounting history is safe.");
          selectTab("overview");
        } catch (error) {
          setStatus(error.message, "error");
          disconnect.disabled = false;
          disconnect.textContent = "Disconnect key";
        }
      });
      keyActions.append(disconnect);
    } else {
      const reconnect = document.createElement("button");
      reconnect.type = "button";
      reconnect.className = "fr-btn";
      reconnect.textContent = "Connect / replace key";
      reconnect.addEventListener("click", () => selectTab("overview"));
      keyActions.append(reconnect);
    }
    host.append(keyActions);

    const device = document.createElement("div");
    device.className = "fr-setting";
    const deviceTitle = document.createElement("div");
    deviceTitle.className = "fr-setting-title";
    deviceTitle.textContent = "This browser";
    const deviceHelp = document.createElement("div");
    deviceHelp.className = "fr-muted";
    deviceHelp.textContent = "Signing out revokes this userscript installation. It does not delete your Finance history or disconnect the key from other authorized devices.";
    const signOut = document.createElement("button");
    signOut.type = "button";
    signOut.className = "fr-btn fr-secondary";
    signOut.style.marginTop = "10px";
    signOut.textContent = "Sign out this browser";
    signOut.addEventListener("click", async () => {
      if (!window.confirm("Sign out and revoke this browser's FR Finance authorization?")) return;
      signOut.disabled = true;
      signOut.textContent = "Signing out…";
      try {
        const token = await GM_getValue(TOKEN_KEY, "");
        await request("/api/finance/script/device/revoke", "POST", {}, token);
        await GM_deleteValue(TOKEN_KEY);
        await showConnectForm("This browser has been signed out. Connect again to authorize it.");
        panel.querySelector("#fr-finance-tabs").hidden = true;
        panel.querySelector("#fr-finance-settings").hidden = true;
        selectTab("overview");
      } catch (error) {
        setStatus(error.message, "error");
        signOut.disabled = false;
        signOut.textContent = "Sign out this browser";
      }
    });
    device.append(deviceTitle, deviceHelp, signOut);
    host.append(device);
  }

  async function showConnectForm(message = "") {
    const host = panel.querySelector("#fr-finance-connect-form");
    const content = panel.querySelector("#fr-finance-content");
    host.dataset.visible = "1";
    content.hidden = true;
    host.hidden = false;
    host.replaceChildren();
    actionNode.hidden = true;
    setStatus(message || "Connect your dedicated Torn API key directly from this panel.");

    const title = document.createElement("div");
    title.className = "fr-section";
    const heading = document.createElement("b");
    heading.textContent = "Connect your Torn API key";
    title.append(heading);
    host.append(title);

    const keyLabel = document.createElement("label");
    keyLabel.textContent = "Torn API key";
    keyLabel.style.cssText = "display:block;margin:8px 0 5px;font-weight:650";
    const keyInput = document.createElement("input");
    keyInput.className = "fr-input";
    keyInput.type = "password";
    keyInput.autocomplete = "off";
    keyInput.spellcheck = false;
    keyInput.placeholder = "Paste your FR Custom API key";
    keyInput.setAttribute("aria-label", "Torn API key");
    keyLabel.append(keyInput);
    host.append(keyLabel);

    const createLink = document.createElement("a");
    createLink.href = "https://www.torn.com/preferences.php#tab=api?step=addNewKey&title=FR%20Financial%20Manager&user=basic,log";
    createLink.target = "_blank";
    createLink.rel = "noopener noreferrer";
    createLink.textContent = "Create key ↗";
    createLink.style.cssText = "display:inline-block;margin:4px 0 12px";
    host.append(createLink);

    const mode = { value: "custom" };

    const logDetails = document.createElement("details");
    logDetails.className = "fr-log-restrictions";
    const logSummary = document.createElement("summary");
    logSummary.textContent = "Restrict log categories (optional)";
    logDetails.append(logSummary);
    const categoryWrap = document.createElement("div");
    categoryWrap.style.cssText = "margin-top:10px;padding:10px;border:1px solid #393142;border-radius:10px;background:#19151f";
    const categoryTitle = document.createElement("div");
    categoryTitle.style.cssText = "font-weight:700;margin-bottom:4px";
    categoryTitle.textContent = "Custom key creation categories";
    const categoryHelp = document.createElement("div");
    categoryHelp.className = "fr-muted";
    categoryHelp.textContent = "By default, FR requests all available log categories and types. Open this section only if you want to restrict access to selected categories (maximum 10).";
    const categoryCount = document.createElement("div");
    categoryCount.className = "fr-muted";
    categoryCount.style.margin = "7px 0";
    categoryCount.textContent = "All logs are enabled by default. Load the catalogue only if you want to restrict them.";
    const loadCategoriesButton = document.createElement("button");
    loadCategoriesButton.type = "button";
    loadCategoriesButton.className = "fr-btn fr-secondary";
    loadCategoriesButton.style.cssText = "width:100%;margin:4px 0 9px";
    loadCategoriesButton.textContent = "Load Finance categories";
    const categoryList = document.createElement("div");
    categoryList.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;max-height:190px;overflow:auto";
    categoryWrap.append(categoryTitle, categoryHelp, categoryCount, loadCategoriesButton, categoryList);
    logDetails.append(categoryWrap);
    host.append(logDetails);

    const connect = document.createElement("button");
    connect.type = "button";
    connect.className = "fr-btn";
    connect.style.cssText = "width:100%;margin-top:12px";
    connect.textContent = "Validate & connect";
    host.append(connect);

    const updateCreateLink = () => {
      const ids = [...categoryList.querySelectorAll('input[type="checkbox"]:checked')].map(input => Number(input.value)).sort((a,b) => a-b);
      const selections = ["basic", "log", "money", "stocks", "properties"];
      const base = "https://www.torn.com/preferences.php#tab=api?step=addNewKey&title=FR%20Financial%20Manager&user=" + selections.join(",");
      createLink.href = ids.length ? base + "&logIds=" + ids.join(",") : base;
      createLink.setAttribute("aria-disabled", "false");
      createLink.textContent = "Create key ↗";
    };
    updateCreateLink();

    connect.addEventListener("click", async () => {
      const key = keyInput.value.trim();
      if (!key) {
        setStatus("Enter your Torn API key first.", "error");
        keyInput.focus();
        return;
      }
      keyInput.value = "";
      connect.disabled = true;
      connect.textContent = "Validating with Torn…";
      setStatus("Validating your key and registering this browser securely…");
      try {
        const existingToken = await GM_getValue(TOKEN_KEY, "");
        const dataSelections = ["money", "stocks", "properties"];
        const result = await request("/api/finance/script/connect", "POST", {
          key,
          mode: "custom",
          data_selections: dataSelections,
          device_token: existingToken || ""
        });
        if (!result.token) throw new Error("FR Finance did not return a device authorization token.");
        await GM_setValue(TOKEN_KEY, result.token);
        // Establish the first-party HttpOnly dashboard cookie in a background tab
        // so opening /finance manually later uses the same signed-in browser session.
        try { await openSignedDashboard(result.token, false); } catch (_) {}
        host.hidden = true;
        setStatus("Connected to " + (result.torn_name || "your Torn account") + ". This browser is registered automatically.", "success");
        await checkStatus();
      } catch (error) {
        setStatus(error.message, "error");
        connect.disabled = false;
        connect.textContent = "Try again";
        keyInput.value = "";
      }
    });

    const financeCategoryNames = new Set([
      "itemmarket", "bazaar", "bazaars", "trade", "trades",
      "moneyin", "moneyincoming", "moneyreceived", "moneyout",
      "moneyoutgoing", "moneysent", "bank", "faction",
      "factionpayout", "factionpayouts", "property", "properties",
      "propertyrental", "offshorebank", "stock", "stocks", "travel"
    ]);
    const renderCategoryRows = rows => {
      const source = Array.isArray(rows) ? rows : rows && typeof rows === "object"
        ? Object.entries(rows).map(([id, value]) => typeof value === "object" ? { id, ...value } : { id, title: value })
        : [];
      const normalized = [];
      for (const row of source) {
        if (!row || typeof row !== "object") continue;
        const id = Number(row.id ?? row.category_id ?? row.log_category_id);
        const name = String(row.title ?? row.name ?? row.label ?? row.category ?? "").trim();
        const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (Number.isSafeInteger(id) && id > 0 && name && financeCategoryNames.has(key)) normalized.push({ category_id: id, name });
      }
      const unique = [...new Map(normalized.map(row => [row.category_id, row])).values()].sort((a,b) => a.name.localeCompare(b.name));
      categoryList.replaceChildren();
      if (!unique.length) {
        categoryCount.textContent = "Torn returned its categories, but none matched FR Finance's supported categories. Please report this to FR.";
        updateCreateLink();
        return;
      }
      for (const row of unique) {
        const label = document.createElement("label");
        label.style.cssText = "display:flex;align-items:flex-start;gap:6px;padding:5px 2px";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = String(row.category_id);
        checkbox.addEventListener("change", () => {
          const selected = categoryList.querySelectorAll('input[type="checkbox"]:checked');
          if (selected.length > 10) {
            checkbox.checked = false;
            setStatus("Custom keys can include up to 10 categories.", "error");
          }
          const count = categoryList.querySelectorAll('input[type="checkbox"]:checked').length;
          categoryCount.textContent = count + " of 10 selected";
          categoryList.querySelectorAll('input[type="checkbox"]').forEach(input => {
            input.disabled = !input.checked && count >= 10;
          });
          updateCreateLink();
        });
        const textNode = document.createElement("span");
        textNode.textContent = row.name;
        label.append(checkbox, textNode);
        categoryList.append(label);
      }
      categoryCount.textContent = "0 of 10 selected";
      updateCreateLink();
    };

    loadCategoriesButton.addEventListener("click", async () => {
      loadCategoriesButton.disabled = true;
      loadCategoriesButton.textContent = "Loading categories…";
      categoryCount.textContent = "Loading the official Finance category list…";
      try {
        const data = await request("/api/finance/catalog");
        const categories = Array.isArray(data.categories) ? data.categories.map(row => ({
          id: row.category_id,
          name: row.name
        })) : [];
        renderCategoryRows(categories);
        if (!categories.length) {
          categoryCount.textContent = data.error || "The Finance category catalogue is not available yet. Please try again shortly.";
        }
      } catch (error) {
        categoryCount.textContent = "Could not load Finance categories: " + error.message;
      } finally {
        loadCategoriesButton.disabled = false;
        loadCategoriesButton.textContent = "Load Finance categories";
      }
    });
  }

  async function checkStatus(message = "") {
    const token = await GM_getValue(TOKEN_KEY, "");
    const content = panel.querySelector("#fr-finance-content");
    const form = panel.querySelector("#fr-finance-connect-form");
    const tabs = panel.querySelector("#fr-finance-tabs");
    const settings = panel.querySelector("#fr-finance-settings");
    if (!token) {
      panel.classList.remove("workspace-open");
      const oldFrame = content.querySelector("iframe");
      if (oldFrame) oldFrame.remove();
      tabs.hidden = false;
      tabs.querySelector('[data-fr-tab="overview"]').textContent = "Login";
      tabs.querySelector('[data-fr-tab="settings"]').hidden = true;
      settings.hidden = true;
      content.dataset.ready = "";
      form.dataset.visible = "1";
      selectTab("overview");
      await showConnectForm(message);
      return;
    }
    try {
      const data = await request("/api/finance/script/status", "GET", null, token);
      if (!data.authorized) throw new Error("Browser authorization is not active.");
      tabs.hidden = false;
      tabs.querySelector('[data-fr-tab="overview"]').textContent = data.key_connected ? "Overview" : "Login";
      tabs.querySelector('[data-fr-tab="settings"]').hidden = !data.key_connected;
      renderSettings(data);
      if (data.key_connected) {
        form.hidden = true;
        form.dataset.visible = "";
        content.hidden = false;
        content.dataset.ready = "1";
        actionNode.hidden = true;
        await loadSummary();
        if (data.key_verification_unavailable) {
          setStatus("Torn could not verify the saved API key right now. Your account connection is unconfirmed.", "error");
        }
      } else {
        content.hidden = true;
        content.dataset.ready = "";
        form.dataset.visible = "1";
        const reason = data.key_invalid
          ? "Your Torn API key was deleted or revoked. Connect a new key to continue."
          : data.key_verification_unavailable
            ? "Torn could not verify the saved key right now. Try refreshing in a moment."
            : "Your browser is authorized, but no Torn API key is connected. Connect one to continue.";
        await showConnectForm(message || reason);
        form.dataset.visible = "1";
      }
      selectTab("overview");
    } catch (error) {
      // Only a definitive 401 means this device token is invalid. A 405,
      // 5xx, proxy outage or timeout must never erase a still-valid token.
      if (Number(error?.status) === 401) {
        await GM_deleteValue(TOKEN_KEY);
        panel.classList.remove("workspace-open");
        const oldFrame = content.querySelector("iframe");
        if (oldFrame) oldFrame.remove();
        tabs.hidden = true;
        settings.hidden = true;
        content.dataset.ready = "";
        await showConnectForm(error.message + " Connect again to authorize this browser.");
      } else {
        setStatus("Could not verify this browser right now: " + error.message +
          ". Your saved authorization was kept. Retry when the FR service is available.", "error");
      }
    }
  }

  function applyLauncherPosition(x, y, parkedSide = "") {
    const size = launcher.offsetWidth || 46;
    const safeX = parkedSide === "left" ? 0 : parkedSide === "right"
      ? Math.max(0, window.innerWidth - size)
      : Math.max(6, Math.min(window.innerWidth - size - 6, x));
    const safeY = Math.max(6, Math.min(window.innerHeight - size - 6, y));
    launcher.style.left = safeX + "px";
    launcher.style.top = safeY + "px";
    launcher.style.right = "auto";
    launcher.style.bottom = "auto";
    launcher.classList.toggle("parked-left", parkedSide === "left");
    launcher.classList.toggle("parked-right", parkedSide === "right");
    return { x: safeX, y: safeY, parkedSide: parkedSide || "" };
  }

  async function saveLauncherPosition(x, y, parkedSide = "") {
    const saved = applyLauncherPosition(x, y, parkedSide);
    await GM_setValue(POSITION_KEY, saved);
  }

  async function restoreLauncherPosition() {
    const pos = await GM_getValue(POSITION_KEY, null);
    if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
    applyLauncherPosition(pos.x, pos.y, pos.parkedSide || "");
  }

  function attachDragging() {
    launcher.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      const wasParked = launcher.classList.contains("parked-left") || launcher.classList.contains("parked-right");
      const rect = launcher.getBoundingClientRect();
      const layoutX = launcher.offsetLeft;
      const layoutY = launcher.offsetTop;
      launcher.classList.remove("parked-left", "parked-right");
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: layoutX, y: layoutY, moved: false, wasParked };
      launcher.setPointerCapture(event.pointerId);
    });
    launcher.addEventListener("pointermove", event => {
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
      if (!drag.moved) return;
      const size = launcher.offsetWidth || 46;
      const x = Math.max(6, Math.min(window.innerWidth - size - 6, drag.x + dx));
      const y = Math.max(6, Math.min(window.innerHeight - size - 6, drag.y + dy));
      launcher.style.left = x + "px";
      launcher.style.top = y + "px";
      launcher.style.right = "auto";
      launcher.style.bottom = "auto";
    });
    launcher.addEventListener("pointerup", async event => {
      if (!drag || drag.id !== event.pointerId) return;
      const state = drag;
      drag = null;
      if (state.moved) {
        const size = launcher.offsetWidth || 46;
        let x = launcher.offsetLeft;
        const y = launcher.offsetTop;
        const edgeDistance = Math.min(x, window.innerWidth - (x + size));
        const parkedSide = edgeDistance <= 30 ? (x + size / 2 < window.innerWidth / 2 ? "left" : "right") : "";
        if (parkedSide === "left") x = 0;
        if (parkedSide === "right") x = window.innerWidth - size;
        await saveLauncherPosition(x, y, parkedSide);
      } else {
        if (state.wasParked) await saveLauncherPosition(state.x, state.y, "");
        panel.classList.toggle("open");
        if (panel.classList.contains("open")) checkStatus();
      }
    });
    launcher.addEventListener("pointercancel", () => { drag = null; });

    const header = panel.querySelector(".fr-head");
    const restorePanelPosition = async () => {
      const pos = await GM_getValue(PANEL_POSITION_KEY, null);
      if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return;
      const width = Math.min(365, window.innerWidth - 20);
      const x = Math.max(4, Math.min(window.innerWidth - width - 4, pos.x));
      const y = Math.max(4, Math.min(window.innerHeight - 52, pos.y));
      panel.style.left = x + "px";
      panel.style.top = y + "px";
      panel.style.right = "auto";
      panel.style.bottom = "auto";
    };
    header.addEventListener("pointerdown", event => {
      if (event.button !== 0 || event.target.closest("button") || panel.classList.contains("workspace-open")) return;
      const rect = panel.getBoundingClientRect();
      panelDrag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: rect.left, y: rect.top, moved: false };
      header.setPointerCapture(event.pointerId);
    });
    header.addEventListener("pointermove", event => {
      if (!panelDrag || panelDrag.id !== event.pointerId) return;
      const dx = event.clientX - panelDrag.startX;
      const dy = event.clientY - panelDrag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 5) panelDrag.moved = true;
      if (!panelDrag.moved) return;
      const rect = panel.getBoundingClientRect();
      const x = Math.max(4, Math.min(window.innerWidth - rect.width - 4, panelDrag.x + dx));
      const y = Math.max(4, Math.min(window.innerHeight - 52, panelDrag.y + dy));
      panel.style.left = x + "px";
      panel.style.top = y + "px";
      panel.style.right = "auto";
      panel.style.bottom = "auto";
    });
    header.addEventListener("pointerup", async event => {
      if (!panelDrag || panelDrag.id !== event.pointerId) return;
      const moved = panelDrag.moved;
      panelDrag = null;
      if (moved) {
        const rect = panel.getBoundingClientRect();
        await GM_setValue(PANEL_POSITION_KEY, { x: rect.left, y: rect.top });
      }
    });
    header.addEventListener("pointercancel", () => { panelDrag = null; });
    window.addEventListener("resize", () => {
      restoreLauncherPosition();
      restorePanelPosition();
    });
    restorePanelPosition();
  }

  async function signOutThisBrowser() {
    if (!window.confirm("Sign out and revoke this browser's FR Finance authorization?")) return;
    const button = panel.querySelector("#fr-finance-browser-signout");
    if (button) { button.disabled = true; button.textContent = "Signing out…"; }
    try {
      const token = await GM_getValue(TOKEN_KEY, "");
      await request("/api/finance/script/device/revoke", "POST", {}, token);
      await GM_deleteValue(TOKEN_KEY);
      panel.classList.remove("workspace-open");
      const content = panel.querySelector("#fr-finance-content");
      content.replaceChildren();
      content.hidden = true;
      content.dataset.ready = "";
      const tabs = panel.querySelector("#fr-finance-tabs");
      tabs.hidden = false;
      tabs.querySelector('[data-fr-tab="overview"]').textContent = "Login";
      tabs.querySelector('[data-fr-tab="settings"]').hidden = true;
      panel.querySelector("#fr-finance-settings").hidden = true;
      selectTab("overview");
      await showConnectForm("This browser has been signed out. Connect again to authorize it.");
    } catch (error) {
      setStatus(error.message, "error");
      if (button) { button.disabled = false; button.textContent = "Sign out"; }
    }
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
      <div class="fr-head"><b>FR Finance</b><div style="display:flex;gap:7px;align-items:center"><button id="fr-finance-browser-signout" class="fr-close fr-browser-signout" type="button">Sign out</button><button class="fr-close" type="button" aria-label="Close">×</button></div></div>
      <div class="fr-body">
        <div id="fr-finance-status" class="fr-state">Checking your FR Finance session…</div>
        <div id="fr-finance-tabs" class="fr-tabs" hidden>
          <button class="fr-tab" type="button" data-fr-tab="overview" aria-selected="true">Overview</button>
          <button class="fr-tab" type="button" data-fr-tab="settings" aria-selected="false">Settings</button>
        </div>
        <button id="fr-finance-action" class="fr-btn" type="button" style="display:none">Connect</button>
        <div id="fr-finance-connect-form"></div>
        <div id="fr-finance-content" hidden></div>
        <div id="fr-finance-settings" hidden></div>
        <div class="fr-foot">
          <a class="fr-btn fr-secondary" href="${DASHBOARD_URL}" target="_blank" rel="noopener noreferrer">Full dashboard ↗</a>
        </div>
        <div class="fr-version">FR Finance · v1.2.2 · Drag to move · Tap to open</div>
      </div>`;
    statusNode = panel.querySelector("#fr-finance-status");
    actionNode = panel.querySelector("#fr-finance-action");
    panel.querySelectorAll("[data-fr-tab]").forEach(button => {
      button.addEventListener("click", () => selectTab(button.dataset.frTab));
    });
    panel.querySelector(".fr-close[aria-label='Close']").addEventListener("click", () => panel.classList.remove("open"));
    panel.querySelector("#fr-finance-browser-signout").addEventListener("click", signOutThisBrowser);
    window.addEventListener("message", async event => {
      if (event.origin !== API_BASE || !event.data || event.data.type !== "FR_FINANCE_READY") return;
      const frame = panel.querySelector("#fr-finance-content iframe");
      if (!frame || event.source !== frame.contentWindow) return;
      const token = await GM_getValue(TOKEN_KEY, "");
      if (token) frame.contentWindow.postMessage({ type: "FR_FINANCE_AUTH", token }, API_BASE);
    });
    const dashboardLink = panel.querySelector(".fr-foot a");
    dashboardLink?.addEventListener("click", async event => {
      event.preventDefault();
      try {
        const token = await GM_getValue(TOKEN_KEY, "");
        if (!token) throw new Error("Connect your browser first.");
        await openSignedDashboard(token, true);
      } catch (error) {
        setStatus(error.message || "Could not open the signed-in dashboard.", "error");
      }
    });
    document.body.append(launcher, panel);
    attachDragging();
    restoreLauncherPosition();
  }

  async function initialize() {
    await checkStatus();
  }

  buildPanel();
  initialize();
})();
