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

/* ==========================================================================
   Enterprise Platform Suite & Control Plane Interactive Preview
   100% client-side simulated workspace data covering all 16 capabilities.
   ========================================================================== */
(function () {
  "use strict";

  const capGrid = document.getElementById("capabilitiesGrid");
  if (!capGrid) return;

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const toastEl = document.getElementById("simToast");
  let toastTimer = null;
  function notify(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
  }

  // Exact 16 Enterprise Capabilities (note: vendor-neutral name for Autonomous Investigation)
  const CAPABILITIES = [
    {
      cat: "saas",
      catLabel: "SaaS DLP",
      mode: "Enterprise",
      title: "Remove inadvertent sensitive data exposure across 12+ SaaS apps",
      desc: "Continuously detects and remediates public links, external shares, and exposed secrets across Drive, Slack, GitHub, SharePoint, Notion, and more.",
      tab: "saas",
    },
    {
      cat: "saas",
      catLabel: "SaaS Posture",
      mode: "Enterprise",
      title: "Revoke data access misconfigurations",
      desc: "Finds overly permissive ACLs ('Anyone with link', stale external guests) and revokes exposure with one click or automated policy.",
      tab: "saas",
    },
    {
      cat: "saas",
      catLabel: "Email Security",
      mode: "Enterprise",
      title: "Email encryption",
      desc: "Automatically classifies outbound mail containing PII or financials and wraps payloads with client-side envelope encryption.",
      tab: "saas",
    },
    {
      cat: "saas",
      catLabel: "Classification",
      mode: "Local + AI",
      title: "AI-based content classification",
      desc: "Combines semantic classifiers with pattern detection to label secrets, PII, financials, and confidential M&A language accurately.",
      tab: "saas",
    },
    {
      cat: "endpoint",
      catLabel: "Shadow AI",
      mode: "Endpoint",
      title: "Prevent Shadow AI",
      desc: "Discovers unapproved browser AI apps and extensions on employee laptops and lets admins allow, coach, or block usage.",
      tab: "lineage",
    },
    {
      cat: "endpoint",
      catLabel: "DLP Protection",
      mode: "Local + Agent",
      title: "Stop data exfiltration from Endpoints and Browsers",
      desc: "Inspects pastes, uploads, and downloads across browsers and managed endpoints before sensitive files leave corporate control.",
      tab: "lineage",
    },
    {
      cat: "saas",
      catLabel: "Data Lineage",
      mode: "Enterprise",
      title: "AI-based data lineage",
      desc: "Maps how sensitive files travel from SaaS storage to endpoint downloads, browser tabs, IDE prompts, and outbound channels.",
      tab: "lineage",
    },
    {
      cat: "endpoint",
      catLabel: "Investigation",
      mode: "Autonomous AI",
      title: "AI-Powered Autonomous Investigation",
      desc: "Triages alerts automatically by correlating OTel spans, lineage hops, and payload classification into an executive remediation brief.",
      tab: "lineage",
    },
    {
      cat: "saas",
      catLabel: "Discovery",
      mode: "Enterprise",
      title: "Data discovery and classification (data at rest)",
      desc: "Scans resting repositories, buckets, and cloud drives to index regulated data before employees ever copy it into AI tools.",
      tab: "saas",
    },
    {
      cat: "agents",
      catLabel: "IDE Hooks",
      mode: "Local Hook",
      title: "Hooks enforcement on Cursor, Claude Code & VS Code",
      desc: "Enforces guardrails across developer prompts, MCP tool calls, tool responses, and shell commands inside coding agents.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "MCP Discovery",
      mode: "Local Agent",
      title: "Local stdio MCP server discovery and inventory",
      desc: "Enumerates locally spawned stdio MCP servers from IDE configs and developer processes with full command provenance.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "MCP Discovery",
      mode: "Enterprise",
      title: "Remote HTTP and SSE MCP server discovery and inventory",
      desc: "Inventories remote HTTP and SSE MCP endpoints connected from employee IDEs and agents, flagging unapproved hosts.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "Shadow MCP",
      mode: "Risk Scoring",
      title: "Shadow MCP detection with per-server risk scoring",
      desc: "Scores every discovered MCP server by permission scope, transport security, unsigned source, and sensitive data access.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "Audit Trail",
      mode: "OpenTelemetry",
      title: "OpenTelemetry audit trail for Claude Code work",
      desc: "Exports structured OTel spans covering Claude Code prompts, tool invocations, blocks, and policy decisions to your SIEM.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "Compliance API",
      mode: "Claude Enterprise",
      title: "Claude Compliance API monitoring",
      desc: "Monitors Claude Enterprise conversations, files, projects, and activity feeds continuously for policy violations.",
      tab: "lineage",
    },
    {
      cat: "agents",
      catLabel: "Dev Code Masking",
      mode: "Local · Reversible",
      title: "Client-project code masking for AI coding agents",
      desc: "Anonymizes client names, internal domains, DB URIs, S3 buckets, org scopes & secrets inside code with syntax-safe reversible tokens for Cursor, Claude Code & VS Code.",
      tab: "codemask",
    },
    {
      cat: "policy",
      catLabel: "Policy Engine",
      mode: "No-Policy Default",
      title: "One policy set across endpoint, SaaS and agents",
      desc: "Define rules once and enforce consistently everywhere — shipping with a safe no-policy default until you explicitly enable enforcement.",
      tab: "policy",
    },
  ];

  // Control Plane State
  const cpState = {
    activeFilter: "all",
    activeTab: "agents",
    hooks: [
      {
        agent: "Cursor",
        scopes: { Prompts: true, "MCP Tool Calls": true, "Tool Responses": true, Shell: false },
      },
      {
        agent: "Claude Code",
        scopes: { Prompts: true, "MCP Tool Calls": true, "Tool Responses": true, Shell: true },
      },
      {
        agent: "VS Code",
        scopes: { Prompts: true, "MCP Tool Calls": false, "Tool Responses": true, Shell: false },
      },
    ],
    mcpServers: [
      {
        name: "unknown-db-query-mcp",
        detail: "npx -y @unverified/db-mcp",
        transport: "stdio",
        shadow: true,
        risk: 92,
        status: "flagged",
      },
      {
        name: "ext-analytics-sse",
        detail: "https://mcp.thirdparty-ai.io/sse",
        transport: "SSE",
        shadow: true,
        risk: 78,
        status: "flagged",
      },
      {
        name: "corp-jira-remote",
        detail: "https://mcp.internal.acme/http",
        transport: "HTTP",
        shadow: false,
        risk: 34,
        status: "approved",
      },
      {
        name: "local-git-readonly",
        detail: "/usr/local/bin/mcp-git --ro",
        transport: "stdio",
        shadow: false,
        risk: 14,
        status: "approved",
      },
    ],
    otelSpans: [
      {
        ts: "06:34:12Z",
        trace: "tr_8a2f1c",
        span: "claude_code.prompt.scan",
        action: "MASKED",
        detail: "tokens=[API_KEY_1]",
        cls: "allowed",
      },
      {
        ts: "06:35:04Z",
        trace: "tr_91e04b",
        span: "claude_code.mcp.tool_call",
        action: "BLOCKED",
        detail: "server=unknown-db-query-mcp risk=92",
        cls: "blocked",
      },
    ],
    saasApps: [
      { name: "Google Drive", flagged: true },
      { name: "Slack", flagged: true },
      { name: "GitHub", flagged: true },
      { name: "SharePoint", flagged: false },
      { name: "OneDrive", flagged: false },
      { name: "Jira", flagged: false },
      { name: "Confluence", flagged: false },
      { name: "Notion", flagged: true },
      { name: "Box", flagged: false },
      { name: "Dropbox", flagged: false },
      { name: "Salesforce", flagged: false },
      { name: "Gmail / Exchange", flagged: false },
    ],
    exposures: [
      {
        id: "exp1",
        app: "Google Drive",
        asset: "Q4_Apollo_Pricing.xlsx",
        classification: "Financial · Confidential",
        clsType: "default",
        issue: "Anyone with link can view",
        fixed: false,
      },
      {
        id: "exp2",
        app: "Slack",
        asset: "#eng-deploys (snippet)",
        classification: "API Secret",
        clsType: "secret",
        issue: "OpenAI prod key posted publicly",
        fixed: false,
      },
      {
        id: "exp3",
        app: "GitHub",
        asset: "acme/billing-scripts",
        classification: "Credential · PII",
        clsType: "secret",
        issue: "Hardcoded key in public gist",
        fixed: false,
      },
      {
        id: "exp4",
        app: "Notion",
        asset: "Client Onboarding SOP",
        classification: "PII · Invoice",
        clsType: "default",
        issue: "External guest edit enabled",
        fixed: false,
      },
    ],
    shadowAI: [
      { id: "sh1", name: "FreePDF-GPT Chrome Extension", info: "14 endpoints · Uploads raw PDFs", blocked: false },
      { id: "sh2", name: "QuickSummary.ai (Web)", info: "7 endpoints · Unapproved domain", blocked: false },
      { id: "sh3", name: "Claude Enterprise (Corp)", info: "Approved SSO workspace", blocked: false, approved: true },
    ],
    complianceTab: "conversations",
    complianceData: {
      conversations: [
        { res: "Conv #4812 — Q4 Apollo summary", owner: "m.patel@acme.com", cls: "Confidential", action: "Masked", ts: "6m ago" },
        { res: "Conv #4809 — Refund email draft", owner: "s.chen@acme.com", cls: "PII · Amount", action: "Masked", ts: "18m ago" },
      ],
      files: [
        { res: "board_forecast_v3.csv", owner: "finance@acme.com", cls: "Financial", action: "Quarantined", ts: "22m ago" },
        { res: "api_gateway_log.txt", owner: "d.kumar@acme.com", cls: "API Secret", action: "Redacted", ts: "1h ago" },
      ],
      projects: [
        { res: "Project Apollo — Legal Review", owner: "legal@acme.com", cls: "M&A Restricted", action: "Policy Enforced", ts: "2h ago" },
        { res: "Customer Success Playbook", owner: "cs@acme.com", cls: "Internal", action: "Allowed", ts: "3h ago" },
      ],
      activity: [
        { res: "External share attempt blocked", owner: "m.patel@acme.com", cls: "Confidential", action: "Blocked", ts: "4m ago" },
        { res: "OTel sink sync succeeded", owner: "system", cls: "Audit", action: "Logged", ts: "12m ago" },
      ],
    },
    // Unified Policy Set starts in SAFE NO-POLICY DEFAULT (all enforcement off)
    policies: [
      {
        id: "mask_secrets",
        name: "Mask API keys & credentials",
        desc: "Tokenize secrets before leaving browser or IDE",
        scopes: ["Browser", "Endpoint", "Agents"],
        enabled: false,
      },
      {
        id: "block_shadow_mcp",
        name: "Block unapproved Shadow MCP servers",
        desc: "Deny stdio/HTTP/SSE MCP servers scoring >= 75 risk",
        scopes: ["Agents", "Endpoint"],
        enabled: false,
      },
      {
        id: "encrypt_pii_email",
        name: "Encrypt outbound emails with PII/financials",
        desc: "Apply AES-256 envelope encryption automatically",
        scopes: ["SaaS", "Endpoint"],
        enabled: false,
      },
      {
        id: "revoke_public_links",
        name: "Auto-revoke public SaaS share links",
        desc: "Remediate 'Anyone with link' misconfigurations across 12+ apps",
        scopes: ["SaaS"],
        enabled: false,
      },
      {
        id: "ide_hooks_hard_block",
        name: "Enforce hard-block IDE shell hooks",
        desc: "Stop dangerous shell commands exfiltrating .env or keys",
        scopes: ["Agents"],
        enabled: false,
      },
      {
        id: "mask_client_code",
        name: "Mask client identifiers in AI coding agents",
        desc: "Anonymize client names, DB URIs, S3 buckets & internal URLs before agent calls",
        scopes: ["Agents", "Endpoint"],
        enabled: false,
      },
    ],
  };

  function switchCpTab(tabName) {
    cpState.activeTab = tabName;
    document.querySelectorAll(".cp-tab").forEach((btn) => {
      const active = btn.dataset.cpTab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".cp-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `cpPanel-${tabName}`);
    });
  }

  // Render 16 Capability Cards
  function renderCapabilities() {
    capGrid.innerHTML = CAPABILITIES.map((c) => {
      const hidden = cpState.activeFilter !== "all" && c.cat !== cpState.activeFilter;
      const pillCls = c.mode.includes("Local") || c.mode.includes("No-Policy") ? "cap-mode-pill local" : "cap-mode-pill";
      return `
        <article class="cap-card${hidden ? " hidden" : ""}">
          <div class="cap-meta-row">
            <span class="cap-cat-tag">${esc(c.catLabel)}</span>
            <span class="${pillCls}">${esc(c.mode)}</span>
          </div>
          <h3>${esc(c.title)}</h3>
          <p>${esc(c.desc)}</p>
          <button type="button" class="cap-preview-link" data-jump-tab="${esc(c.tab)}">
            Preview in Console →
          </button>
        </article>
      `;
    }).join("");

    capGrid.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchCpTab(btn.dataset.jumpTab);
        const cp = document.getElementById("controlPlane");
        if (cp) cp.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  document.querySelectorAll("[data-cap-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cpState.activeFilter = btn.dataset.capFilter;
      document.querySelectorAll("[data-cap-filter]").forEach((b) => {
        b.classList.toggle("active", b.dataset.capFilter === cpState.activeFilter);
      });
      renderCapabilities();
    });
  });

  document.querySelectorAll(".cp-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchCpTab(tab.dataset.cpTab));
  });

  // Tab 1: Hooks Matrix, MCP Table & OTel Audit Log
  function renderHooks() {
    const el = document.getElementById("hooksMatrix");
    el.innerHTML = cpState.hooks
      .map(
        (h, hi) => `
        <div class="hook-row">
          <span class="hook-agent-name">${esc(h.agent)}</span>
          <div class="hook-scopes">
            ${Object.entries(h.scopes)
              .map(
                ([scope, on]) =>
                  `<button type="button" class="hook-chip${on ? " on" : ""}" data-hi="${hi}" data-scope="${esc(scope)}">${on ? "✓ " : ""}${esc(scope)}</button>`
              )
              .join("")}
          </div>
        </div>
      `
      )
      .join("");

    el.querySelectorAll(".hook-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hi = Number(btn.dataset.hi);
        const scope = btn.dataset.scope;
        cpState.hooks[hi].scopes[scope] = !cpState.hooks[hi].scopes[scope];
        renderHooks();
        notify(`${cpState.hooks[hi].agent} ${scope} hook ${cpState.hooks[hi].scopes[scope] ? "enabled" : "paused"}.`);
      });
    });
  }

  function renderMcpTable() {
    const tbody = document.getElementById("mcpTableBody");
    const summary = document.getElementById("mcpRiskSummary");
    const shadowCount = cpState.mcpServers.filter((s) => s.shadow && s.status !== "blocked").length;
    summary.textContent = `${cpState.mcpServers.length} servers · ${shadowCount} unblocked Shadow MCP`;

    tbody.innerHTML = cpState.mcpServers
      .map((s, i) => {
        const riskCls = s.risk >= 75 ? "risk-high" : s.risk >= 40 ? "risk-med" : "risk-low";
        const statusText = s.status === "blocked" ? "Blocked" : s.status === "approved" ? "Approved" : "Review";
        const btnLabel = s.status === "blocked" ? "Approve" : "Block";
        return `
          <tr>
            <td>
              <strong style="color:var(--gray-900);display:block">${esc(s.name)}${s.shadow ? '<span class="shadow-badge">Shadow</span>' : ""}</strong>
              <span class="mono" style="font-size:11px;color:var(--gray-500)">${esc(s.detail)}</span>
            </td>
            <td><span class="transport-pill">${esc(s.transport)}</span></td>
            <td>${s.shadow ? "Unregistered" : "Managed"}</td>
            <td><span class="risk-pill ${riskCls}">${s.risk}/100</span></td>
            <td>${esc(statusText)}</td>
            <td><button type="button" class="btn ${s.status === "blocked" ? "btn-outline" : "btn-dark"} btn-sm" data-mcp-idx="${i}">${btnLabel}</button></td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("[data-mcp-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = cpState.mcpServers[Number(btn.dataset.mcpIdx)];
        s.status = s.status === "blocked" ? "approved" : "blocked";
        if (s.status === "blocked") {
          appendOtel("claude_code.mcp.policy", "BLOCKED", `server=${s.name} transport=${s.transport}`, "blocked");
        } else {
          appendOtel("claude_code.mcp.policy", "APPROVED", `server=${s.name} transport=${s.transport}`, "allowed");
        }
        renderMcpTable();
        notify(`${s.name} ${s.status}.`);
      });
    });
  }

  function renderOtel() {
    const consoleEl = document.getElementById("otelConsole");
    consoleEl.innerHTML = cpState.otelSpans
      .map(
        (sp) =>
          `<div class="otel-line ${esc(sp.cls)}">[${esc(sp.ts)}] trace=${esc(sp.trace)} span=${esc(sp.span)} action=${esc(sp.action)} ${esc(sp.detail)}</div>`
      )
      .join("");
  }

  function appendOtel(span, action, detail, cls) {
    const now = new Date().toISOString().slice(11, 19) + "Z";
    const trace = "tr_" + Math.random().toString(16).slice(2, 8);
    cpState.otelSpans.unshift({ ts: now, trace, span, action, detail, cls });
    if (cpState.otelSpans.length > 10) cpState.otelSpans.pop();
    renderOtel();
  }

  document.getElementById("testHookBtn").addEventListener("click", () => {
    appendOtel(
      "claude_code.shell.pre_exec",
      "BLOCKED",
      'cmd="curl -d @.env ..." reason=SECRET_EXFIL',
      "blocked"
    );
    notify("Claude Code shell hook blocked .env exfiltration (OTel logged).");
  });

  document.getElementById("emitOtelBtn").addEventListener("click", () => {
    appendOtel(
      "claude_code.tool_response.scan",
      "MASKED",
      "tokens=[EMAIL_1],[AMOUNT_1] latency_ms=1.4",
      "allowed"
    );
    notify("Sample OpenTelemetry span emitted.");
  });

  // Tab 2: 12+ SaaS Apps Exposure, Access Revocation & Email Encryption
  function renderSaas() {
    document.getElementById("saasAppsStrip").innerHTML = cpState.saasApps
      .map((a) => `<span class="saas-app-pill${a.flagged ? " flagged" : ""}">${esc(a.name)}</span>`)
      .join("");

    const openCount = cpState.exposures.filter((e) => !e.fixed).length;
    document.getElementById("saasExposureSummary").textContent = `12 connected apps · ${openCount} open exposures`;

    const tbody = document.getElementById("saasExposureBody");
    tbody.innerHTML = cpState.exposures
      .map(
        (e, i) => `
        <tr>
          <td><strong style="color:var(--gray-900)">${esc(e.app)}</strong></td>
          <td class="mono" style="font-size:11.5px">${esc(e.asset)}</td>
          <td><span class="class-badge${e.clsType === "secret" ? " secret" : ""}">${esc(e.classification)}</span></td>
          <td>${esc(e.issue)}</td>
          <td>
            ${
              e.fixed
                ? '<span class="status-remediated">✓ Access Revoked</span>'
                : `<button type="button" class="btn btn-dark btn-sm" data-exp-idx="${i}">Revoke / Fix</button>`
            }
          </td>
        </tr>
      `
      )
      .join("");

    tbody.querySelectorAll("[data-exp-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const exp = cpState.exposures[Number(btn.dataset.expIdx)];
        exp.fixed = true;
        const appObj = cpState.saasApps.find((a) => a.name === exp.app);
        if (appObj) appObj.flagged = false;
        renderSaas();
        notify(`Revoked exposure on ${exp.app} (${exp.asset}).`);
      });
    });
  }

  document.getElementById("encryptEmailBtn").addEventListener("click", () => {
    const rec = document.getElementById("encRecipient").value.trim() || "recipient@example.com";
    const msg = document.getElementById("encMessage").value;
    const labels = [];
    if (/@/.test(msg) || /#?INV/i.test(msg)) labels.push("Client / Invoice");
    if (/[$€£]\d/.test(msg)) labels.push("Financial");
    if (/Project Apollo/i.test(msg)) labels.push("Confidential Codename");
    if (/sk-/.test(msg)) labels.push("API Secret");
    if (labels.length === 0) labels.push("Standard Internal");

    const encoded = btoa(unescape(encodeURIComponent(`${rec}|${msg}`))).slice(0, 96);
    document.getElementById("encDecision").innerHTML = `AI Classification: <strong>${esc(labels.join(", "))}</strong> → Policy: <strong>AES-256-GCM Envelope Encryption (simulated)</strong>`;
    const outEl = document.getElementById("encOutput");
    outEl.style.display = "block";
    outEl.textContent = `-----BEGIN ZERO-LEAK ENCRYPTED MAIL-----\nTo: ${rec}\nCipher: AES-256-GCM (Key Wrapped Locally)\nPayload: ${encoded}...\n-----END ZERO-LEAK ENCRYPTED MAIL-----`;
    notify("Email classified and wrapped in encrypted envelope preview.");
  });

  // Tab 3: Shadow AI, Autonomous Investigation & Claude Compliance API
  function renderShadowAI() {
    const el = document.getElementById("shadowAiList");
    el.innerHTML = cpState.shadowAI
      .map(
        (s, i) => `
        <div class="shadow-item">
          <div>
            <strong>${esc(s.name)}</strong>
            <span>${esc(s.info)}</span>
          </div>
          ${
            s.approved
              ? '<span class="cap-mode-pill local">Approved</span>'
              : `<button type="button" class="btn ${s.blocked ? "btn-outline" : "btn-dark"} btn-sm" data-sh-idx="${i}">${s.blocked ? "Unblock" : "Block"}</button>`
          }
        </div>
      `
      )
      .join("");

    el.querySelectorAll("[data-sh-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = cpState.shadowAI[Number(btn.dataset.shIdx)];
        s.blocked = !s.blocked;
        renderShadowAI();
        notify(`${s.name} ${s.blocked ? "blocked on endpoints & browsers" : "allowed"}.`);
      });
    });
  }

  document.getElementById("runInvestigationBtn").addEventListener("click", () => {
    const container = document.getElementById("investigationSteps");
    const steps = [
      "1. Correlated OTel span tr_91e04b with Google Drive lineage for Q4_Apollo_Pricing.xlsx.",
      "2. Identified unverified stdio server unknown-db-query-mcp (risk score 92/100).",
      "3. Classified leaked payload: Financial ($45,000) + API key (sk-proj-...) — masked before egress.",
      "4. Recommendation: Block Shadow MCP server and revoke public link on Q4_Apollo_Pricing.xlsx.",
    ];
    container.innerHTML = "";
    steps.forEach((txt, idx) => {
      setTimeout(() => {
        const div = document.createElement("div");
        div.className = "inv-step done";
        div.textContent = "✓ " + txt;
        container.appendChild(div);
      }, idx * 240);
    });
    notify("Autonomous investigation completed (simulated triage).");
  });

  function renderCompliance() {
    const rows = cpState.complianceData[cpState.complianceTab] || [];
    document.getElementById("complianceTableBody").innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td><strong style="color:var(--gray-900)">${esc(r.res)}</strong></td>
          <td class="mono" style="font-size:11.5px">${esc(r.owner)}</td>
          <td><span class="class-badge">${esc(r.cls)}</span></td>
          <td>${esc(r.action)}</td>
          <td style="color:var(--gray-500)">${esc(r.ts)}</td>
        </tr>
      `
      )
      .join("");
  }

  document.querySelectorAll("[data-compliance-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      cpState.complianceTab = tab.dataset.complianceTab;
      document.querySelectorAll("[data-compliance-tab]").forEach((t) => {
        t.classList.toggle("active", t.dataset.complianceTab === cpState.complianceTab);
      });
      renderCompliance();
    });
  });

  // Tab 4: Unified Policy Set (No-Policy Default)
  function renderPolicies() {
    const el = document.getElementById("policyRows");
    el.innerHTML = cpState.policies
      .map(
        (p, i) => `
        <div class="policy-row">
          <div>
            <strong>${esc(p.name)}</strong>
            <small>${esc(p.desc)}</small>
            <div class="policy-scopes">
              ${p.scopes.map((sc) => `<span class="policy-scope-chip">${esc(sc)}</span>`).join("")}
            </div>
          </div>
          <label class="switch" aria-label="Toggle ${esc(p.name)}">
            <input type="checkbox" data-pol-idx="${i}" ${p.enabled ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
      `
      )
      .join("");

    el.querySelectorAll("[data-pol-idx]").forEach((chk) => {
      chk.addEventListener("change", () => {
        cpState.policies[Number(chk.dataset.polIdx)].enabled = chk.checked;
        renderPolicyJson();
      });
    });

    renderPolicyJson();
  }

  function renderPolicyJson() {
    const activeCount = cpState.policies.filter((p) => p.enabled).length;
    const payload = {
      schema: "zero-leak.policy/v1",
      defaultMode: activeCount === 0 ? "NO_POLICY_MONITOR_ONLY" : "CUSTOM_ENFORCE",
      scopes: ["endpoint", "browser", "saas", "agents"],
      rules: Object.fromEntries(cpState.policies.map((p) => [p.id, p.enabled ? "enforce" : "off"])),
    };
    document.getElementById("policyJsonPre").textContent = JSON.stringify(payload, null, 2);
  }

  document.getElementById("resetNoPolicyBtn").addEventListener("click", () => {
    cpState.policies.forEach((p) => (p.enabled = false));
    renderPolicies();
    notify("Reset to safe no-policy default (monitor only).");
  });

  document.getElementById("copyPolicyBtn").addEventListener("click", () => {
    const json = document.getElementById("policyJsonPre").textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(json).catch(() => {});
    notify("Unified Policy JSON copied.");
  });

  window.addEventListener("zlas:otel", (ev) => {
    const d = ev.detail;
    if (d && d.span) {
      appendOtel(d.span, d.action || "MASKED", d.detail || "", d.cls || "allowed");
    }
  });

  // Initial render
  renderCapabilities();
  renderHooks();
  renderMcpTable();
  renderOtel();
  renderSaas();
  renderShadowAI();
  renderCompliance();
  renderPolicies();
})();

