/* ==========================================================================
   Zero-Leak AI Shield — Interactive Client-Side Engine
   100% local in-browser detection, masking, vault restore, and UI logic.
   ========================================================================== */

(function () {
  "use strict";

  const SAMPLE_LEAKS = {
    invoice:
      "Draft a follow-up to priya.sharma@acmecorp.com regarding invoice #INV-8842 for $45,000 and call her at +1-415-555-0192.",
    apikey:
      "Debug this script using our production key sk-proj-98a7f6d5s4a3f2g1h0j9k8l7.",
    project: "Summarize the Q4 merger roadmap for Project Apollo.",
  };

  const AI_META = {
    chatgpt: {
      title: "ChatGPT · New Chat",
      url: "chatgpt.com",
      placeholder:
        "Message ChatGPT… (try typing an email, API key, $ amount, or Project Apollo)",
      label: "ChatGPT",
    },
    claude: {
      title: "Claude · Sonnet Workspace",
      url: "claude.ai",
      placeholder:
        "Reply to Claude… (try typing an email, API key, $ amount, or Project Apollo)",
      label: "Claude",
    },
    gemini: {
      title: "Gemini · Enterprise Chat",
      url: "gemini.google.com",
      placeholder:
        "Enter a prompt for Gemini… (try typing an email, API key, $ amount, or Project Apollo)",
      label: "Gemini",
    },
  };

  // State
  const state = {
    activeAI: "chatgpt",
    activeSample: null,
    blocklistEnabled: true,
    blocklistTerms: ["Project Apollo"],
    leaksPreventedBase: 142,
    sessionPrevented: 0,
    tokenMap: new Map(), // token -> original string
    reverseMap: new Map(), // original lowercase -> token
    categoryCounts: {}, // prefix -> next integer
    lastUnmaskedText: null,
    justMasked: false,
    annualBilling: true,
    toastTimer: null,
  };

  // DOM References
  const promptInput = document.getElementById("promptInput");
  const mockComposer = document.getElementById("mockComposer");
  const mockTranscript = document.getElementById("mockTranscript");
  const mockEmptyHint = document.getElementById("mockEmptyHint");
  const shieldBanner = document.getElementById("shieldBanner");
  const shieldBannerTitle = document.getElementById("shieldBannerTitle");
  const shieldBannerSub = document.getElementById("shieldBannerSub");
  const shieldBannerActions = document.getElementById("shieldBannerActions");
  const detectedChips = document.getElementById("detectedChips");
  const sendPromptBtn = document.getElementById("sendPromptBtn");
  const leaksCounter = document.getElementById("leaksCounter");
  const sessionDelta = document.getElementById("sessionDelta");
  const blocklistToggle = document.getElementById("blocklistToggle");
  const blocklistControls = document.getElementById("blocklistControls");
  const blocklistForm = document.getElementById("blocklistForm");
  const blocklistInput = document.getElementById("blocklistInput");
  const blocklistTags = document.getElementById("blocklistTags");
  const vaultList = document.getElementById("vaultList");
  const mockModelName = document.getElementById("mockModelName");
  const mockUrlHint = document.getElementById("mockUrlHint");
  const sampleClearBtn = document.getElementById("sampleClearBtn");
  const simToast = document.getElementById("simToast");

  // Helpers
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function showToast(message) {
    simToast.textContent = message;
    simToast.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      simToast.classList.remove("show");
    }, 2800);
  }

  function rangesOverlap(startA, endA, ranges) {
    return ranges.some((r) => startA < r.end && endA > r.start);
  }

  /**
   * Detect sensitive items locally in browser memory.
   * Returns ordered non-overlapping array of { start, end, text, type, prefix, label }.
   */
  function detectSensitiveItems(text) {
    if (!text) return [];
    const matches = [];

    const rules = [
      {
        type: "api_key",
        prefix: "API_KEY",
        label: "API Key",
        regex:
          /\b(?:sk-proj-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})/g,
      },
      {
        type: "email",
        prefix: "EMAIL",
        label: "Email",
        regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      },
      {
        type: "phone",
        prefix: "PHONE",
        label: "Phone",
        regex:
          /(?<!\w)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?|\d{3}[\s.-])\d{3}[\s.-]\d{4}(?!\w)/g,
      },
      {
        type: "invoice",
        prefix: "INVOICE",
        label: "Invoice",
        regex: /#?INV[-_ ]?\d{3,10}\b/gi,
      },
      {
        type: "ssn",
        prefix: "SSN",
        label: "SSN",
        regex: /\b\d{3}-\d{2}-\d{4}\b/g,
      },
      {
        type: "card",
        prefix: "CARD",
        label: "Card",
        regex: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g,
      },
      {
        type: "amount",
        prefix: "AMOUNT",
        label: "Amount",
        regex:
          /(?:[$€£¥]|USD\s?)\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?(?:[KMBkmb])?\b|(?:[$€£¥]|USD\s?)\s?\d+(?:\.\d{1,2})?(?:[KMBkmb])?\b/g,
      },
    ];

    // Run built-in detectors
    for (const rule of rules) {
      let m;
      rule.regex.lastIndex = 0;
      while ((m = rule.regex.exec(text)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (!rangesOverlap(start, end, matches)) {
          matches.push({
            start,
            end,
            text: m[0],
            type: rule.type,
            prefix: rule.prefix,
            label: rule.label,
          });
        }
      }
    }

    // Run custom company blocklist if enabled
    if (state.blocklistEnabled && state.blocklistTerms.length > 0) {
      const sortedTerms = [...state.blocklistTerms]
        .map((t) => t.trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);

      for (const term of sortedTerms) {
        const escaped = escapeRegex(term);
        const startsWord = /^\w/.test(term);
        const endsWord = /\w$/.test(term);
        const pattern = `${startsWord ? "\\b" : ""}${escaped}${endsWord ? "\\b" : ""}`;
        const termRegex = new RegExp(pattern, "gi");
        let m;
        while ((m = termRegex.exec(text)) !== null) {
          const start = m.index;
          const end = start + m[0].length;
          if (!rangesOverlap(start, end, matches)) {
            matches.push({
              start,
              end,
              text: m[0],
              type: "blocklist",
              prefix: "PROJECT",
              label: "Blocklist",
            });
          }
        }
      }
    }

    matches.sort((a, b) => a.start - b.start);
    return matches;
  }

  function hasMaskedTokens(text) {
    return /\[(?:EMAIL|PHONE|API_KEY|INVOICE|AMOUNT|SSN|CARD|PROJECT)_\d+\]/.test(
      text
    );
  }

  function getCategorySummary(items) {
    const counts = {};
    for (const item of items) {
      counts[item.label] = (counts[item.label] || 0) + 1;
    }
    return Object.entries(counts)
      .map(([label, count]) => `${count} ${label}${count > 1 && label !== "Blocklist" ? "s" : ""}`)
      .join(" · ");
  }

  function renderDetectedChips(items) {
    if (items.length > 0) {
      const grouped = {};
      for (const item of items) {
        grouped[item.label] = (grouped[item.label] || 0) + 1;
      }
      detectedChips.innerHTML = Object.entries(grouped)
        .map(
          ([label, count]) =>
            `<span class="detected-chip">${escapeHtml(count)} ${escapeHtml(
              label
            )}</span>`
        )
        .join("");
    } else if (hasMaskedTokens(promptInput.value)) {
      detectedChips.innerHTML = `<span class="detected-chip" style="color:var(--success-text);background:var(--success-bg);border-color:var(--success-border)">All sensitive values tokenized</span>`;
    } else {
      detectedChips.innerHTML = `<span class="detected-chip neutral">No sensitive data detected yet</span>`;
    }
  }

  function renderBanner(items) {
    const text = promptInput.value;
    mockComposer.classList.remove("has-leak", "is-safe");

    if (items.length > 0) {
      state.justMasked = false;
      mockComposer.classList.add("has-leak");
      shieldBanner.className = "shield-banner warning";
      const count = items.length;
      shieldBannerTitle.textContent = `⚠️ Zero-Leak Shield: ${count} sensitive ${
        count === 1 ? "item" : "items"
      } detected`;
      shieldBannerSub.textContent = `Detected locally: ${getCategorySummary(
        items
      )}`;
      shieldBannerActions.innerHTML = `<button type="button" class="btn-mask-now" id="maskNowBtn">Mask Now</button>`;
      const maskBtn = document.getElementById("maskNowBtn");
      if (maskBtn) {
        maskBtn.addEventListener("click", handleMaskNow);
      }
      return;
    }

    if (state.justMasked || hasMaskedTokens(text)) {
      const aiLabel = AI_META[state.activeAI].label;
      mockComposer.classList.add("is-safe");
      shieldBanner.className = "shield-banner safe";
      shieldBannerTitle.textContent =
        "✅ Safe to Send — Sensitive data masked locally.";
      shieldBannerSub.textContent =
        "Original values are stored only in this browser tab's RAM.";
      shieldBannerActions.innerHTML = `
        <button type="button" class="btn-send-safe" id="sendSafeBannerBtn">Send to ${escapeHtml(
          aiLabel
        )} &amp; See Reply →</button>
        ${
          state.lastUnmaskedText
            ? `<button type="button" class="btn-undo-mask" id="undoMaskBtn">Undo</button>`
            : ""
        }
      `;
      const sendSafeBtn = document.getElementById("sendSafeBannerBtn");
      if (sendSafeBtn) {
        sendSafeBtn.addEventListener("click", handleSendPrompt);
      }
      const undoBtn = document.getElementById("undoMaskBtn");
      if (undoBtn) {
        undoBtn.addEventListener("click", handleUndoMask);
      }
      return;
    }

    shieldBanner.className = "shield-banner hidden";
  }

  function renderVault() {
    if (state.tokenMap.size === 0) {
      vaultList.innerHTML =
        '<div class="vault-empty">Mask a prompt to inspect the local token map.</div>';
      return;
    }

    const rows = [];
    for (const [token, original] of state.tokenMap.entries()) {
      rows.push(
        `<div class="vault-row">
          <span class="vault-token">${escapeHtml(token)}</span>
          <span class="vault-arrow">↔</span>
          <span class="vault-original" title="${escapeHtml(original)}">${escapeHtml(original)}</span>
        </div>`
      );
    }
    vaultList.innerHTML = rows.join("");
  }

  function updateCounterDisplay(animate) {
    const total = state.leaksPreventedBase + state.sessionPrevented;
    leaksCounter.textContent = total.toLocaleString("en-US");
    sessionDelta.textContent = `+${state.sessionPrevented} this session`;
    if (animate) {
      leaksCounter.classList.remove("bump");
      void leaksCounter.offsetWidth;
      leaksCounter.classList.add("bump");
      setTimeout(() => leaksCounter.classList.remove("bump"), 300);
    }
  }

  function allocateToken(item) {
    const key = item.text.toLowerCase();
    if (state.reverseMap.has(key)) {
      return state.reverseMap.get(key);
    }
    const nextIdx = (state.categoryCounts[item.prefix] || 0) + 1;
    state.categoryCounts[item.prefix] = nextIdx;
    const token = `[${item.prefix}_${nextIdx}]`;
    state.tokenMap.set(token, item.text);
    state.reverseMap.set(key, token);
    return token;
  }

  function scanAndUpdate() {
    const items = detectSensitiveItems(promptInput.value);
    renderDetectedChips(items);
    renderBanner(items);
    sendPromptBtn.disabled = promptInput.value.trim().length === 0;
  }

  function handleMaskNow() {
    const original = promptInput.value;
    const items = detectSensitiveItems(original);
    if (items.length === 0) return;

    state.lastUnmaskedText = original;

    // Replace from end to start so character offsets stay valid
    let masked = original;
    const replacements = items.map((item) => ({
      ...item,
      token: allocateToken(item),
    }));

    for (let i = replacements.length - 1; i >= 0; i--) {
      const r = replacements[i];
      masked = masked.slice(0, r.start) + r.token + masked.slice(r.end);
    }

    promptInput.value = masked;
    state.justMasked = true;
    state.sessionPrevented += 1;
    updateCounterDisplay(true);
    renderVault();
    scanAndUpdate();
    showToast(
      `Masked ${items.length} sensitive ${
        items.length === 1 ? "item" : "items"
      } locally.`
    );
  }

  function handleUndoMask() {
    if (!state.lastUnmaskedText) return;
    promptInput.value = state.lastUnmaskedText;
    state.lastUnmaskedText = null;
    state.justMasked = false;
    scanAndUpdate();
  }

  function formatWithTokens(text, restored = false) {
    const escaped = escapeHtml(text);
    if (!restored) {
      return escaped.replace(
        /(\[(?:EMAIL|PHONE|API_KEY|INVOICE|AMOUNT|SSN|CARD|PROJECT)_\d+\])/g,
        '<span class="inline-token">$1</span>'
      );
    }
    let out = escaped;
    for (const [token, orig] of state.tokenMap.entries()) {
      out = out
        .split(escapeHtml(token))
        .join(`<span class="inline-restored">${escapeHtml(orig)}</span>`);
    }
    return out;
  }

  function buildSimulatedAIReply(promptText) {
    const aiName = AI_META[state.activeAI].label;
    const tokensFound =
      promptText.match(
        /\[(?:EMAIL|PHONE|API_KEY|INVOICE|AMOUNT|SSN|CARD|PROJECT)_\d+\]/g
      ) || [];
    const uniqueTokens = [...new Set(tokensFound)];

    if (uniqueTokens.some((t) => t.startsWith("[EMAIL_"))) {
      return {
        raw: `Subject: Quick follow-up on invoice ${
          uniqueTokens.find((t) => t.startsWith("[INVOICE_")) || "your invoice"
        }\n\nHi there, following up regarding ${
          uniqueTokens.find((t) => t.startsWith("[AMOUNT_")) || "the balance"
        }. I've noted ${uniqueTokens.find((t) =>
          t.startsWith("[EMAIL_")
        )} and can also reach out at ${
          uniqueTokens.find((t) => t.startsWith("[PHONE_")) || "your number"
        }.`,
        aiName,
        hasTokens: true,
      };
    }

    if (uniqueTokens.some((t) => t.startsWith("[API_KEY_"))) {
      return {
        raw: `I analyzed your snippet safely without seeing your real secret. Replace ${uniqueTokens.find(
          (t) => t.startsWith("[API_KEY_")
        )} with process.env.PROD_API_KEY and verify rotation permissions.`,
        aiName,
        hasTokens: true,
      };
    }

    if (uniqueTokens.some((t) => t.startsWith("[PROJECT_"))) {
      return {
        raw: `Here is a crisp Q4 executive summary framework for ${uniqueTokens.find(
          (t) => t.startsWith("[PROJECT_")
        )}: confirm due-diligence milestones, align integration owners, and review legal sign-off dates.`,
        aiName,
        hasTokens: true,
      };
    }

    if (uniqueTokens.length > 0) {
      return {
        raw: `Received safely with masked placeholders (${uniqueTokens.join(
          ", "
        )}). No real company data left your browser during this request.`,
        aiName,
        hasTokens: true,
      };
    }

    return {
      raw: `Prompt processed cleanly. Zero sensitive items were detected in your message.`,
      aiName,
      hasTokens: false,
    };
  }

  function restoreRawText(text) {
    let out = text;
    for (const [token, orig] of state.tokenMap.entries()) {
      out = out.split(token).join(orig);
    }
    return out;
  }

  function handleSendPrompt() {
    const text = promptInput.value.trim();
    if (!text) return;

    const leaks = detectSensitiveItems(text);
    if (leaks.length > 0) {
      shieldBanner.classList.remove("shake");
      void shieldBanner.offsetWidth;
      shieldBanner.classList.add("shake");
      showToast("Blocked before sending — click Mask Now first.");
      return;
    }

    if (mockEmptyHint) {
      mockEmptyHint.style.display = "none";
    }

    const aiMeta = AI_META[state.activeAI];

    // Add user message bubble
    const userMsg = document.createElement("div");
    userMsg.className = "mock-msg mock-msg-user";
    userMsg.innerHTML = `
      <div class="mock-msg-meta">
        <span>You → ${escapeHtml(aiMeta.label)} (Sent Safely)</span>
        <span style="color:var(--success-text)">0 leaks</span>
      </div>
      <div>${formatWithTokens(text, false).replace(/\n/g, "<br>")}</div>
    `;
    mockTranscript.appendChild(userMsg);

    // Add simulated AI reply bubble with side-by-side Raw vs Restored Local view
    const reply = buildSimulatedAIReply(text);
    const aiMsg = document.createElement("div");
    const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const copyBtnId = `copy-reply-${stamp}`;
    const toggleBtnId = `toggle-reply-${stamp}`;
    const splitWrapId = `split-wrap-${stamp}`;
    const restoredOnlyId = `restored-only-${stamp}`;

    if (reply.hasTokens && state.tokenMap.size > 0) {
      aiMsg.className = "mock-msg mock-msg-ai wide";
      aiMsg.innerHTML = `
        <div class="mock-msg-meta">
          <span>${escapeHtml(reply.aiName)} Response · Side-by-Side Comparison</span>
          <span style="color:var(--accent-dark)">Tokens Swapped Back Locally</span>
        </div>
        <div class="reply-split-grid" id="${splitWrapId}">
          <div class="reply-pane reply-pane-cloud">
            <div class="reply-pane-head">
              <span>What ${escapeHtml(reply.aiName)} Sent Back</span>
              <span class="reply-pane-badge safe">0 Real Data</span>
            </div>
            <div>${formatWithTokens(reply.raw, false).replace(/\n/g, "<br>")}</div>
          </div>
          <div class="reply-pane reply-pane-local">
            <div class="reply-pane-head">
              <span>What You See on Screen</span>
              <span class="reply-pane-badge local">Restored in RAM</span>
            </div>
            <div>${formatWithTokens(reply.raw, true).replace(/\n/g, "<br>")}</div>
          </div>
        </div>
        <div class="reply-pane reply-pane-local" id="${restoredOnlyId}" style="display:none;margin-top:8px;">
          <div class="reply-pane-head">
            <span>Final Draft Visible in ${escapeHtml(reply.aiName)}</span>
            <span class="reply-pane-badge local">Ready to Send</span>
          </div>
          <div>${formatWithTokens(reply.raw, true).replace(/\n/g, "<br>")}</div>
        </div>
        <div class="reply-actions-row">
          <button type="button" class="restore-inline-btn" id="${copyBtnId}">Copy Restored Draft</button>
          <button type="button" class="restore-inline-btn" id="${toggleBtnId}" style="border-color:var(--gray-300);color:var(--gray-700);">Show User View Only</button>
        </div>
      `;
    } else {
      aiMsg.className = "mock-msg mock-msg-ai";
      aiMsg.innerHTML = `
        <div class="mock-msg-meta">
          <span>${escapeHtml(reply.aiName)} · Simulated Reply</span>
          <span>Clean</span>
        </div>
        <div>${formatWithTokens(reply.raw, false).replace(/\n/g, "<br>")}</div>
      `;
    }
    mockTranscript.appendChild(aiMsg);

    const copyBtn = document.getElementById(copyBtnId);
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const plainRestored = restoreRawText(reply.raw);
        if (navigator.clipboard) {
          navigator.clipboard.writeText(plainRestored).catch(() => {});
        }
        showToast("Copied the restored draft (with real values) locally.");
      });
    }

    const toggleBtn = document.getElementById(toggleBtnId);
    const splitWrap = document.getElementById(splitWrapId);
    const restoredOnly = document.getElementById(restoredOnlyId);
    if (toggleBtn && splitWrap && restoredOnly) {
      let showingSplit = true;
      toggleBtn.addEventListener("click", () => {
        showingSplit = !showingSplit;
        splitWrap.style.display = showingSplit ? "grid" : "none";
        restoredOnly.style.display = showingSplit ? "none" : "block";
        toggleBtn.textContent = showingSplit
          ? "Show User View Only"
          : "Compare AI vs. User View";
      });
    }

    promptInput.value = "";
    state.lastUnmaskedText = null;
    state.justMasked = false;
    setActiveSampleButton(null);
    scanAndUpdate();
  }

  function switchToAI(ai) {
    if (!AI_META[ai]) return;
    state.activeAI = ai;
    document.querySelectorAll(".ai-tab").forEach((t) => {
      const isActive = t.dataset.ai === ai;
      t.classList.toggle("active", isActive);
      t.setAttribute("aria-selected", String(isActive));
    });
    mockModelName.textContent = AI_META[ai].title;
    mockUrlHint.textContent = AI_META[ai].url;
    promptInput.placeholder = AI_META[ai].placeholder;
  }

  function runClaudeRoundtripDemo() {
    switchToAI("claude");
    const simSection = document.getElementById("simulator");
    if (simSection) {
      simSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    state.lastUnmaskedText = null;
    state.justMasked = false;
    promptInput.value = SAMPLE_LEAKS.invoice;
    setActiveSampleButton("invoice");
    handleMaskNow();
    handleSendPrompt();
    showToast("Showing full Claude round-trip: masked tokens vs. local user view.");
  }

  const seeClaudeRoundtripBtn = document.getElementById("seeClaudeRoundtripBtn");
  if (seeClaudeRoundtripBtn) {
    seeClaudeRoundtripBtn.addEventListener("click", runClaudeRoundtripDemo);
  }
  const tryClaudeInSimBtn = document.getElementById("tryClaudeInSimBtn");
  if (tryClaudeInSimBtn) {
    tryClaudeInSimBtn.addEventListener("click", runClaudeRoundtripDemo);
  }

  function setActiveSampleButton(sampleKey) {
    state.activeSample = sampleKey;
    document.querySelectorAll(".sample-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.sample === sampleKey);
    });
  }

  // Sample buttons
  document.querySelectorAll(".sample-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.sample;
      if (!SAMPLE_LEAKS[key]) return;
      state.lastUnmaskedText = null;
      state.justMasked = false;
      promptInput.value = SAMPLE_LEAKS[key];
      setActiveSampleButton(key);
      scanAndUpdate();
      promptInput.focus();
    });
  });

  sampleClearBtn.addEventListener("click", () => {
    promptInput.value = "";
    state.lastUnmaskedText = null;
    state.justMasked = false;
    setActiveSampleButton(null);
    scanAndUpdate();
    promptInput.focus();
  });

  promptInput.addEventListener("input", () => {
    if (state.justMasked) {
      state.justMasked = false;
    }
    scanAndUpdate();
  });

  promptInput.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSendPrompt();
    }
  });

  sendPromptBtn.addEventListener("click", handleSendPrompt);

  // Mock AI Tab switcher
  document.querySelectorAll(".ai-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      switchToAI(tab.dataset.ai);
      scanAndUpdate();
    });
  });

  // Custom Company Blocklist CRUD
  function renderBlocklistTags() {
    if (state.blocklistTerms.length === 0) {
      blocklistTags.innerHTML =
        '<span style="font-size:12px;color:var(--gray-500)">No custom terms added.</span>';
      return;
    }
    blocklistTags.innerHTML = state.blocklistTerms
      .map(
        (term, idx) =>
          `<span class="blocklist-tag">
            <span>${escapeHtml(term)}</span>
            <button type="button" class="tag-remove-btn" data-index="${idx}" aria-label="Remove ${escapeHtml(term)}">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </span>`
      )
      .join("");

    blocklistTags.querySelectorAll(".tag-remove-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.index);
        state.blocklistTerms.splice(idx, 1);
        renderBlocklistTags();
        scanAndUpdate();
      });
    });
  }

  blocklistToggle.addEventListener("change", () => {
    state.blocklistEnabled = blocklistToggle.checked;
    blocklistControls.classList.toggle("disabled", !state.blocklistEnabled);
    scanAndUpdate();
    showToast(
      state.blocklistEnabled
        ? "Custom Company Blocklist enabled."
        : "Custom Company Blocklist paused."
    );
  });

  blocklistForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const term = blocklistInput.value.trim();
    if (!term) return;
    const exists = state.blocklistTerms.some(
      (t) => t.toLowerCase() === term.toLowerCase()
    );
    if (exists) {
      showToast(`"${term}" is already in your blocklist.`);
      blocklistInput.value = "";
      return;
    }
    state.blocklistTerms.push(term);
    blocklistInput.value = "";
    renderBlocklistTags();
    scanAndUpdate();
    showToast(`Added "${term}" to local blocklist.`);
  });

  // Pricing Billing Toggle
  const billingToggle = document.getElementById("billingToggle");
  const billingMonthlyLabel = document.getElementById("billingMonthlyLabel");
  const billingAnnualLabel = document.getElementById("billingAnnualLabel");
  const soloPrice = document.getElementById("soloPrice");
  const soloNote = document.getElementById("soloNote");
  const teamPrice = document.getElementById("teamPrice");
  const teamNote = document.getElementById("teamNote");

  function updatePricing() {
    state.annualBilling = billingToggle.checked;
    billingAnnualLabel.classList.toggle("active", state.annualBilling);
    billingMonthlyLabel.classList.toggle("active", !state.annualBilling);

    if (state.annualBilling) {
      soloPrice.textContent = "$9";
      soloNote.textContent = "Billed annually ($108 / year)";
      teamPrice.textContent = "$12";
      teamNote.textContent = "Minimum 5 seats · Billed annually";
    } else {
      soloPrice.textContent = "$12";
      soloNote.textContent = "Billed monthly · Cancel anytime";
      teamPrice.textContent = "$15";
      teamNote.textContent = "Minimum 5 seats · Billed monthly";
    }
  }

  billingToggle.addEventListener("change", updatePricing);
  billingMonthlyLabel.addEventListener("click", () => {
    billingToggle.checked = false;
    updatePricing();
  });
  billingAnnualLabel.addEventListener("click", () => {
    billingToggle.checked = true;
    updatePricing();
  });

  // Interactive Checkout Modal (Demo License Generator)
  const checkoutModal = document.getElementById("checkoutModal");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalCloseBtn = document.getElementById("modalCloseBtn");

  function generateDemoKey(planPrefix) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const chunk = () =>
      Array.from({ length: 4 }, () =>
        chars[Math.floor(Math.random() * chars.length)]
      ).join("");
    return `ZLAS-${planPrefix}-${chunk()}-${chunk()}`;
  }

  function openCheckoutModal(plan) {
    if (plan === "enterprise") {
      modalTitle.textContent = "Enterprise Licensing & Security Packet";
      modalBody.innerHTML = `
        <form id="enterpriseForm">
          <div class="form-group">
            <label class="form-label" for="entEmail">Work Email</label>
            <input class="form-input" id="entEmail" type="email" required placeholder="alex@company.com" />
          </div>
          <div class="form-group">
            <label class="form-label" for="entSeats">Estimated Team Size</label>
            <input class="form-input" id="entSeats" type="number" min="10" value="150" required />
          </div>
          <button type="submit" class="btn btn-dark" style="width:100%">Request Security Packet &amp; Quote</button>
          <p class="demo-notice">Interactive preview — no email is sent externally.</p>
        </form>
      `;
      document
        .getElementById("enterpriseForm")
        .addEventListener("submit", (e) => {
          e.preventDefault();
          const email = document.getElementById("entEmail").value;
          modalBody.innerHTML = `
            <div class="license-success-box">
              <strong>Request Simulated</strong>
              <p style="font-size:13.5px;margin-top:6px;color:var(--success-text)">
                In production, our security team sends the Chrome MDM policy pack and DPA to <strong>${escapeHtml(email)}</strong>.
              </p>
            </div>
            <button type="button" class="btn btn-dark" style="width:100%" id="doneModalBtn">Done</button>
          `;
          document
            .getElementById("doneModalBtn")
            .addEventListener("click", closeCheckoutModal);
        });
    } else {
      const isTeam = plan === "team";
      const unitPrice = isTeam
        ? state.annualBilling
          ? 12
          : 15
        : state.annualBilling
        ? 9
        : 12;
      const defaultSeats = isTeam ? 10 : 1;
      modalTitle.textContent = isTeam
        ? "Buy Team License"
        : "Buy Solo License";

      modalBody.innerHTML = `
        <form id="checkoutForm">
          <div class="form-group">
            <label class="form-label" for="buyerEmail">Work Email (for instant License Key)</label>
            <input class="form-input" id="buyerEmail" type="email" required placeholder="ceo@company.com" />
          </div>
          ${
            isTeam
              ? `<div class="form-group">
                   <label class="form-label" for="seatCount">Number of Seats (min 5)</label>
                   <input class="form-input tabular" id="seatCount" type="number" min="5" max="500" value="${defaultSeats}" required />
                 </div>`
              : ""
          }
          <div class="checkout-summary">
            <div>
              <div style="font-size:13px;font-weight:600;color:var(--gray-900)">${
                isTeam ? "Team Plan" : "Solo Plan"
              } (${state.annualBilling ? "Annual" : "Monthly"})</div>
              <span id="summaryBreakdown">$${unitPrice} × ${defaultSeats} ${
        defaultSeats === 1 ? "seat" : "seats"
      } / mo</span>
            </div>
            <strong id="summaryTotal">$${unitPrice * defaultSeats}/mo</strong>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%">Generate Instant License Key (Demo)</button>
          <p class="demo-notice">Interactive checkout preview — no card is charged.</p>
        </form>
      `;

      const seatInput = document.getElementById("seatCount");
      if (seatInput) {
        seatInput.addEventListener("input", () => {
          const seats = Math.max(5, Number(seatInput.value) || 5);
          document.getElementById(
            "summaryBreakdown"
          ).textContent = `$${unitPrice} × ${seats} seats / mo`;
          document.getElementById("summaryTotal").textContent = `$${
            unitPrice * seats
          }/mo`;
        });
      }

      document
        .getElementById("checkoutForm")
        .addEventListener("submit", (e) => {
          e.preventDefault();
          const email = document.getElementById("buyerEmail").value;
          const key = generateDemoKey(isTeam ? "TEAM" : "SOLO");
          modalBody.innerHTML = `
            <div class="license-success-box">
              <strong style="color:var(--success-text)">Sample License Key Generated</strong>
              <p style="font-size:13px;color:var(--gray-700);margin-top:6px">
                Preview for <strong>${escapeHtml(email)}</strong>. Paste into Chrome after installing Zero-Leak AI Shield:
              </p>
              <div class="license-key-display">
                <span id="generatedKeyText">${key}</span>
                <button type="button" class="btn btn-outline btn-sm" id="copyKeyBtn">Copy</button>
              </div>
            </div>
            <button type="button" class="btn btn-dark" style="width:100%" id="doneModalBtn">Return to Site</button>
          `;
          document
            .getElementById("copyKeyBtn")
            .addEventListener("click", () => {
              if (navigator.clipboard) {
                navigator.clipboard.writeText(key).catch(() => {});
              }
              showToast("License key copied to clipboard.");
            });
          document
            .getElementById("doneModalBtn")
            .addEventListener("click", closeCheckoutModal);
        });
    }

    checkoutModal.classList.add("open");
  }

  function closeCheckoutModal() {
    checkoutModal.classList.remove("open");
  }

  document.querySelectorAll("[data-plan]").forEach((btn) => {
    btn.addEventListener("click", () => openCheckoutModal(btn.dataset.plan));
  });

  modalCloseBtn.addEventListener("click", closeCheckoutModal);
  checkoutModal.addEventListener("click", (e) => {
    if (e.target === checkoutModal) closeCheckoutModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && checkoutModal.classList.contains("open")) {
      closeCheckoutModal();
    }
  });

  // FAQ Accordion
  document.querySelectorAll(".faq-trigger").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const item = trigger.closest(".faq-item");
      const isOpen = item.classList.contains("open");
      document.querySelectorAll(".faq-item").forEach((el) => {
        el.classList.remove("open");
        const t = el.querySelector(".faq-trigger");
        if (t) t.setAttribute("aria-expanded", "false");
      });
      if (!isOpen) {
        item.classList.add("open");
        trigger.setAttribute("aria-expanded", "true");
      }
    });
  });

  // Mobile Menu Drawer
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileDrawer = document.getElementById("mobileDrawer");
  const menuIconOpen = document.getElementById("menuIconOpen");
  const menuIconClose = document.getElementById("menuIconClose");

  function closeMobileDrawer() {
    mobileDrawer.classList.remove("open");
    mobileDrawer.setAttribute("aria-hidden", "true");
    mobileMenuBtn.setAttribute("aria-expanded", "false");
    menuIconOpen.style.display = "block";
    menuIconClose.style.display = "none";
  }

  mobileMenuBtn.addEventListener("click", () => {
    const isOpen = mobileDrawer.classList.contains("open");
    if (isOpen) {
      closeMobileDrawer();
    } else {
      mobileDrawer.classList.add("open");
      mobileDrawer.setAttribute("aria-hidden", "false");
      mobileMenuBtn.setAttribute("aria-expanded", "true");
      menuIconOpen.style.display = "none";
      menuIconClose.style.display = "block";
    }
  });

  mobileDrawer.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMobileDrawer);
  });

  // Initial Render
  renderBlocklistTags();
  updateCounterDisplay(false);
  scanAndUpdate();
})();
