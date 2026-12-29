// ==UserScript==
// @name         FR Financial Manager
// @namespace    FR Finance Manager
// @author       Faelion
// @version      3.1.0
// @history      3.1.0 - Add direct Torn-key onboarding inside Torn; device registration is automatic and shares the FR Finance backend.
// @history      0.6.1 - Improved secure dashboard-session linking and connection recovery.
// @history      0.4.1 - Set FR Finance Manager namespace and Faelion author metadata.
// @downloadURL  https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @updateURL    https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @description  FR Finance companion for Torn with direct key setup and a shared Finance account.
// @match        https://www.torn.com/*
// @match        https://torn.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @connect      fr-bot-86a.pages.dev
// @noframes
// ==/UserScript==

(() => {
  "use strict";

  const API_BASE = "https://fr-bot-86a.pages.dev";
  const TOKEN_KEY = "frFinanceDeviceToken";
  const POSITION_KEY = "frFinanceLauncherPosition";
  const DEVICE_NAME = "Torn browser userscript";
  const DASHBOARD_URL = "https://fr-bot-86a.pages.dev/finance.html";
  let panel, launcher, statusNode, actionNode, financeData = null;
  let busy = false;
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
        withCredentials: true,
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

  async function showConnectForm(message = "") {
    const host = panel.querySelector("#fr-finance-connect-form");
    const content = panel.querySelector("#fr-finance-content");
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
    keyInput.placeholder = "Paste your dedicated Torn API key";
    keyInput.setAttribute("aria-label", "Torn API key");
    keyLabel.append(keyInput);
    host.append(keyLabel);

    const createLink = document.createElement("a");
    createLink.href = "https://www.torn.com/preferences.php#tab=api?step=addNewKey&title=FR%20Financial%20Manager&user=basic,log";
    createLink.target = "_blank";
    createLink.rel = "noopener noreferrer";
    createLink.textContent = "Create FR Custom key ↗";
    createLink.href = "#";
    createLink.style.cssText = "display:inline-block;margin:4px 0 12px";
    host.append(createLink);

    const modeLabel = document.createElement("label");
    modeLabel.textContent = "Key access";
    modeLabel.style.cssText = "display:block;margin:4px 0 5px;font-weight:650";
    const mode = document.createElement("select");
    mode.className = "fr-input";
    mode.innerHTML = '<option value="custom">Custom access (recommended)</option><option value="full_access">Full Access</option>';
    modeLabel.append(mode);
    host.append(modeLabel);

    const categoryWrap = document.createElement("div");
    categoryWrap.style.cssText = "margin-top:12px;padding:10px;border:1px solid #393142;border-radius:10px;background:#19151f";
    const categoryTitle = document.createElement("div");
    categoryTitle.style.cssText = "font-weight:700;margin-bottom:4px";
    categoryTitle.textContent = "Torn log categories";
    const categoryHelp = document.createElement("div");
    categoryHelp.className = "fr-muted";
    categoryHelp.textContent = "Select the same categories when creating your Custom key (maximum 10).";
    const categoryCount = document.createElement("div");
    categoryCount.className = "fr-muted";
    categoryCount.style.margin = "7px 0";
    categoryCount.textContent = "Loading categories…";
    const categoryList = document.createElement("div");
    categoryList.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;max-height:190px;overflow:auto";
    categoryWrap.append(categoryTitle, categoryHelp, categoryCount, categoryList);
    host.append(categoryWrap);

    const optionalWrap = document.createElement("div");
    optionalWrap.style.cssText = "margin-top:12px;padding:10px;border:1px solid #393142;border-radius:10px;background:#19151f";
    const optionalTitle = document.createElement("div");
    optionalTitle.style.cssText = "font-weight:700;margin-bottom:6px";
    optionalTitle.textContent = "Optional live balances and holdings";
    optionalWrap.append(optionalTitle);
    const optionalChoices = [
      ["money", "Current money balances"],
      ["stocks", "Current stock holdings"],
      ["properties", "Owned properties"]
    ];
    const optionalInputs = {};
    for (const [value, labelText] of optionalChoices) {
      const label = document.createElement("label");
      label.style.cssText = "display:flex;align-items:center;gap:7px;margin:7px 0";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = value;
      checkbox.checked = mode.value === "full_access";
      optionalInputs[value] = checkbox;
      label.append(checkbox, document.createTextNode(labelText));
      optionalWrap.append(label);
    }
    const optionalNote = document.createElement("div");
    optionalNote.className = "fr-muted";
    optionalNote.textContent = "These are optional snapshots; your historical log import works without them.";
    optionalWrap.append(optionalNote);
    host.append(optionalWrap);

    const connect = document.createElement("button");
    connect.type = "button";
    connect.className = "fr-btn";
    connect.style.cssText = "width:100%;margin-top:12px";
    connect.textContent = "Validate key & connect";
    host.append(connect);

    let categories = [];
    try {
      const result = await request("/api/finance/catalog");
      categories = Array.isArray(result.categories) ? result.categories : [];
      if (!categories.length) throw new Error("No Finance log categories are available yet.");
      categoryList.replaceChildren();
      for (const row of categories) {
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
          updateCreateLink();
          });
        });
        const textNode = document.createElement("span");
        textNode.textContent = row.name;
        label.append(checkbox, textNode);
        categoryList.append(label);
      }
      categoryCount.textContent = "0 of 10 selected";
    } catch (error) {
      categoryCount.textContent = error.message;
    }

    const updateCreateLink = () => {
      const custom = mode.value === "custom";
      const ids = [...categoryList.querySelectorAll('input[type="checkbox"]:checked')].map(input => Number(input.value)).sort((a,b) => a-b);
      if (custom && !ids.length) {
        createLink.href = "#";
        createLink.setAttribute("aria-disabled", "true");
        createLink.textContent = "Select categories to create Custom key";
        return;
      }
      const selections = ["basic", "log"];
      for (const name of ["money", "stocks", "properties"]) if (optionalInputs[name].checked) selections.push(name);
      createLink.href = custom
        ? "https://www.torn.com/preferences.php#tab=api?step=addNewKey&title=FR%20Financial%20Manager&user=" + selections.join(",") + "&logIds=" + ids.join(",")
        : "https://www.torn.com/preferences.php#tab=api?&step=addNewKey&title=FR%20Financial%20Manager&type=4";
      createLink.setAttribute("aria-disabled", "false");
      createLink.textContent = custom ? "Create FR Custom key ↗" : "Create FR Full Access key ↗";
    };

    const syncMode = () => {
      const custom = mode.value === "custom";
      categoryWrap.hidden = !custom;
      for (const checkbox of Object.values(optionalInputs)) {
        checkbox.disabled = mode.value === "full_access";
        if (mode.value === "full_access") checkbox.checked = true;
      }
    };
    mode.addEventListener("change", () => { syncMode(); updateCreateLink(); });
    for (const checkbox of Object.values(optionalInputs)) checkbox.addEventListener("change", updateCreateLink);
    syncMode();
    updateCreateLink();

    connect.addEventListener("click", async () => {
      const key = keyInput.value.trim();
      if (!key) {
        setStatus("Enter your Torn API key first.", "error");
        keyInput.focus();
        return;
      }
      const selected = [...categoryList.querySelectorAll('input[type="checkbox"]:checked')]
        .map(input => Number(input.value));
      if (mode.value === "custom" && (!selected.length || selected.length > 10)) {
        setStatus("Select between 1 and 10 log categories.", "error");
        return;
      }
      keyInput.value = "";
      connect.disabled = true;
      connect.textContent = "Validating with Torn…";
      setStatus("Validating your key and registering this browser securely…");
      try {
        const existingToken = await GM_getValue(TOKEN_KEY, "");
        const dataSelections = Object.entries(optionalInputs)
          .filter(([name, input]) => input.checked && !input.disabled)
          .map(([name]) => name);
        const result = await request("/api/finance/script/connect", "POST", {
          key,
          mode: mode.value,
          category_ids: mode.value === "custom" ? selected : [],
          data_selections: dataSelections,
          device_token: existingToken || ""
        });
        if (!result.token) throw new Error("FR Finance did not return a device authorization token.");
        await GM_setValue(TOKEN_KEY, result.token);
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
  }

  async function checkStatus() {
    const token = await GM_getValue(TOKEN_KEY, "");
    const content = panel.querySelector("#fr-finance-content");
    const form = panel.querySelector("#fr-finance-connect-form");
    if (!token) {
      await showConnectForm();
      return;
    }
    try {
      const data = await request("/api/finance/script/status", "GET", null, token);
      if (!data.authorized) throw new Error("Browser authorization is not active.");
      if (data.key_connected) {
        form.hidden = true;
        content.hidden = false;
        actionNode.hidden = true;
        await loadSummary();
      } else {
        await showConnectForm("Your browser is registered. Enter your Torn API key to connect Finance.");
      }
    } catch (error) {
      await GM_deleteValue(TOKEN_KEY);
      await showConnectForm(error.message + " Connect again to register this browser.");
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
        <div id="fr-finance-status" class="fr-state">Checking your FR Finance session…</div>
        <button id="fr-finance-action" class="fr-btn" type="button" style="display:none">Connect</button>
        <div id="fr-finance-connect-form"></div>
        <div id="fr-finance-content" hidden></div>
        <div class="fr-foot">
          <a class="fr-btn fr-secondary" href="${DASHBOARD_URL}" target="_blank" rel="noopener noreferrer">Full dashboard ↗</a>
        </div>
        <div class="fr-version">FR Financial Manager · 3.1.0 · Drag the round FR button anywhere</div>
      </div>`;
    statusNode = panel.querySelector("#fr-finance-status");
    actionNode = panel.querySelector("#fr-finance-action");
    panel.querySelector(".fr-close").addEventListener("click", () => panel.classList.remove("open"));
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
