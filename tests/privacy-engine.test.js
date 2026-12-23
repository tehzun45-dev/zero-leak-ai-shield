const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../privacy-engine.js");

test("exact prompt example: detect, tokenise, and deterministically restore Rahul invoice", () => {
  const original =
    "Send an email to Rahul at rahul@company.com about invoice INV-1025 worth $45,000.";
  const res = engine.tokenisePrompt(original, { blocklistEnabled: true });

  assert.equal(res.sanitisedText,
    "Send an email to [PERSON_1] at [EMAIL_1] about invoice [INVOICE_1] worth [AMOUNT_1]."
  );
  assert.equal(res.detectedCount, 4);
  assert.equal(res.maskedCount, 4);
  assert.equal(res.unmaskedRemaining, 0);
  assert.equal(res.verification.sanitisedStatus, "protected");

  // Confirm ZERO original sensitive values exist in sanitised output
  assert.ok(!res.sanitisedText.includes("Rahul"));
  assert.ok(!res.sanitisedText.includes("rahul@company.com"));
  assert.ok(!res.sanitisedText.includes("INV-1025"));
  assert.ok(!res.sanitisedText.includes("$45,000"));

  // Deterministic local restoration
  const aiReply =
    "Dear [PERSON_1], your invoice [INVOICE_1] for [AMOUNT_1] is being processed.";
  const restored = engine.restoreTokens(aiReply, res.vault, {
    expectedTokens: ["[PERSON_1]", "[INVOICE_1]", "[AMOUNT_1]"],
  });

  assert.equal(
    restored.restoredText,
    "Dear Rahul, your invoice INV-1025 for $45,000 is being processed."
  );
  assert.equal(restored.restorationStatus, "verified");
  assert.equal(restored.safeToUse, true);
  assert.deepEqual(restored.missingTokens, []);
  assert.deepEqual(restored.duplicateTokens, []);
  assert.deepEqual(restored.unknownTokens, []);
  assert.deepEqual(restored.malformedTokens, []);
});

test("detects API keys, database credentials, phone numbers, client names, projects, and custom terms", () => {
  const prompt =
    "Debug AcmeCorp Project Apollo with key sk-proj-98a7f6d5s4a3f2g1h0j9k8l7 and postgres://admin:s3cr3t@db.acme.internal:5432/prod, call +1-415-555-0192 about AlphaLaunch.";
  const res = engine.tokenisePrompt(prompt, {
    clientNames: ["AcmeCorp"],
    customTerms: ["AlphaLaunch"],
    blocklistEnabled: true,
  });

  assert.ok(res.detectedCount >= 6);
  assert.equal(res.unmaskedRemaining, 0);
  assert.ok(!res.sanitisedText.includes("sk-proj-98a7f6d5s4a3f2g1h0j9k8l7"));
  assert.ok(!res.sanitisedText.includes("s3cr3t"));
  assert.ok(!res.sanitisedText.includes("AcmeCorp"));
  assert.ok(!res.sanitisedText.includes("Project Apollo"));
  assert.ok(!res.sanitisedText.includes("+1-415-555-0192"));
  assert.ok(!res.sanitisedText.includes("AlphaLaunch"));
});

test("does not misclassify common capitalized words as person names", () => {
  const clean =
    "Draft a summary for Customer Support about Project Roadmap and Dear Team update.";
  const res = engine.tokenisePrompt(clean, { blocklistEnabled: false });
  assert.equal(res.detectedCount, 0);
  assert.equal(res.sanitisedText, clean);
  assert.equal(res.verification.sanitisedStatus, "clean");
});

test("safely flags missing tokens without guessing or corrupting output", () => {
  const res = engine.tokenisePrompt(
    "Send an email to Rahul at rahul@company.com about invoice INV-1025 worth $45,000."
  );
  const aiReply = "Dear [PERSON_1], your invoice is being processed.";
  const restored = engine.restoreTokens(aiReply, res.vault);

  assert.equal(restored.restoredText, "Dear Rahul, your invoice is being processed.");
  assert.equal(restored.restorationStatus, "partial_warning");
  assert.equal(restored.safeToUse, false);
  assert.ok(restored.missingTokens.includes("[EMAIL_1]"));
  assert.ok(restored.missingTokens.includes("[INVOICE_1]"));
  assert.ok(restored.missingTokens.includes("[AMOUNT_1]"));
  assert.ok(restored.warnings.includes("MISSING_EXPECTED_TOKEN"));
});