/* ==========================================================================
   Client-Project Code Masking Engine (Cursor / Claude Code / VS Code)
   100% local syntax-safe detection, masking & reversible patch restoration.
   ========================================================================== */
(function () {
  "use strict";

  const devCodeInput = document.getElementById("devCodeInput");
  if (!devCodeInput) return;

  const clientProfileSelect = document.getElementById("clientProfileSelect");
  const devAgentSelect = document.getElementById("devAgentSelect");
  const codeAliasTags = document.getElementById("codeAliasTags");
  const codeAliasForm = document.getElementById("codeAliasForm");
  const codeAliasInput = document.getElementById("codeAliasInput");
  const codeFileName = document.getElementById("codeFileName");
  const codeDetectedCount = document.getElementById("codeDetectedCount");
  const codeEditorWrap = document.getElementById("codeEditorWrap");
  const codeStatusBar = document.getElementById("codeStatusBar");
  const codeStatusText = document.getElementById("codeStatusText");
  const codeStatusActions = document.getElementById("codeStatusActions");
  const codeRoundtripWrap = document.getElementById("codeRoundtripWrap");
  const codeAgentPaneTitle = document.getElementById("codeAgentPaneTitle");
  const codeAgentPanePre = document.getElementById("codeAgentPanePre");
  const codeLocalPanePre = document.getElementById("codeLocalPanePre");
  const copyMaskedCodeBtn = document.getElementById("copyMaskedCodeBtn");
  const copyRestoredCodeBtn = document.getElementById("copyRestoredCodeBtn");
  const codeVaultList = document.getElementById("codeVaultList");
  const codeVaultCount = document.getElementById("codeVaultCount");
  const toastEl = document.getElementById("simToast");

  let toastTimer = null;
  function notify(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  const PROFILES = {
    acme: {
      name: "AcmeCorp — Project Apollo",
      aliases: ["AcmeCorp", "Project Apollo", "acme_prod_99"],
      samples: {
        api: {
          file: "billing-service.ts",
          code: `// AcmeCorp — Project Apollo billing client
import { createClient } from "@acmecorp/billing-sdk";

const DB_URL = "postgres://svc_billing:S3cr3tPass!@prod-db.acmecorp.internal:5432/apollo_prod";
const API_BASE = "https://api.acmecorp.internal/v2/invoices";
const ARCHIVE_BUCKET = "s3://acmecorp-client-invoices";

export const billing = createClient({
  apiKey: "sk-proj-98a7f6d5s4a3f2g1h0j9k8l7",
  tenantId: "acme_prod_99",
  endpoint: API_BASE,
  bucket: ARCHIVE_BUCKET,
});`,
        },
        sdk: {
          file: "webhook_handler.py",
          code: `# Client: AcmeCorp (Project Apollo) webhook handler
WEBHOOK_OWNER = "priya.sharma@acmecorp.com"
ENDPOINT = "https://hooks.acmecorp.internal/webhooks/billing"
PROD_KEY = "sk-proj-44m9k2p8q1w7e5r3t6y0u2i4"
TENANT = "acme_prod_99"

def verify_event(headers: dict, body: bytes) -> bool:
    return headers.get("X-Client-Org") == "AcmeCorp"`,
        },
        env: {
          file: ".env.production",
          code: `# AcmeCorp Project Apollo production environment
AWS_ACCOUNT_ID=481516234209
DATABASE_URL=postgres://apollo_admin:T0pS3cr3t@db.acmecorp.internal:5432/apollo_prod
S3_BACKUP_BUCKET=s3://acmecorp-apollo-backups
CLIENT_SUPPORT_EMAIL=ops@acmecorp.com
OPENAI_API_KEY=sk-proj-98a7f6d5s4a3f2g1h0j9k8l7`,
        },
      },
    },
    finbank: {
      name: "FinBank — Core Ledger",
      aliases: ["FinBank", "Core Ledger", "finbank_eu_01"],
      samples: {
        api: {
          file: "ledger-sync.ts",
          code: `// FinBank — Core Ledger reconciliation service
import { LedgerClient } from "@finbank/core-sdk";

const DB_URL = "postgres://ledger_rw:VaultKey99@eu-db.finbank.internal:5432/core_ledger";
const API_BASE = "https://ledger.finbank.internal/v1/settlements";
const EXPORT_BUCKET = "s3://finbank-eu-settlements";

export const client = new LedgerClient({
  apiKey: "sk-proj-71z8x9c0v2b4n6m8q1w3e5r7",
  tenantId: "finbank_eu_01",
  endpoint: API_BASE,
  bucket: EXPORT_BUCKET,
});`,
        },
        sdk: {
          file: "settlement_worker.py",
          code: `# Client: FinBank (Core Ledger)
COMPLIANCE_CONTACT = "audit@finbank.io"
INTERNAL_URL = "https://risk.finbank.internal/api/score"
TENANT = "finbank_eu_01"
API_SECRET = "sk-proj-33a4s5d6f7g8h9j0k1l2z3x4"

def push_report(payload: dict):
    return {"org": "FinBank", "url": INTERNAL_URL, "tenant": TENANT}`,
        },
        env: {
          file: ".env.eu-prod",
          code: `# FinBank Core Ledger EU production config
AWS_ACCOUNT_ID=902104455667
DATABASE_URL=postgres://fin_app:EuPass2026!@db.finbank.internal:5432/core_ledger
S3_AUDIT_BUCKET=s3://finbank-ledger-audit-logs
ALERT_EMAIL=secops@finbank.io`,
        },
      },
    },
  };

  const state = {
    profileKey: "acme",
    sampleKey: "api",
    agent: "Claude Code",
    customAliases: [...PROFILES.acme.aliases],
    tokenMap: new Map(), // token -> original
    reverseMap: new Map(), // original.toLowerCase() -> token
    prefixCount: {},
    lastRawCode: null,
    lastMaskedCode: "",
    lastPatchedMasked: "",
    justMasked: false,
  };

  function rangesOverlap(s, e, list) {
    return list.some((r) => s < r.end && e > r.start);
  }

  function detectCodeItems(code) {
    if (!code) return [];
    const matches = [];
    const rules = [
      {
        prefix: "DB_URI",
        label: "DB URI",
        regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`]+/gi,
      },
      {
        prefix: "BUCKET",
        label: "Bucket",
        regex: /\b(?:s3|gs):\/\/[A-Za-z0-9._-]+(?:\/[^\s"'`]*)?/gi,
      },
      {
        prefix: "API_KEY",
        label: "API Secret",
        regex: /\b(?:sk-proj-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{16,})/g,
      },
      {
        prefix: "URL",
        label: "Internal URL",
        regex: /https?:\/\/[A-Za-z0-9.-]*\.(?:internal|corp|local|io|com|net)(?::\d+)?(?:\/[^\s"'`,;)]*)?/gi,
      },
      {
        prefix: "ORG_SCOPE",
        label: "Org Package",
        regex: /@[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+/g,
      },
      {
        prefix: "EMAIL",
        label: "Email",
        regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      },
      {
        prefix: "AWS_ACCT",
        label: "Cloud Acct ID",
        regex: /\b\d{12}\b/g,
      },
    ];

    for (const rule of rules) {
      let m;
      rule.regex.lastIndex = 0;
      while ((m = rule.regex.exec(code)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (!rangesOverlap(start, end, matches)) {
          matches.push({ start, end, text: m[0], prefix: rule.prefix, label: rule.label });
        }
      }
    }

    const aliases = [...state.customAliases]
      .map((a) => a.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);

    for (const alias of aliases) {
      const escaped = escRegex(alias);
      const startsW = /^\w/.test(alias);
      const endsW = /\w$/.test(alias);
      const rx = new RegExp(`${startsW ? "\\b" : ""}${escaped}${endsW ? "\\b" : ""}`, "gi");
      let m;
      while ((m = rx.exec(code)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (!rangesOverlap(start, end, matches)) {
          matches.push({ start, end, text: m[0], prefix: "CLIENT", label: "Client Alias" });
        }
      }
    }

    matches.sort((a, b) => a.start - b.start);
    return matches;
  }

  function hasCodeTokens(code) {
    return /\[(?:DB_URI|BUCKET|API_KEY|URL|ORG_SCOPE|EMAIL|AWS_ACCT|CLIENT)_\d+\]/.test(code);
  }

  function allocate(item) {
    const key = item.text.toLowerCase();
    if (state.reverseMap.has(key)) return state.reverseMap.get(key);
    const idx = (state.prefixCount[item.prefix] || 0) + 1;
    state.prefixCount[item.prefix] = idx;
    const tok = `[${item.prefix}_${idx}]`;
    state.tokenMap.set(tok, item.text);
    state.reverseMap.set(key, tok);
    return tok;
  }

  function renderAliasTags() {
    if (state.customAliases.length === 0) {
      codeAliasTags.innerHTML = '<span style="font-size:11.5px;color:var(--gray-500)">No custom aliases added.</span>';
      return;
    }
    codeAliasTags.innerHTML = state.customAliases
      .map(
        (term, idx) =>
          `<span class="blocklist-tag">
            <span>${esc(term)}</span>
            <button type="button" class="tag-remove-btn" data-alias-idx="${idx}" aria-label="Remove ${esc(term)}">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </span>`
      )
      .join("");

    codeAliasTags.querySelectorAll("[data-alias-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.customAliases.splice(Number(btn.dataset.aliasIdx), 1);
        renderAliasTags();
        scanCode();
      });
    });
  }

  function renderVault() {
    codeVaultCount.textContent = `${state.tokenMap.size} ${state.tokenMap.size === 1 ? "mapping" : "mappings"}`;
    if (state.tokenMap.size === 0) {
      codeVaultList.innerHTML =
        '<div class="vault-empty">Click <strong>Mask Code for AI Agent</strong> above to generate the reversible local mapping.</div>';
      return;
    }
    const rows = [];
    for (const [tok, orig] of state.tokenMap.entries()) {
      rows.push(
        `<div class="vault-row">
          <span class="vault-token">${esc(tok)}</span>
          <span class="vault-arrow">↔</span>
          <span class="vault-original" title="${esc(orig)}">${esc(orig)}</span>
        </div>`
      );
    }
    codeVaultList.innerHTML = rows.join("");
  }

  function highlightTokens(text, mode) {
    let out = esc(text);
    if (mode === "safe") {
      return out.replace(
        /(\[(?:DB_URI|BUCKET|API_KEY|URL|ORG_SCOPE|EMAIL|AWS_ACCT|CLIENT)_\d+\])/g,
        '<span class="code-tok-safe">$1</span>'
      );
    }
    for (const [tok, orig] of state.tokenMap.entries()) {
      out = out.split(esc(tok)).join(`<span class="code-tok-restored">${esc(orig)}</span>`);
    }
    return out;
  }

  function restorePlain(text) {
    let out = text;
    for (const [tok, orig] of state.tokenMap.entries()) {
      out = out.split(tok).join(orig);
    }
    return out;
  }

  function scanCode() {
    const code = devCodeInput.value;
    const items = detectCodeItems(code);
    codeEditorWrap.classList.remove("has-leak", "is-safe");

    if (items.length > 0) {
      state.justMasked = false;
      codeEditorWrap.classList.add("has-leak");
      const labels = [...new Set(items.map((x) => x.label))];
      codeDetectedCount.textContent = `${items.length} client ${items.length === 1 ? "leak" : "leaks"} detected`;
      codeStatusBar.className = "code-status-bar warn";
      codeStatusText.textContent = `⚠️ ${items.length} client-project ${items.length === 1 ? "identifier" : "identifiers"} found (${labels.join(", ")})`;
      codeStatusActions.innerHTML = `<button type="button" class="btn-mask-now" id="maskDevCodeBtn">Mask Code for AI Agent</button>`;
      document.getElementById("maskDevCodeBtn").addEventListener("click", handleMaskCode);
      return;
    }

    if (state.justMasked || hasCodeTokens(code)) {
      codeEditorWrap.classList.add("is-safe");
      codeDetectedCount.textContent = "0 client leaks remaining";
      codeStatusBar.className = "code-status-bar safe";
      codeStatusText.textContent = `✅ Safe for ${state.agent} — client code masked with reversible tokens.`;
      codeStatusActions.innerHTML = `
        <button type="button" class="btn-send-safe" id="previewAgentPatchBtn">Send to ${esc(state.agent)} &amp; Restore Patch →</button>
        ${state.lastRawCode ? '<button type="button" class="btn-undo-mask" id="undoCodeMaskBtn">Undo</button>' : ""}
      `;
      document.getElementById("previewAgentPatchBtn").addEventListener("click", showAgentPatch);
      const undoBtn = document.getElementById("undoCodeMaskBtn");
      if (undoBtn) {
        undoBtn.addEventListener("click", () => {
          devCodeInput.value = state.lastRawCode;
          state.lastRawCode = null;
          state.justMasked = false;
          codeRoundtripWrap.style.display = "none";
          scanCode();
        });
      }
      return;
    }

    codeDetectedCount.textContent = "No client leaks detected";
    codeStatusBar.className = "code-status-bar";
    codeStatusText.textContent = "Paste client source code or load a sample above to test masking.";
    codeStatusActions.innerHTML = "";
  }

  function handleMaskCode() {
    const raw = devCodeInput.value;
    const items = detectCodeItems(raw);
    if (items.length === 0) return;

    state.lastRawCode = raw;
    const reps = items.map((item) => ({ ...item, tok: allocate(item) }));
    let masked = raw;
    for (let i = reps.length - 1; i >= 0; i--) {
      masked = masked.slice(0, reps[i].start) + reps[i].tok + masked.slice(reps[i].end);
    }

    devCodeInput.value = masked;
    state.lastMaskedCode = masked;
    state.justMasked = true;
    renderVault();
    scanCode();

    window.dispatchEvent(
      new CustomEvent("zlas:otel", {
        detail: {
          span: "claude_code.code_mask.applied",
          action: "MASKED",
          detail: `agent="${state.agent}" profile=${state.profileKey} items=${items.length}`,
          cls: "allowed",
        },
      })
    );

    notify(`Masked ${items.length} client code identifiers locally for ${state.agent}.`);
  }

  function showAgentPatch() {
    const masked = devCodeInput.value.trim();
    if (!masked) return;
    const patchNote = state.sampleKey === "env"
      ? `# [${state.agent} Patched Output — Verified safe defaults]\n`
      : state.sampleKey === "sdk"
      ? `# [${state.agent} Patched Output — Added retry & signature check]\n`
      : `// [${state.agent} Patched Output — Added timeout & typed config]\n`;

    const patchedMasked = `${patchNote}${masked}${
      state.sampleKey === "api" ? `\n// Retry policy added safely without exposing real credentials\n` : ""
    }`;
    state.lastPatchedMasked = patchedMasked;

    codeAgentPaneTitle.textContent = `What ${state.agent} Sees & Returns`;
    codeAgentPanePre.innerHTML = highlightTokens(patchedMasked, "safe");
    codeLocalPanePre.innerHTML = highlightTokens(patchedMasked, "restored");
    codeRoundtripWrap.style.display = "block";
    notify(`${state.agent} patch restored locally in your IDE preview.`);
  }

  function loadCodeSample(sampleKey) {
    state.sampleKey = sampleKey;
    const sample = PROFILES[state.profileKey].samples[sampleKey];
    codeFileName.textContent = sample.file;
    devCodeInput.value = sample.code;
    state.lastRawCode = null;
    state.justMasked = false;
    codeRoundtripWrap.style.display = "none";
    document.querySelectorAll("[data-code-sample]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.codeSample === sampleKey);
    });
    scanCode();
  }

  clientProfileSelect.addEventListener("change", () => {
    state.profileKey = clientProfileSelect.value;
    state.customAliases = [...PROFILES[state.profileKey].aliases];
    state.tokenMap.clear();
    state.reverseMap.clear();
    state.prefixCount = {};
    renderAliasTags();
    renderVault();
    loadCodeSample(state.sampleKey);
    notify(`Switched client profile to ${PROFILES[state.profileKey].name}.`);
  });

  devAgentSelect.addEventListener("change", () => {
    state.agent = devAgentSelect.value;
    scanCode();
    if (codeRoundtripWrap.style.display === "block") {
      codeAgentPaneTitle.textContent = `What ${state.agent} Sees & Returns`;
    }
  });

  codeAliasForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const term = codeAliasInput.value.trim();
    if (!term) return;
    if (state.customAliases.some((a) => a.toLowerCase() === term.toLowerCase())) {
      notify(`"${term}" is already in this client profile.`);
      codeAliasInput.value = "";
      return;
    }
    state.customAliases.push(term);
    codeAliasInput.value = "";
    renderAliasTags();
    scanCode();
    notify(`Added client alias "${term}".`);
  });

  document.querySelectorAll("[data-code-sample]").forEach((btn) => {
    btn.addEventListener("click", () => loadCodeSample(btn.dataset.codeSample));
  });

  devCodeInput.addEventListener("input", () => {
    if (state.justMasked) state.justMasked = false;
    scanCode();
  });

  copyMaskedCodeBtn.addEventListener("click", () => {
    if (navigator.clipboard) navigator.clipboard.writeText(state.lastMaskedCode || devCodeInput.value).catch(() => {});
    notify("Copied masked client code (0 client leaks).");
  });

  copyRestoredCodeBtn.addEventListener("click", () => {
    const plain = restorePlain(state.lastPatchedMasked || devCodeInput.value);
    if (navigator.clipboard) navigator.clipboard.writeText(plain).catch(() => {});
    notify("Copied restored patch with real client identifiers.");
  });

  // Initial render
  renderAliasTags();
  renderVault();
  loadCodeSample("api");
})();
