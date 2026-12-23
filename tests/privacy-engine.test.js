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