test("safely flags duplicated tokens transparently", () => {
  const res = engine.tokenisePrompt("Invoice INV-1025 is worth $45,000.");
  const aiReply = "Confirming [INVOICE_1] for [AMOUNT_1] (total [AMOUNT_1]).";
  const restored = engine.restoreTokens(aiReply, res.vault);

  assert.equal(restored.restorationStatus, "partial_warning");
  assert.equal(restored.safeToUse, false);
  assert.equal(restored.duplicateTokens.length, 1);
  assert.equal(restored.duplicateTokens[0].token, "[AMOUNT_1]");
  assert.equal(restored.duplicateTokens[0].count, 2);
});

test("never silently restores modified, lowercased, or unknown tokens", () => {
  const res = engine.tokenisePrompt("Contact rahul@company.com for INV-1025.");
  const aiReply =
    "Sent to [email_1], ref [INVOICE-1], cc [PERSON_99], note [UNKNOWN_2].";
  const restored = engine.restoreTokens(aiReply, res.vault);

  assert.equal(restored.restorationStatus, "failed");
  assert.equal(restored.safeToUse, false);
  // Output stays unmodified — never silently inserts wrong data
  assert.equal(restored.restoredText, aiReply);
  assert.ok(restored.malformedTokens.includes("[email_1]"));
  assert.ok(restored.malformedTokens.includes("[INVOICE-1]"));
  assert.ok(restored.unknownTokens.includes("[PERSON_99]"));
  assert.ok(restored.unknownTokens.includes("[UNKNOWN_2]"));
  assert.ok(restored.issues.includes("MODIFIED_OR_MALFORMED_TOKEN"));
  assert.ok(restored.issues.includes("UNKNOWN_TOKEN_DETECTED"));
});

test("single-pass restoration prevents second-pass token injection and regex $-pattern corruption", () => {
  const vault = engine.createEmptyVault();
  vault.tokenToOriginal.set("[CUSTOM_1]", "[EMAIL_1] $&");
  vault.tokenToOriginal.set("[EMAIL_1]", "secret@company.com");
  const restored = engine.restoreTokens("Value is [CUSTOM_1].", vault, {
    expectedTokens: ["[CUSTOM_1]"],
  });

  // Must NOT expand [EMAIL_1] inside [CUSTOM_1]'s original value, nor interpret $&
  assert.equal(restored.restoredText, "Value is [EMAIL_1] $&.");
  assert.equal(restored.restorationStatus, "verified");
});

test("restoration fails explicitly when vault is missing", () => {
  const restored = engine.restoreTokens("Dear [PERSON_1]", null, {
    expectedTokens: ["[PERSON_1]"],
  });
  assert.equal(restored.restorationStatus, "failed");
  assert.equal(restored.safeToUse, false);
  assert.ok(restored.issues.includes("MISSING_LOCAL_VAULT"));
});

test("safe verification log never contains original sensitive values", () => {
  const sensitiveEmail = "rahul.secret@company.com";
  const res = engine.tokenisePrompt(
    `Send to Rahul at ${sensitiveEmail} worth $99,500.`
  );
  const safeLog = JSON.stringify(
    engine.buildSafeVerificationLog(res.verification)
  );
  assert.ok(!safeLog.includes("Rahul"));
  assert.ok(!safeLog.includes(sensitiveEmail));
  assert.ok(!safeLog.includes("$99,500"));
});

test("clearVault wipes all token mappings cleanly", () => {
  const res = engine.tokenisePrompt("Email rahul@company.com about INV-1025.");
  assert.ok(res.vault.tokenToOriginal.size > 0);
  engine.clearVault(res.vault);
  assert.equal(res.vault.tokenToOriginal.size, 0);
  assert.equal(res.vault.originalToToken.size, 0);
});

