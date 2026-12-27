// ==UserScript==
// @name         FR Financial Manager
// @namespace    FR Finance Manager
// @author       Faelion
// @version      0.4.1
// @history      0.4.1 - Set FR Finance Manager namespace and Faelion author metadata.
// @history      0.4.0 - Added dashboard release information and version checks.
// @history      0.3.0 - Added recent imported activity and secure dashboard pairing.
// @downloadURL  https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @updateURL    https://raw.githubusercontent.com/faelionX/Greasyfork-Userscript/main/fr-finance.user.js
// @description  Secure companion panel for the FR Financial Manager dashboard.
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
  const DEVICE_NAME = "Torn browser userscript";
  let panel;
  let statusNode;
  let actionNode;
  let pairCodeNode;
  let pollTimer = null;
  let busy = false;
  let pendingLegacyKey = "";

  const style = document.createElement("style");
  style.textContent = `
    #fr-finance-launcher{position:fixed;right:18px;bottom:18px;z-index:2147483000;border:1px solid #3b3b3b;border-radius:8px;background:#101010;color:#eee;padding:10px 14px;font:600 12px/1.2 system-ui,sans-serif;box-shadow:0 8px 30px #0008;cursor:pointer}
    #fr-finance-launcher:hover{background:#1a1a1a}
    #fr-finance-panel{position:fixed;right:18px;bottom:66px;z-index:2147483000;width:min(360px,calc(100vw - 28px));max-height:min(560px,calc(100vh - 95px));overflow:auto;background:#101010;color:#eee;border:1px solid #353535;border-radius:10px;box-shadow:0 16px 50px #000b;font:12px/1.55 system-ui,sans-serif;display:none}
    #fr-finance-panel *{box-sizing:border-box}
    #fr-finance-panel.open{display:block}
    #fr-finance-panel .fr-head{display:flex;align-items:center;justify-content:space-between;padding:13px 15px;border-bottom:1px solid #292929}
    #fr-finance-panel .fr-head b{font-size:13px;letter-spacing:.02em}
    #fr-finance-panel .fr-close{border:0;background:transparent;color:#aaa;font-size:19px;cursor:pointer;padding:0 2px}
    #fr-finance-panel .fr-body{padding:15px}
    #fr-finance-panel .fr-muted{color:#999}
    #fr-finance-panel .fr-state{padding:10px 11px;border:1px solid #303030;border-radius:6px;background:#151515;margin:10px 0 13px}
    #fr-finance-panel .fr-btn{border:1px solid #555;background:#e7e7e7;color:#111;border-radius:5px;padding:9px 12px;font:600 11px system-ui,sans-serif;cursor:pointer}
    #fr-finance-panel .fr-btn:disabled{opacity:.5;cursor:not-allowed}
    #fr-finance-panel .fr-secondary{border:1px solid #444;background:#171717;color:#ddd}
    #fr-finance-panel .fr-code{font:700 20px/1.3 ui-monospace,monospace;letter-spacing:.13em;padding:12px;text-align:center;background:#080808;border:1px dashed #555;border-radius:6px;margin:10px 0}
    #fr-finance-panel .fr-error{color:#e49a9a}
    #fr-finance-panel .fr-success{color:#8ac9a4}
    #fr-finance-panel a{color:#c8d9f0}
    #fr-finance-panel .fr-head{background:linear-gradient(120deg,#211a2d,#101010)}
    #fr-finance-panel .fr-body{padding:16px}
    #fr-finance-panel .fr-btn{min-height:38px;transition:filter .15s,transform .15s}
    #fr-finance-panel .fr-btn:hover{filter:brightness(1.08);transform:translateY(-1px)}
    #fr-finance-panel .fr-state{border-radius:8px}
    #fr-finance-panel .fr-activity{margin-top:14px;border-top:1px solid #292929;padding-top:12px}
    #fr-finance-panel .fr-activity-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
    #fr-finance-panel .fr-activity-list{display:grid;gap:7px;max-height:230px;overflow:auto}
    #fr-finance-panel .fr-activity-item{padding:9px 10px;border:1px solid #2b2b2b;border-radius:7px;background:#151515}
    #fr-finance-panel .fr-activity-item b{display:block;font-size:11px;color:#eee}
    #fr-finance-panel .fr-activity-item small{display:block;color:#999;font-size:10px;margin-top:3px}
    #fr-finance-panel .fr-activity-notice{font-size:10px;color:#999;line-height:1.5;margin-top:8px}
    #fr-finance-panel .fr-version{font-size:10px;color:#999;padding:9px 11px;border:1px solid #303030;border-radius:7px;background:#151515;margin:10px 0}
    #fr-finance-panel .fr-version b{color:#eee}
    #fr-finance-panel .fr-version a{display:inline-block;margin-top:4px;font-weight:700}
    @media(max-width:480px){#fr-finance-launcher{right:10px;bottom:10px}#fr-finance-panel{right:10px;bottom:58px;width:calc(100vw - 20px)}}
  `;
  document.head.appendChild(style);

  function request(path, method = "GET", body = null, token = "") {
    return new Promise((resolve, reject) => {
      const headers = { "Accept": "application/json" };
      if (body !== null) headers["Content-Type"] = "application/json";
      if (token) headers["Authorization"] = "Bearer " + token;
      GM_xmlhttpRequest({
        method,
        url: API_BASE + path,
        headers,
        data: body === null ? undefined : JSON.stringify(body),
        timeout: 20000,
        onload: (response) => {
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

  function setStatus(text, kind = "") {
    if (!statusNode) return;
    statusNode.textContent = text;
    statusNode.className = "fr-state" + (kind ? " fr-" + kind : "");
  }

  function renderActivity(data) {
    const host = panel?.querySelector("#fr-finance-activity-list");
    const notice = panel?.querySelector("#fr-finance-activity-notice");
    if (!host) return;
    host.replaceChildren();
    const rows = Array.isArray(data?.activity) ? data.activity : [];
    if (!rows.length) {
      const empty = document.createElement("div");
      empty.className = "fr-muted";
      empty.textContent = "No imported Torn log records yet. Run the 50-log test or sync from the FR dashboard.";
      host.append(empty);
    } else {
      for (const row of rows.slice(0, 30)) {
        const item = document.createElement("div");
        item.className = "fr-activity-item";
        const title = document.createElement("b");
        title.textContent = row.title || "Torn activity";
        const detail = document.createElement("small");
        const stamp = Number(row.timestamp) > 0
          ? new Date(Number(row.timestamp) * 1000).toLocaleString()
          : "Unknown date";
        detail.textContent = stamp + " · " + (row.parse_status || "pending");
        item.append(title, detail);
        host.append(item);
      }
    }
    if (notice) notice.textContent = data?.notice || "Imported activity is read-only in this companion panel.";
  }

  async function loadActivity() {
    const token = await GM_getValue(TOKEN_KEY, "");
    if (!token) return;
    const host = panel?.querySelector("#fr-finance-activity-list");
    if (host) host.textContent = "Loading recent activity…";
    try {
      const data = await request("/api/finance/script/activity?limit=30", "GET", null, token);
      renderActivity(data);
    } catch (error) {
      if (host) host.textContent = error.message;
    }
  }

  function renderPairing(code) {
    if (!pairCodeNode) return;
    pairCodeNode.innerHTML = "";
    const label = document.createElement("div");
    label.className = "fr-muted";
    label.textContent = "Enter this one-time code in Financial Manager → Connect the Torn userscript.";
    const value = document.createElement("div");
    value.className = "fr-code";
    value.textContent = code;
    const expiry = document.createElement("div");
    expiry.className = "fr-muted";
    expiry.textContent = "Expires in 5 minutes. Keep this code private.";
    pairCodeNode.append(label, value, expiry);
  }

  function clearPairing() {
    if (pairCodeNode) pairCodeNode.innerHTML = "";
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = null;
  }

  function randomDeviceCode() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  async function checkStatus() {
    const token = await GM_getValue(TOKEN_KEY, "");
    if (!token) {
      setStatus("Not paired with your FR dashboard.");
      actionNode.textContent = "Pair with FR dashboard";
      actionNode.disabled = false;
      actionNode.onclick = startPairing;
      const legacyToggle = panel.querySelector("#fr-finance-legacy-toggle");
      if (legacyToggle) { legacyToggle.hidden = false; legacyToggle.disabled = false; }
      return;
    }
    try {
      const data = await request("/api/finance/script/status", "GET", null, token);
      if (!data.authorized) throw new Error("Device authorization is not active.");
      const legacyToggle = panel.querySelector("#fr-finance-legacy-toggle");
      if (legacyToggle) {
        legacyToggle.hidden = Boolean(data.key_connected);
        legacyToggle.disabled = false;
      }
      const activityPanel = panel?.querySelector("#fr-finance-activity");
      if (activityPanel) activityPanel.hidden = !data.key_connected;
      if (data.key_connected) {
        setStatus("Connected to " + (data.torn_name || "your Torn account") + ". The API key stays on the FR server.", "success");
        actionNode.textContent = "Refresh connection";
        await loadActivity();
      } else {
        setStatus("This device is paired, but no Finance key is connected yet. Connect it in the FR dashboard.", "error");
        actionNode.textContent = "Check again";
        const activity = panel?.querySelector("#fr-finance-activity");
        if (activity) activity.hidden = true;
      }
      actionNode.disabled = false;
      actionNode.onclick = checkStatus;
    } catch (error) {
      await GM_deleteValue(TOKEN_KEY);
      const activity = panel?.querySelector("#fr-finance-activity");
      const activityList = panel?.querySelector("#fr-finance-activity-list");
      if (activity) activity.hidden = true;
      if (activityList) activityList.replaceChildren();
      const legacyToggle = panel.querySelector("#fr-finance-legacy-toggle");
      if (legacyToggle) legacyToggle.hidden = false;
      setStatus(error.message + " Pair this device again.", "error");
      actionNode.textContent = "Pair with FR dashboard";
      actionNode.disabled = false;
      actionNode.onclick = startPairing;
    }
  }

  async function startPairing() {
    if (busy) return;
    busy = true;
    actionNode.disabled = true;
    actionNode.onclick = null;
    actionNode.textContent = "Starting…";
    const legacyToggle = panel.querySelector("#fr-finance-legacy-toggle");
    if (legacyToggle) legacyToggle.disabled = true;
    clearPairing();
    const deviceCode = randomDeviceCode();
    await GM_setValue("frFinancePendingDeviceCode", deviceCode);
    try {
      const result = await request("/api/finance/script/pair/start", "POST", {
        device_code: deviceCode,
        device_name: DEVICE_NAME,
        has_legacy_key: Boolean(pendingLegacyKey)
      });
      renderPairing(result.user_code);
      setStatus("Waiting for approval in the FR dashboard.");
      actionNode.textContent = "Waiting for approval…";
      pollPairing(deviceCode);
    } catch (error) {
      setStatus(error.message, "error");
      actionNode.textContent = "Try pairing again";
      actionNode.disabled = false;
      if (legacyToggle) legacyToggle.disabled = false;
    } finally {
      busy = false;
    }
  }

  async function pollPairing(deviceCode) {
    if (pollTimer) clearTimeout(pollTimer);
    try {
      const result = await request("/api/finance/script/pair/poll", "POST", { device_code: deviceCode });
      if (result.status === "pending") {
        pollTimer = setTimeout(() => pollPairing(deviceCode), 5000);
        return;
      }
      if (result.status === "complete") {
        setStatus("Pairing has already been completed. If this is not your connected browser, pair again.", "error");
        actionNode.textContent = "Pair again";
        actionNode.disabled = false;
        actionNode.onclick = startPairing;
        const legacyToggle = panel.querySelector("#fr-finance-legacy-toggle");
        if (legacyToggle) legacyToggle.disabled = false;
        clearPairing();
        return;
      }
      if (result.status === "approved" && result.token) {
        await GM_setValue(TOKEN_KEY, result.token);
        await GM_deleteValue("frFinancePendingDeviceCode");
        clearPairing();
        let transferMessage = "";
        let transferKind = "";
        if (pendingLegacyKey && result.allow_legacy_import) {
          const legacyKey = pendingLegacyKey;
          try {
            await request("/api/finance/script/import-key", "POST", { key: legacyKey }, result.token);
            transferMessage = "Device paired and the existing key was securely imported. The script's temporary copy was cleared.";
            transferKind = "success";
          } catch (error) {
            transferMessage = "Device paired, but the key could not be imported: " + error.message + " Connect it in the dashboard instead.";
            transferKind = "error";
          } finally {
            pendingLegacyKey = "";
          }
        } else if (pendingLegacyKey) {
          transferMessage = "Device paired. The key was not transferred; connect it in the dashboard instead.";
          transferKind = "error";
          pendingLegacyKey = "";
        }
        actionNode.textContent = "Refresh connection";
        actionNode.disabled = false;
        actionNode.onclick = checkStatus;
        await checkStatus();
        if (transferMessage) setStatus(transferMessage, transferKind);
        return;
      }
      throw new Error("Unexpected pairing response.");
    } catch (error) {
      if (/wait before polling/i.test(error.message)) {
        pollTimer = setTimeout(() => pollPairing(deviceCode), 5000);
        return;
      }
      clearPairing();
      await GM_deleteValue("frFinancePendingDeviceCode");
      setStatus(error.message, "error");
      actionNode.textContent = "Pair again";
      actionNode.disabled = false;
      actionNode.onclick = startPairing;
      const legacyToggle = panel.querySelector("#fr-finance-legacy-toggle");
      if (legacyToggle) legacyToggle.disabled = false;
    }
  }

  function buildPanel() {
    const launcher = document.createElement("button");
    launcher.id = "fr-finance-launcher";
    launcher.type = "button";
    launcher.textContent = "FR Finance";
    launcher.addEventListener("click", () => panel.classList.toggle("open"));

    panel = document.createElement("section");
    panel.id = "fr-finance-panel";
    panel.innerHTML = `
      <div class="fr-head"><b>FR Financial Manager</b><button class="fr-close" type="button" aria-label="Close">×</button></div>
      <div class="fr-body">
        <div class="fr-muted">Your Torn financial records are managed by your FR dashboard. The script uses the dashboard key and does not need you to enter it again. Optional key migration is available only if you are moving from another script.</div>
        <div id="fr-finance-status" class="fr-state">Checking connection…</div>
        <div class="fr-version">Installed userscript version: <b>0.4.0</b><br><a href="https://greasyfork.org/en/scripts/613231-fr-financial-manager" target="_blank" rel="noopener noreferrer">Check updates on Greasy Fork ↗</a></div>
        <div id="fr-finance-pair-code"></div>
        <button id="fr-finance-action" class="fr-btn" type="button">Pair with FR dashboard</button>
        <div id="fr-finance-activity" class="fr-activity" hidden>
          <div class="fr-activity-head"><b>Recent imported activity</b><button id="fr-finance-activity-refresh" class="fr-btn fr-secondary" type="button">Refresh</button></div>
          <div id="fr-finance-activity-list" class="fr-activity-list"><div class="fr-muted">Waiting for connection…</div></div>
          <div id="fr-finance-activity-notice" class="fr-activity-notice"></div>
        </div>
        <div style="margin-top:12px">
          <button id="fr-finance-legacy-toggle" class="fr-btn fr-secondary" type="button">Migrate a key from another script</button>
          <div id="fr-finance-legacy-panel" style="display:none;margin-top:10px">
            <div class="fr-muted" style="margin-bottom:7px">Optional. Tampermonkey isolates storage between scripts, so FR cannot read another script's key automatically. Paste it here only if you want to migrate it; it stays in this tab's memory and is sent only after you approve pairing in the dashboard.</div>
            <input id="fr-finance-legacy-key" type="password" autocomplete="off" placeholder="Existing dedicated Torn custom key" style="width:100%;padding:9px;border:1px solid #444;border-radius:5px;background:#080808;color:#eee">
            <button id="fr-finance-legacy-save" class="fr-btn fr-secondary" type="button" style="margin-top:8px">Use for one-time transfer</button>
            <div id="fr-finance-legacy-message" class="fr-muted" style="margin-top:6px"></div>
          </div>
        </div>
        <a href="https://fr-bot-86a.pages.dev/" target="_blank" rel="noopener noreferrer" class="fr-btn fr-secondary" style="display:block;text-align:center;margin-top:12px">Open FR dashboard ↗</a><p class="fr-muted" style="margin:13px 0 0">If the key is already connected in your FR dashboard, this script uses that connection and will not ask for it. You can revoke this device from the dashboard at any time.</p>
      </div>`;
    statusNode = panel.querySelector("#fr-finance-status");
    pairCodeNode = panel.querySelector("#fr-finance-pair-code");
    actionNode = panel.querySelector("#fr-finance-action");
    panel.querySelector(".fr-close").addEventListener("click", () => panel.classList.remove("open"));
    actionNode.onclick = startPairing;
    panel.querySelector("#fr-finance-activity-refresh").addEventListener("click", loadActivity);
    panel.querySelector("#fr-finance-legacy-toggle").addEventListener("click", () => {
      const box = panel.querySelector("#fr-finance-legacy-panel");
      box.style.display = box.style.display === "none" ? "block" : "none";
    });
    panel.querySelector("#fr-finance-legacy-save").addEventListener("click", () => {
      const input = panel.querySelector("#fr-finance-legacy-key");
      const value = String(input.value || "").trim();
      const notice = panel.querySelector("#fr-finance-legacy-message");
      if (!value) {
        notice.textContent = "Paste the existing dedicated key first.";
        return;
      }
      pendingLegacyKey = value;
      input.value = "";
      notice.textContent = "Key held temporarily in this tab. Start pairing, then approve the transfer in your FR dashboard.";
    });
    document.body.append(launcher, panel);
  }

  buildPanel();
  checkStatus();
})();