test("recruitment CV sample masks candidate contact and salary details", () => {
  const prompt =
    "Shortlist candidate Anita Verma, email anita.verma@example.org, phone +91-98765-43210, expected salary ₹18,50,000 for AcmeCorp.";
  const res = engine.tokenisePrompt(prompt, {
    clientNames: ["AcmeCorp"],
    blocklistEnabled: true,
  });
  assert.ok(!res.sanitisedText.includes("Anita Verma"));
  assert.ok(!res.sanitisedText.includes("anita.verma@example.org"));
  assert.ok(!res.sanitisedText.includes("+91-98765-43210"));
  assert.ok(!res.sanitisedText.includes("₹18,50,000"));
  assert.ok(!res.sanitisedText.includes("AcmeCorp"));
  assert.equal(res.unmaskedRemaining, 0);
});

test("prepareGmailSend keeps AI view masked while restoring originals only for Gmail payload", () => {
  const res = engine.tokenisePrompt(
    "Send an email to Rahul at rahul@company.com about invoice INV-1025 worth $45,000."
  );
  const aiDraft = {
    to: "[EMAIL_1]",
    subject: "Follow-up on invoice [INVOICE_1]",
    body: "Dear [PERSON_1], your invoice [INVOICE_1] for [AMOUNT_1] is being processed.",
  };

  const prep = engine.prepareGmailSend(aiDraft, res.vault);
  assert.equal(prep.allowed, true);
  assert.equal(prep.status, "ready");
  assert.equal(prep.aiRemainsMasked, true);

  // AI view MUST stay 100% masked forever
  assert.equal(prep.aiViewPreserved.to, "[EMAIL_1]");
  assert.equal(prep.aiViewPreserved.subject, "Follow-up on invoice [INVOICE_1]");
  assert.ok(!prep.aiViewPreserved.body.includes("Rahul"));
  assert.ok(!prep.aiViewPreserved.body.includes("rahul@company.com"));
  assert.ok(!prep.aiViewPreserved.body.includes("INV-1025"));
  assert.ok(!prep.aiViewPreserved.body.includes("$45,000"));

  // Gmail delivery payload ONLY receives restored original information
  assert.equal(prep.gmailPayload.to, "rahul@company.com");
  assert.equal(prep.gmailPayload.subject, "Follow-up on invoice INV-1025");
  assert.equal(
    prep.gmailPayload.body,
    "Dear Rahul, your invoice INV-1025 for $45,000 is being processed."
  );
});

test("prepareGmailSend blocks sending when tokens are modified, unknown, or recipient unresolved", () => {
  const res = engine.tokenisePrompt(
    "Send an email to Rahul at rahul@company.com about invoice INV-1025 worth $45,000."
  );
  const brokenDraft = {
    to: "[email_1]",
    subject: "Invoice [INVOICE-1]",
    body: "Dear [PERSON_99], please confirm.",
  };

  const prep = engine.prepareGmailSend(brokenDraft, res.vault);
  assert.equal(prep.allowed, false);
  assert.equal(prep.status, "blocked");
  assert.equal(prep.gmailPayload, null);
  assert.ok(prep.reasons.includes("MODIFIED_TOKEN_IN_EMAIL"));
  assert.ok(prep.reasons.includes("UNKNOWN_TOKEN_IN_EMAIL"));
  assert.ok(prep.reasons.includes("INVALID_OR_UNRESOLVED_RECIPIENT"));
});

test("prepareGmailSend blocks cleanly when vault is empty or missing", () => {
  const prep = engine.prepareGmailSend(
    { to: "[EMAIL_1]", subject: "Hi", body: "Hello [PERSON_1]" },
    null
  );
  assert.equal(prep.allowed, false);
  assert.equal(prep.status, "blocked");
  assert.equal(prep.gmailPayload, null);
  assert.ok(prep.reasons.includes("MISSING_LOCAL_VAULT"));
});

test("unified policy engine enforces block, mask, warn, and detect consistently across prompt, code, and document workflows", () => {
  const policy = engine.createDefaultPolicy("v2.0");
  policy.categories.api_credentials.action = "block";
  policy.categories.pii.action = "mask";

  const codeRes = engine.evaluatePolicy(
    'const key = "sk-proj-98a7f6d5s4a3f2g1h0j9k8l7";',
    { workflow: "code", policy }
  );
  assert.equal(codeRes.blocked, true);
  assert.equal(codeRes.enforcedAction, "block");
  assert.equal(codeRes.sanitisedText, null);
  assert.equal(codeRes.riskScore, 50);
  assert.equal(codeRes.riskLevel, "high");

  const promptRes = engine.evaluatePolicy(
    "Send an email to Rahul at rahul@company.com with key sk-proj-98a7f6d5s4a3f2g1h0j9k8l7.",
    { workflow: "prompt", policy }
  );
  assert.equal(promptRes.blocked, true);
  assert.equal(promptRes.enforcedAction, "block");

  // Switch API keys back to mask -> document & prompt both mask cleanly
  policy.categories.api_credentials.action = "mask";
  const docRes = engine.evaluatePolicy(
    "Client AcmeCorp contact rahul@company.com invoice INV-1025 worth $45,000.",
    { workflow: "document", policy, clientNames: ["AcmeCorp"] }
  );
  assert.equal(docRes.blocked, false);
  assert.equal(docRes.enforcedAction, "mask");
  assert.equal(docRes.unmaskedRemaining, 0);
  assert.ok(!docRes.sanitisedText.includes("rahul@company.com"));
  assert.ok(!docRes.sanitisedText.includes("AcmeCorp"));
});

test("evaluatePolicy warn mode flags findings without silently replacing text", () => {
  const policy = engine.createDefaultPolicy("v2.1");
  policy.categories.pii.action = "warn";
  const res = engine.evaluatePolicy("Email rahul@company.com please.", {
    workflow: "prompt",
    policy,
  });
  assert.equal(res.blocked, false);
  assert.equal(res.enforcedAction, "warn");
  assert.equal(res.maskedCount, 0);
  assert.equal(res.verification.sanitisedStatus, "flagged");
  assert.ok(res.sanitisedText.includes("rahul@company.com"));
});

test("evaluatePolicy detect mode records findings with zero mutation", () => {
  const policy = engine.createDefaultPolicy("v2.2");
  policy.categories.financial.action = "detect";
  const txt = "Invoice INV-1025 total $45,000.";
  const res = engine.evaluatePolicy(txt, { workflow: "document", policy });
  assert.equal(res.blocked, false);
  assert.equal(res.enforcedAction, "detect");
  assert.equal(res.sanitisedText, txt);
  assert.equal(res.detectedCount, 2);
});

test("createSecurityEvent strips arbitrary raw sensitive fields and keeps metadata only", () => {
  const ev = engine.createSecurityEvent({
    workflow: "prompt",
    app: "ChatGPT",
    categories: ["PII", "Financial"],
    findingCount: 2,
    maskedCount: 2,
    action: "mask",
    riskScore: 68,
    rawPrompt: "SECRET rahul@company.com sk-proj-1234567890",
    originalValue: "rahul@company.com",
  });
  const serialized = JSON.stringify(ev);
  assert.ok(!serialized.includes("rahul@company.com"));
  assert.ok(!serialized.includes("sk-proj-1234567890"));
  assert.ok(!serialized.includes("rawPrompt"));
  assert.equal(ev.action, "mask");
  assert.equal(ev.riskLevel, "high");
});

test("exportIncidentReport exports sanitized JSON and CSV with formula-injection protection", () => {
  const events = [
    engine.createSecurityEvent({
      id: "EVT-TEST-1",
      workflow: "code",
      app: "Cursor",
      team: "=CMD()",
      categories: ["API Keys"],
      findingCount: 1,
      maskedCount: 0,
      action: "block",
      riskScore: 80,
      note: "Metadata only.",
    }),
  ];

  const jsonOut = JSON.parse(engine.exportIncidentReport(events, "json"));
  assert.equal(jsonOut.containsOriginalSensitiveData, false);
  assert.equal(jsonOut.totalEvents, 1);

  const csvOut = engine.exportIncidentReport(events, "csv");
  assert.ok(csvOut.includes("event_id,timestamp,workflow"));
  assert.ok(csvOut.includes("'=CMD()"));
});

