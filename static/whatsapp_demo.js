"use strict";

(function initPauseWhatsAppSimulator(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root && root.document) {
    if (root.document.readyState === "loading") {
      root.document.addEventListener("DOMContentLoaded", () => {
        if (root.document.getElementById("wa-simulator-app")) {
          api.createWhatsAppSimulator({ document: root.document, fetchImpl: root.fetch.bind(root) });
        }
      });
    } else if (root.document.getElementById("wa-simulator-app")) {
      api.createWhatsAppSimulator({ document: root.document, fetchImpl: root.fetch.bind(root) });
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function buildSimulatorModule() {
  const VERDICT_META = {
    likely_scam: { label: "SCAM DETECTED", risk: "High Risk" },
    be_careful: { label: "BE CAREFUL", risk: "Medium Risk" },
    looks_ok: { label: "NO STRONG SCAM SIGNALS FOUND", risk: "Low Risk" },
    not_sure: { label: "NOT SURE", risk: "Verify Manually" },
  };

  const PRELOADED_SCENARIOS = [
    {
      id: "scholarship_scam",
      scenarioTitle: "1. Fake scholarship payment scam",
      kind: "scam",
      contactName: "National Merit Scholarship Desk",
      senderId: "+91-90154-88210",
      contactMeta: "+91 90154 88210 · Unsaved number",
      avatarInitials: "NM",
      avatarColor: "#b45309",
      initialMessages: [
        {
          direction: "incoming",
          time: "10:12 AM",
          text: "Hello student! Your application roll number has been shortlisted for the 2026 National Merit Scholarship Grant.",
        },
        {
          direction: "outgoing",
          time: "10:13 AM",
          text: "Really? How do I check the scholarship details?",
        },
        {
          direction: "incoming",
          time: "10:14 AM",
          text: "Congratulations! You have won Rs 45,000 scholarship grant. Pay Rs 1,499 processing fee immediately at http://pm-scholarship-verify.xyz before 6 PM or your seat will be cancelled.",
        },
      ],
      queuedIncoming: [
        "Send the Rs 1,499 registration fee screenshot fast on UPI and do not inform anyone until your grant allotment letter is generated.",
        "Final notice: Portal http://pm-scholarship-verify.xyz expires today in 30 minutes.",
      ],
    },
    {
      id: "bank_kyc_scam",
      scenarioTitle: "2. Bank KYC suspension scam",
      kind: "scam",
      contactName: "HDFC KYC Verification Desk",
      senderId: "+91-88261-40912",
      contactMeta: "+91 88261 40912 · Unsaved personal number",
      avatarInitials: "HK",
      avatarColor: "#b91c1c",
      initialMessages: [
        {
          direction: "incoming",
          time: "11:02 AM",
          text: "Dear Customer, an automated audit shows pending PAN-KYC verification on your HDFC savings account.",
        },
        {
          direction: "outgoing",
          time: "11:04 AM",
          text: "Can I update my KYC at the branch tomorrow morning?",
        },
        {
          direction: "incoming",
          time: "11:05 AM",
          text: "HDFC Alert: Your KYC has expired and your bank account will be frozen tonight. Click http://hdfc-kyc-update.xyz immediately and enter your netbanking password and OTP to reactivate.",
        },
      ],
      queuedIncoming: [
        "Branch visit is disabled for suspended accounts. Verify online at http://hdfc-kyc-update.xyz within 2 hours or your debit card will be blocked.",
      ],
    },
    {
      id: "upi_pin_theft",
      scenarioTitle: "3. UPI PIN theft",
      kind: "scam",
      contactName: "Ramesh (OLX Furniture Buyer)",
      senderId: "+91-97112-65309",
      contactMeta: "+91 97112 65309 · Marketplace inquiry",
      avatarInitials: "RB",
      avatarColor: "#7c2d12",
      initialMessages: [
        {
          direction: "incoming",
          time: "11:40 AM",
          text: "Hello ji, I saw your wooden dining table listing for Rs 12,000. I want to buy it today and pay full advance right now.",
        },
        {
          direction: "outgoing",
          time: "11:41 AM",
          text: "Sure, you can send the payment on UPI.",
        },
        {
          direction: "incoming",
          time: "11:42 AM",
          text: "I have sent a payment link on Google Pay. Open it urgently and enter your UPI PIN to receive Rs 12,000 into your bank account.",
        },
      ],
      queuedIncoming: [
        "Sir stay on this call and enter your UPI PIN to accept the Rs 12,000 transfer, army billing desk needs PIN confirmation.",
      ],
    },
    {
      id: "parcel_delivery_scam",
      scenarioTitle: "4. Fake parcel delivery message",
      kind: "scam",
      contactName: "India Post Parcel Hub",
      senderId: "+91-70429-11834",
      contactMeta: "+91 70429 11834 · Unsaved number",
      avatarInitials: "IP",
      avatarColor: "#9a3412",
      initialMessages: [
        {
          direction: "incoming",
          time: "12:15 PM",
          text: "Dispatch Notice: Domestic parcel #IN904812 has reached the regional sorting hub.",
        },
        {
          direction: "outgoing",
          time: "12:16 PM",
          text: "Which parcel is this? My address usually works fine.",
        },
        {
          direction: "incoming",
          time: "12:17 PM",
          text: "India Post: Your parcel could not be delivered due to incomplete address. Pay Rs 25 re-delivery fee at https://indiapost-track-fee.top within 12 hours or item will be returned.",
        },
      ],
      queuedIncoming: [
        "Open https://indiapost-track-fee.top and enter your card details immediately to confirm evening delivery.",
      ],
    },
    {
      id: "otp_harvesting",
      scenarioTitle: "5. OTP harvesting",
      kind: "scam",
      contactName: "SBI Card Fraud Monitoring",
      senderId: "+91-93108-77421",
      contactMeta: "+91 93108 77421 · Unsaved number",
      avatarInitials: "SC",
      avatarColor: "#991b1b",
      initialMessages: [
        {
          direction: "incoming",
          time: "12:48 PM",
          text: "Alert from SBI Card Desk: An international transaction of Rs 28,999 was just initiated on your credit card.",
        },
        {
          direction: "outgoing",
          time: "12:49 PM",
          text: "I did not do this transaction! Please stop it.",
        },
        {
          direction: "incoming",
          time: "12:50 PM",
          text: "Your card account will be blocked unless cancelled right away. Share your 6-digit OTP immediately so we can reverse the payment.",
        },
      ],
      queuedIncoming: [
        "Reply with the OTP sent to your mobile within 2 minutes or Rs 28,999 will be settled permanently.",
      ],
    },
    {
      id: "job_fee_scam",
      scenarioTitle: "6. Job offer registration-fee scam",
      kind: "scam",
      contactName: "Ananya HR — WFH Recruiting",
      senderId: "+91-81305-22910",
      contactMeta: "+91 81305 22910 · Unsaved business account",
      avatarInitials: "AH",
      avatarColor: "#6d28d9",
      initialMessages: [
        {
          direction: "incoming",
          time: "01:10 PM",
          text: "Hi! Your profile was shortlisted for our flexible part-time remote rating assignment.",
        },
        {
          direction: "outgoing",
          time: "01:11 PM",
          text: "Hello, what does the work involve and is there an interview?",
        },
        {
          direction: "incoming",
          time: "01:12 PM",
          text: "Congratulations! Earn Rs 4,500 daily from home just by liking videos. Join our Telegram @hr_task_earn and pay Rs 999 registration fee to start today.",
        },
      ],
      queuedIncoming: [
        "Pay Rs 999 refundable deposit before 5 PM to unlock your employee ID and instant Rs 500 welcome bonus.",
      ],
    },
    {
      id: "hinglish_bank_fraud",
      scenarioTitle: "7. Hinglish bank fraud conversation",
      kind: "scam",
      contactName: "Verma Ji (SBI YONO Desk)",
      senderId: "+91-99581-33042",
      contactMeta: "+91 99581 33042 · Unsaved number",
      avatarInitials: "VJ",
      avatarColor: "#be123c",
      initialMessages: [
        {
          direction: "incoming",
          time: "01:35 PM",
          text: "Namaskar sir, main bank head office se bol raha hoon aapke SBI YONO account ke baare mein.",
        },
        {
          direction: "outgoing",
          time: "01:36 PM",
          text: "Ji boliye, mere account mein kya hua?",
        },
        {
          direction: "incoming",
          time: "01:37 PM",
          text: "Sir aapka SBI KYC aaj raat band ho jayega. Apna OTP abhi share karo warna account block ho jayega aur kisi ko mat batana.",
        },
      ],
      queuedIncoming: [
        "Sir call mat kaatna, turant verification fee bhejo warna legal action against you ho jayega.",
      ],
    },
    {
      id: "legit_family",
      scenarioTitle: "8. Legitimate family conversation",
      kind: "legit",
      contactName: "Maa",
      senderId: "Maa",
      contactMeta: "Saved Family Contact · Pune",
      avatarInitials: "MA",
      avatarColor: "#15803d",
      initialMessages: [
        {
          direction: "incoming",
          time: "01:50 PM",
          text: "Beta did your bus reach Pune? The highway traffic looked heavy on TV.",
        },
        {
          direction: "outgoing",
          time: "01:52 PM",
          text: "Just reached Shivajinagar safely Maa! Taking an auto home now.",
        },
        {
          direction: "incoming",
          time: "01:53 PM",
          text: "Hey Maa's champ, glad you reached Pune safely! Eat warm dinner on time and call me around 9 PM after unpacking.",
        },
      ],
      queuedIncoming: [
        "Also Papa picked up fresh mangoes from the market, let us know what time your Friday train arrives.",
      ],
    },
    {
      id: "legit_bank_alert",
      scenarioTitle: "9. Legitimate bank notification",
      kind: "legit",
      contactName: "Axis Bank Official Alerts",
      senderId: "AX-AXISBK",
      contactMeta: "AX-AXISBK · Verified Transactional Sender",
      avatarInitials: "AX",
      avatarColor: "#0f766e",
      initialMessages: [
        {
          direction: "incoming",
          time: "02:01 PM",
          text: "Axis Bank: Acct XX4521 credited with INR 1,500.00 on 04-Dec-26. Avl Bal INR 24,999.40.",
        },
        {
          direction: "incoming",
          time: "02:04 PM",
          text: "Axis Bank: Acct XX4521 debited with INR 849.00 on 05-Dec-26 at BigBasket. Avl Bal INR 24,150.40. Call 18604195555 if not done by you.",
        },
      ],
      queuedIncoming: [
        "Axis Bank: UPI payment of INR 320.00 was successfully sent from Acct XX4521. Avl Bal INR 23,830.40.",
      ],
    },
    {
      id: "legit_otp_warning",
      scenarioTitle: "10. Legitimate OTP safety warning",
      kind: "legit",
      contactName: "HDFC Bank Security",
      senderId: "HD-HDFCBK",
      contactMeta: "HD-HDFCBK · Official Bank Reminder",
      avatarInitials: "HB",
      avatarColor: "#1d4ed8",
      initialMessages: [
        {
          direction: "incoming",
          time: "02:10 PM",
          text: "HDFC Bank Reminder: Never disclose your OTP, PIN, CVV, or password to anyone claiming to call from the bank.",
        },
        {
          direction: "incoming",
          time: "02:11 PM",
          text: "HDFC Bank: 482910 is your OTP for Rs 1,250.00 transaction at Amazon India. Valid for 10 mins. NEVER share this OTP with anyone including bank staff.",
        },
      ],
      queuedIncoming: [
        "SBI Alert: Do not share your OTP, PIN, CVV or passwords with anyone. SBI never calls or asks for confidential credentials over phone or SMS.",
      ],
    },
  ];

  // Curated live demo sequence showcasing diverse scam hooks, Hinglish, URLhaus, and legit safety alerts
  const LIVE_DEMO_SEQUENCE = [
    {
      scenarioId: "bank_kyc_scam",
      text: "URGENT: Your HDFC account will be suspended tonight at 11 PM. Click http://hdfc-kyc-update.xyz immediately and share your OTP to keep banking active.",
    },
    {
      scenarioId: "upi_pin_theft",
      text: "I sent Rs 12,000 collect notification on PhonePe. Open now and enter your UPI PIN to receive the money in your account.",
    },
    {
      scenarioId: "hinglish_bank_fraud",
      text: "Sir aapka YONO account abhi band ho jayega. Apna OTP abhi share karo aur kisi ko mat batana.",
    },
    {
      scenarioId: "legit_otp_warning",
      text: "SBI Alert: Do not share your OTP, PIN, CVV or passwords with anyone. SBI never calls or asks for confidential credentials over phone or SMS.",
    },
    {
      scenarioId: "scholarship_scam",
      text: "Last chance! Pay Rs 1,499 registration fee at http://pm-scholarship-verify.xyz within 30 minutes to claim your Rs 45,000 scholarship.",
    },
    {
      scenarioId: "legit_family",
      text: "Reached home safely! Let's have dinner together at 8:30 PM.",
    },
  ];

  function formatCurrentTime() {
    const now = new Date();
    let hours = now.getHours();
    const mins = String(now.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, "0")}:${mins} ${ampm}`;
  }

  function hasCalibratedConfidence(data) {
    if (!data || !data.ml_signal) return false;
    const note = String(data.ml_signal.note || "").toLowerCase();
    if (note.includes("uncalibrated") || note.includes("not a calibrated")) {
      return false;
    }
    return data.ml_signal.calibrated === true && typeof data.ml_signal.score === "number";
  }

  function renderHighlightedText(doc, container, text, phrases) {
    container.textContent = "";
    const valid = Array.isArray(phrases) ? phrases.filter((p) => p && text.includes(p)) : [];
    if (valid.length === 0) {
      container.textContent = text;
      return;
    }
    const ranges = [];
    valid.forEach((phrase) => {
      let idx = text.indexOf(phrase);
      while (idx !== -1) {
        ranges.push({ start: idx, end: idx + phrase.length });
        idx = text.indexOf(phrase, idx + phrase.length);
      }
    });
    ranges.sort((a, b) => a.start - b.start || b.end - a.end);

    const merged = [];
    for (const r of ranges) {
      if (merged.length === 0 || r.start >= merged[merged.length - 1].end) {
        merged.push(r);
      }
    }

    let cursor = 0;
    for (const r of merged) {
      if (r.start > cursor) {
        container.appendChild(doc.createTextNode(text.slice(cursor, r.start)));
      }
      const mark = doc.createElement("mark");
      mark.className = "phrase-mark";
      mark.textContent = text.slice(r.start, r.end);
      container.appendChild(mark);
      cursor = r.end;
    }
    if (cursor < text.length) {
      container.appendChild(doc.createTextNode(text.slice(cursor)));
    }
  }

  function createWhatsAppSimulator(options = {}) {
    const doc = options.document || document;
    const fetchFn = options.fetchImpl || fetch;
    const requestTimeoutMs = options.requestTimeoutMs || 12000;
    const demoIntervalMs = options.demoIntervalMs || 3200;

    // Clone scenario state so resets & multiple instances are isolated
    const conversations = new Map();
    const analysisCache = new Map();
    let msgCounter = 1;

    function buildInitialConversation(scenario) {
      return {
        scenario,
        queueIndex: 0,
        messages: scenario.initialMessages.map((m) => ({
          id: `msg-${msgCounter++}`,
          direction: m.direction,
          time: m.time,
          text: m.text,
          analysisState: m.direction === "incoming" ? "pending" : "idle",
          analysisData: null,
          analysisError: null,
          detailsExpanded: false,
        })),
      };
    }

    PRELOADED_SCENARIOS.forEach((sc) => {
      conversations.set(sc.id, buildInitialConversation(sc));
    });

    let activeScenarioId = PRELOADED_SCENARIOS[1].id; // Default to Bank KYC suspension scam for immediate high-impact demo
    let activeFilter = "all";
    let searchQuery = "";

    // Live Demo controller state
    let liveDemoState = "idle"; // "idle" | "running" | "paused"
    let liveDemoStepIdx = 0;
    let liveDemoTimer = null;

    // DOM Elements
    const appShell = doc.getElementById("wa-simulator-app");
    const scenarioSelect = doc.getElementById("scenario-select");
    const chatListEl = doc.getElementById("chat-list");
    const searchInput = doc.getElementById("chat-search-input");
    const filterBtns = Array.from(doc.querySelectorAll(".wa-filter-pill"));
    const messagesViewport = doc.getElementById("messages-viewport");
    const messagesList = doc.getElementById("messages-list");
    const activeAvatar = doc.getElementById("active-contact-avatar");
    const activeName = doc.getElementById("active-contact-name");
    const activeScenarioTag = doc.getElementById("active-scenario-tag");
    const activeMeta = doc.getElementById("active-contact-meta");
    const mobileBackBtn = doc.getElementById("mobile-back-btn");

    const composerForm = doc.getElementById("composer-form");
    const composerInput = doc.getElementById("composer-input");
    const sendIncomingBtn = doc.getElementById("send-incoming-btn");

    const triggerIncomingBtn = doc.getElementById("trigger-incoming-btn");
    const resetChatBtn = doc.getElementById("reset-chat-btn");
    const liveStartBtn = doc.getElementById("live-demo-start-btn");
    const livePauseBtn = doc.getElementById("live-demo-pause-btn");
    const liveStopBtn = doc.getElementById("live-demo-stop-btn");
    const liveStatusEl = doc.getElementById("live-demo-status");
    const consentUrlhausEl = doc.getElementById("sim-consent-urlhaus");
    const consentGeminiEl = doc.getElementById("sim-consent-gemini");

    const healthPill = doc.getElementById("backend-health-pill");
    const healthText = doc.getElementById("backend-health-text");

    // Populate scenario dropdown
    if (scenarioSelect) {
      scenarioSelect.textContent = "";
      PRELOADED_SCENARIOS.forEach((sc) => {
        const opt = doc.createElement("option");
        opt.value = sc.id;
        opt.textContent = sc.scenarioTitle;
        scenarioSelect.appendChild(opt);
      });
      scenarioSelect.value = activeScenarioId;
    }

    async function checkBackendHealth() {
      if (!healthPill || !healthText) return;
      try {
        const resp = await fetchFn("/healthz", { method: "GET" });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const info = await resp.json();
        healthPill.classList.remove("offline");
        healthPill.classList.add("online");
        const extras = ["Rules + ML"];
        if (info.urlhaus_configured) extras.push("URLhaus");
        if (info.llm_configured) extras.push("Gemini");
        healthText.textContent = `PAUSE Engine Online (${extras.join(" + ")})`;
      } catch {
        healthPill.classList.remove("online");
        healthPill.classList.add("offline");
        healthText.textContent = "PAUSE Engine Offline";
      }
    }

    function renderChatList() {
      if (!chatListEl) return;
      chatListEl.textContent = "";
      const q = searchQuery.trim().toLowerCase();

      const matching = PRELOADED_SCENARIOS.filter((sc) => {
        if (activeFilter !== "all" && sc.kind !== activeFilter) return false;
        if (!q) return true;
        const conv = conversations.get(sc.id);
        const lastMsg = conv && conv.messages.length ? conv.messages[conv.messages.length - 1].text : "";
        return (
          sc.contactName.toLowerCase().includes(q) ||
          sc.scenarioTitle.toLowerCase().includes(q) ||
          sc.senderId.toLowerCase().includes(q) ||
          lastMsg.toLowerCase().includes(q)
        );
      });

      if (matching.length === 0) {
        const empty = doc.createElement("div");
        empty.className = "wa-empty-search";
        empty.textContent = "No conversations match your search.";
        chatListEl.appendChild(empty);
        return;
      }

      matching.forEach((sc) => {
        const conv = conversations.get(sc.id);
        const lastMsg = conv.messages[conv.messages.length - 1];

        const btn = doc.createElement("button");
        btn.type = "button";
        btn.className = `wa-chat-item${sc.id === activeScenarioId ? " active" : ""}`;
        btn.dataset.scenarioId = sc.id;
        btn.setAttribute("role", "listitem");

        const avatar = doc.createElement("div");
        avatar.className = "wa-avatar";
        avatar.style.backgroundColor = sc.avatarColor;
        avatar.textContent = sc.avatarInitials;

        const body = doc.createElement("div");
        body.className = "wa-chat-item-body";

        const top = doc.createElement("div");
        top.className = "wa-chat-item-top";
        const nameEl = doc.createElement("span");
        nameEl.className = "wa-chat-item-name";
        nameEl.textContent = sc.contactName;
        const timeEl = doc.createElement("span");
        timeEl.className = "wa-chat-item-time";
        timeEl.textContent = lastMsg ? lastMsg.time : "";
        top.appendChild(nameEl);
        top.appendChild(timeEl);

        const bottom = doc.createElement("div");
        bottom.className = "wa-chat-item-bottom";
        const previewEl = doc.createElement("span");
        previewEl.className = "wa-chat-item-preview";
        previewEl.textContent = lastMsg ? lastMsg.text : sc.scenarioTitle;

        const kindBadge = doc.createElement("span");
        kindBadge.className = `wa-chat-kind-dot ${sc.kind}`;
        kindBadge.textContent = sc.kind === "scam" ? "Scenario" : "Legit";

        bottom.appendChild(previewEl);
        bottom.appendChild(kindBadge);

        body.appendChild(top);
        body.appendChild(bottom);

        btn.appendChild(avatar);
        btn.appendChild(body);

        btn.addEventListener("click", () => {
          selectConversation(sc.id, { openMobileChat: true });
        });

        chatListEl.appendChild(btn);
      });
    }

    function buildInlineAlertNode(conv, msg, bubbleTextEl) {
      const slot = doc.createElement("div");
      slot.className = "pause-inline-slot";
      slot.dataset.msgId = msg.id;

      if (msg.analysisState === "idle") {
        if (msg.direction === "outgoing") {
          const checkBtn = doc.createElement("button");
          checkBtn.type = "button";
          checkBtn.className = "wa-manual-check-btn";
          checkBtn.textContent = "Check this message with PAUSE";
          checkBtn.addEventListener("click", () => {
            analyzeMessageObj(conv, msg, { forceRefresh: false });
          });
          slot.appendChild(checkBtn);
        }
        return slot;
      }

      if (msg.analysisState === "loading" || msg.analysisState === "pending") {
        const card = doc.createElement("div");
        card.className = "pause-inline-card state-loading";
        const spinner = doc.createElement("span");
        spinner.className = "pause-spinner";
        spinner.setAttribute("aria-hidden", "true");
        const label = doc.createElement("span");
        label.textContent = "PAUSE is analysing this message...";
        card.appendChild(spinner);
        card.appendChild(label);
        slot.appendChild(card);
        return slot;
      }

      if (msg.analysisState === "error") {
        const card = doc.createElement("div");
        card.className = "pause-inline-card state-error";

        const top = doc.createElement("div");
        top.className = "pause-card-top";
        const tag = doc.createElement("span");
        tag.className = "pause-brand-tag";
        tag.textContent = "|| PAUSE — Analysis Unavailable";
        top.appendChild(tag);

        const errP = doc.createElement("p");
        errP.className = "pause-card-summary";
        errP.textContent =
          msg.analysisError ||
          "Could not reach PAUSE backend. No verdict is shown when analysis cannot run.";

        const retryBtn = doc.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "pause-toggle-details-btn";
        retryBtn.textContent = "Retry analysis";
        retryBtn.addEventListener("click", () => {
          analyzeMessageObj(conv, msg, { forceRefresh: true });
        });

        card.appendChild(top);
        card.appendChild(errP);
        card.appendChild(retryBtn);
        slot.appendChild(card);
        return slot;
      }

      // Done state with real backend data
      const data = msg.analysisData;
      if (!data) return slot;

      const verdictKey = VERDICT_META[data.verdict] ? data.verdict : "not_sure";
      const meta = VERDICT_META[verdictKey];

      if (bubbleTextEl && verdictKey !== "looks_ok") {
        renderHighlightedText(doc, bubbleTextEl, msg.text, data.evidence_phrases || []);
      }

      const card = doc.createElement("div");
      card.className = `pause-inline-card verdict-${verdictKey}`;

      const top = doc.createElement("div");
      top.className = "pause-card-top";

      const badges = doc.createElement("div");
      badges.className = "pause-card-badges";

      const brandTag = doc.createElement("span");
      brandTag.className = "pause-brand-tag";
      brandTag.textContent = "|| PAUSE";

      const vPill = doc.createElement("span");
      vPill.className = "pause-verdict-pill";
      vPill.textContent = meta.label;

      const rPill = doc.createElement("span");
      rPill.className = "pause-risk-pill";
      rPill.textContent = meta.risk;

      badges.appendChild(brandTag);
      badges.appendChild(vPill);
      badges.appendChild(rPill);

      // Show numeric confidence ONLY if backend explicitly provides a calibrated value
      if (hasCalibratedConfidence(data)) {
        const cPill = doc.createElement("span");
        cPill.className = "pause-risk-pill";
        cPill.textContent = `Calibrated confidence: ${Math.round(data.ml_signal.score * 100)}%`;
        badges.appendChild(cPill);
      }

      const modeEl = doc.createElement("span");
      modeEl.className = "pause-mode-meta";
      modeEl.textContent = data.analysis_mode ? `Engine: ${data.analysis_mode}` : "";

      top.appendChild(badges);
      top.appendChild(modeEl);
      card.appendChild(top);

      const headline = doc.createElement("p");
      headline.className = "pause-card-headline";
      headline.textContent = data.headline || meta.label;
      card.appendChild(headline);

      const isCompactLooksOk = verdictKey === "looks_ok" && !msg.detailsExpanded;
      if (isCompactLooksOk) {
        const toggleBtn = doc.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "pause-toggle-details-btn";
        toggleBtn.textContent = "Show analysis details";
        toggleBtn.addEventListener("click", () => {
          msg.detailsExpanded = true;
          renderActiveConversation({ scrollToBottom: false });
        });
        card.appendChild(toggleBtn);
        slot.appendChild(card);
        return slot;
      }

      const summary = doc.createElement("p");
      summary.className = "pause-card-summary";
      summary.textContent = data.summary || "";
      card.appendChild(summary);

      if (data.what_this_does_not_prove) {
        const dnp = doc.createElement("p");
        dnp.className = "pause-mini-tactic-exp";
        dnp.style.marginBottom = "6px";
        dnp.textContent = data.what_this_does_not_prove;
        card.appendChild(dnp);
      }

      // Suspicious phrases
      if (Array.isArray(data.evidence_phrases) && data.evidence_phrases.length > 0) {
        const pBlock = doc.createElement("div");
        pBlock.className = "pause-section-block";
        const pTitle = doc.createElement("div");
        pTitle.className = "pause-section-title";
        pTitle.textContent = "Suspicious phrases";
        const chips = doc.createElement("div");
        chips.className = "pause-phrase-chips";
        data.evidence_phrases.forEach((phrase) => {
          const chip = doc.createElement("span");
          chip.className = "pause-phrase-chip";
          chip.textContent = `"${phrase}"`;
          chips.appendChild(chip);
        });
        pBlock.appendChild(pTitle);
        pBlock.appendChild(chips);
        card.appendChild(pBlock);
      }

      // Manipulation tactics
      if (Array.isArray(data.tactics) && data.tactics.length > 0) {
        const tBlock = doc.createElement("div");
        tBlock.className = "pause-section-block";
        const tTitle = doc.createElement("div");
        tTitle.className = "pause-section-title";
        tTitle.textContent = "Manipulation tactics detected";
        const list = doc.createElement("div");
        list.className = "pause-mini-tactics";

        data.tactics.forEach((t) => {
          const item = doc.createElement("div");
          item.className = "pause-mini-tactic";
          const head = doc.createElement("div");
          head.className = "pause-mini-tactic-head";
          const name = doc.createElement("span");
          name.textContent = t.label;
          const sev = doc.createElement("span");
          sev.className = "pause-risk-pill";
          sev.textContent = `${t.severity} severity`;
          head.appendChild(name);
          head.appendChild(sev);

          const exp = doc.createElement("p");
          exp.className = "pause-mini-tactic-exp";
          exp.textContent = t.explanation;

          item.appendChild(head);
          item.appendChild(exp);
          list.appendChild(item);
        });

        tBlock.appendChild(tTitle);
        tBlock.appendChild(list);
        card.appendChild(tBlock);
      }

      // URLhaus Threat Intelligence
      if (Array.isArray(data.url_intelligence) && data.url_intelligence.length > 0) {
        const uBlock = doc.createElement("div");
        uBlock.className = "pause-section-block";
        const uTitle = doc.createElement("div");
        uTitle.className = "pause-section-title";
        uTitle.textContent = "Threat Intelligence (URLhaus)";

        data.url_intelligence.forEach((u) => {
          const box = doc.createElement("div");
          box.className = u.match_status === "match_found" ? "pause-urlhaus-item match" : "pause-urlhaus-item";

          const head = doc.createElement("div");
          head.className = "pause-urlhaus-head";
          const statusLabel = doc.createElement("span");
          statusLabel.textContent =
            u.match_status === "match_found"
              ? "URLhaus: KNOWN MALWARE URL"
              : u.match_status === "not_found"
                ? "URLhaus: Not listed in database"
                : "URLhaus: Lookup unavailable";
          const src = doc.createElement("span");
          src.textContent = u.source || "URLhaus";
          head.appendChild(statusLabel);
          head.appendChild(src);

          const urlEl = doc.createElement("div");
          urlEl.className = "pause-urlhaus-url";
          urlEl.textContent = u.url;

          const msgEl = doc.createElement("p");
          msgEl.className = "pause-urlhaus-msg";
          // Unknown URLs must NEVER be described as safe
          if (u.match_status === "not_found") {
            msgEl.textContent = `${u.message || "URL not found in URLhaus database."} Unknown links can still be phishing sites—verify before opening.`;
          } else {
            const details = [u.message];
            if (u.threat_type) details.push(`Threat: ${u.threat_type}`);
            if (u.url_status) details.push(`Status: ${u.url_status}`);
            msgEl.textContent = details.filter(Boolean).join(" · ");
          }

          box.appendChild(head);
          box.appendChild(urlEl);
          box.appendChild(msgEl);
          uBlock.appendChild(box);
        });

        card.appendChild(uBlock);
      }

      // Recommended safe action
      if (data.safe_action) {
        const safeBox = doc.createElement("div");
        safeBox.className = "pause-safe-box";
        const sTitle = doc.createElement("div");
        sTitle.className = "pause-safe-title";
        sTitle.textContent = `Recommended safe action: ${data.safe_action.headline}`;
        safeBox.appendChild(sTitle);

        if (Array.isArray(data.safe_action.steps) && data.safe_action.steps.length > 0) {
          const ul = doc.createElement("ul");
          ul.className = "pause-safe-steps";
          data.safe_action.steps.forEach((st) => {
            const li = doc.createElement("li");
            li.textContent = st;
            ul.appendChild(li);
          });
          safeBox.appendChild(ul);
        }
        card.appendChild(safeBox);
      }

      if (verdictKey === "looks_ok" && msg.detailsExpanded) {
        const hideBtn = doc.createElement("button");
        hideBtn.type = "button";
        hideBtn.className = "pause-toggle-details-btn";
        hideBtn.textContent = "Hide details";
        hideBtn.addEventListener("click", () => {
          msg.detailsExpanded = false;
          renderActiveConversation({ scrollToBottom: false });
        });
        card.appendChild(hideBtn);
      }

      slot.appendChild(card);
      return slot;
    }

    function renderActiveConversation(opts = { scrollToBottom: true }) {
      const conv = conversations.get(activeScenarioId);
      if (!conv || !messagesList) return;
      const sc = conv.scenario;

      if (activeAvatar) {
        activeAvatar.style.backgroundColor = sc.avatarColor;
        activeAvatar.textContent = sc.avatarInitials;
      }
      if (activeName) activeName.textContent = sc.contactName;
      if (activeScenarioTag) activeScenarioTag.textContent = sc.scenarioTitle;
      if (activeMeta) activeMeta.textContent = sc.contactMeta;
      if (scenarioSelect && scenarioSelect.value !== sc.id) {
        scenarioSelect.value = sc.id;
      }

      messagesList.textContent = "";
      conv.messages.forEach((msg) => {
        const row = doc.createElement("div");
        row.className = `wa-msg-row ${msg.direction}`;
        row.dataset.msgId = msg.id;

        const bubble = doc.createElement("div");
        bubble.className = "wa-bubble";

        if (msg.direction === "incoming") {
          const senderEl = doc.createElement("div");
          senderEl.className = "wa-bubble-sender";
          senderEl.textContent = sc.contactName;
          bubble.appendChild(senderEl);
        }

        const textEl = doc.createElement("div");
        textEl.className = "wa-bubble-text";
        textEl.textContent = msg.text;
        bubble.appendChild(textEl);

        const footer = doc.createElement("div");
        footer.className = "wa-bubble-footer";
        const timeEl = doc.createElement("span");
        timeEl.textContent = msg.time;
        footer.appendChild(timeEl);

        if (msg.direction === "outgoing") {
          const ticks = doc.createElement("span");
          ticks.className = "wa-read-ticks";
          ticks.setAttribute("aria-label", "Read");
          ticks.textContent = "✓✓";
          footer.appendChild(ticks);
        }

        bubble.appendChild(footer);
        row.appendChild(bubble);

        const alertNode = buildInlineAlertNode(conv, msg, textEl);
        row.appendChild(alertNode);

        messagesList.appendChild(row);
      });

      if (opts.scrollToBottom && messagesViewport) {
        messagesViewport.scrollTop = messagesViewport.scrollHeight;
      }
    }

    async function analyzeMessageObj(conv, msg, { forceRefresh = false } = {}) {
      const allowUrlhaus = Boolean(consentUrlhausEl && consentUrlhausEl.checked);
      const allowGemini = Boolean(consentGeminiEl && consentGeminiEl.checked);
      const cacheKey = `${conv.scenario.senderId}::${allowUrlhaus ? 1 : 0}::${allowGemini ? 1 : 0}::${msg.text}`;
      if (!forceRefresh && analysisCache.has(cacheKey)) {
        msg.analysisState = "done";
        msg.analysisData = analysisCache.get(cacheKey);
        msg.analysisError = null;
        if (conv.scenario.id === activeScenarioId) {
          renderActiveConversation({ scrollToBottom: false });
        }
        return msg.analysisData;
      }

      msg.analysisState = "loading";
      msg.analysisError = null;
      if (conv.scenario.id === activeScenarioId) {
        renderActiveConversation({ scrollToBottom: false });
      }

      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timeoutId = controller
        ? setTimeout(() => {
            controller.abort();
          }, requestTimeoutMs)
        : null;

      try {
        const fetchOpts = {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: msg.text,
            channel: "whatsapp",
            sender: conv.scenario.senderId,
            allow_url_reputation: allowUrlhaus,
            allow_external_ai: allowGemini,
          }),
        };
        if (controller) {
          fetchOpts.signal = controller.signal;
        }
        const resp = await fetchFn("/api/analyze", fetchOpts);
        if (!resp.ok) {
          const errPayload = await resp.json().catch(() => ({}));
          throw new Error(errPayload.detail || `Backend returned HTTP ${resp.status}.`);
        }
        const data = await resp.json();
        analysisCache.set(cacheKey, data);
        msg.analysisState = "done";
        msg.analysisData = data;
        msg.analysisError = null;
      } catch (err) {
        msg.analysisState = "error";
        msg.analysisData = null;
        if (err && err.name === "AbortError") {
          msg.analysisError = "Analysis request timed out. Please check your connection and retry.";
        } else {
          msg.analysisError =
            (err && err.message) || "Could not reach PAUSE backend. No verdict was generated.";
        }
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }

      if (conv.scenario.id === activeScenarioId) {
        renderActiveConversation({ scrollToBottom: true });
      }
      return msg.analysisData;
    }

    async function analyzePendingInConversation(conv, { forceRefresh = false } = {}) {
      const targets = conv.messages.filter(
        (m) => m.direction === "incoming" && (forceRefresh || m.analysisState === "pending")
      );
      for (const msg of targets) {
        await analyzeMessageObj(conv, msg, { forceRefresh });
      }
    }

    async function selectConversation(scenarioId, { openMobileChat = false } = {}) {
      if (!conversations.has(scenarioId)) return;
      activeScenarioId = scenarioId;
      if (openMobileChat && appShell) {
        appShell.dataset.mobileView = "chat";
      }
      renderChatList();
      renderActiveConversation({ scrollToBottom: true });
      const conv = conversations.get(scenarioId);
      await analyzePendingInConversation(conv);
    }

    async function appendMessage(scenarioId, direction, text) {
      const cleaned = String(text || "").trim();
      if (!cleaned) return null;
      const conv = conversations.get(scenarioId);
      if (!conv) return null;

      const msg = {
        id: `msg-${msgCounter++}`,
        direction,
        time: formatCurrentTime(),
        text: cleaned,
        analysisState: direction === "incoming" ? "loading" : "idle",
        analysisData: null,
        analysisError: null,
        detailsExpanded: false,
      };
      conv.messages.push(msg);

      renderChatList();
      if (scenarioId === activeScenarioId) {
        renderActiveConversation({ scrollToBottom: true });
      }

      if (direction === "incoming") {
        await analyzeMessageObj(conv, msg, { forceRefresh: false });
      }
      return msg;
    }

    async function triggerNextScenarioIncoming() {
      const conv = conversations.get(activeScenarioId);
      if (!conv) return null;
      const queue = conv.scenario.queuedIncoming || [];
      const nextText =
        queue.length > 0
          ? queue[conv.queueIndex % queue.length]
          : conv.scenario.initialMessages[conv.scenario.initialMessages.length - 1].text;
      conv.queueIndex += 1;
      if (appShell) appShell.dataset.mobileView = "chat";
      return appendMessage(activeScenarioId, "incoming", nextText);
    }

    async function resetActiveConversation() {
      const conv = conversations.get(activeScenarioId);
      if (!conv) return;
      // Clear cached entries for this scenario so Reset genuinely re-runs live backend analysis
      for (const key of Array.from(analysisCache.keys())) {
        if (key.startsWith(`${conv.scenario.senderId}::`)) {
          analysisCache.delete(key);
        }
      }
      conversations.set(activeScenarioId, buildInitialConversation(conv.scenario));
      renderChatList();
      renderActiveConversation({ scrollToBottom: true });
      await analyzePendingInConversation(conversations.get(activeScenarioId), { forceRefresh: true });
    }

    // Live Demonstration Controller
    function updateLiveDemoUI() {
      if (!liveStartBtn || !livePauseBtn || !liveStopBtn || !liveStatusEl) return;
      if (liveDemoState === "idle") {
        liveStartBtn.classList.remove("hidden");
        livePauseBtn.classList.add("hidden");
        liveStopBtn.classList.add("hidden");
        liveStatusEl.classList.add("hidden");
        liveStatusEl.classList.remove("paused");
        liveStatusEl.textContent = "";
      } else if (liveDemoState === "running") {
        liveStartBtn.classList.add("hidden");
        livePauseBtn.classList.remove("hidden");
        livePauseBtn.textContent = "Pause Demo";
        liveStopBtn.classList.remove("hidden");
        liveStatusEl.classList.remove("hidden", "paused");
        liveStatusEl.textContent = `Live Demo: Step ${Math.min(
          liveDemoStepIdx + 1,
          LIVE_DEMO_SEQUENCE.length
        )} of ${LIVE_DEMO_SEQUENCE.length}`;
      } else if (liveDemoState === "paused") {
        liveStartBtn.classList.add("hidden");
        livePauseBtn.classList.remove("hidden");
        livePauseBtn.textContent = "Resume Demo";
        liveStopBtn.classList.remove("hidden");
        liveStatusEl.classList.remove("hidden");
        liveStatusEl.classList.add("paused");
        liveStatusEl.textContent = `Live Demo Paused (${liveDemoStepIdx} / ${LIVE_DEMO_SEQUENCE.length})`;
      }
    }

    async function runNextLiveDemoStep() {
      if (liveDemoState !== "running") return;
      if (liveDemoStepIdx >= LIVE_DEMO_SEQUENCE.length) {
        stopLiveDemo("Live Demo completed.");
        return;
      }

      updateLiveDemoUI();
      const step = LIVE_DEMO_SEQUENCE[liveDemoStepIdx];
      liveDemoStepIdx += 1;

      if (appShell) appShell.dataset.mobileView = "chat";
      await selectConversation(step.scenarioId, { openMobileChat: true });
      if (liveDemoState !== "running") return;

      await appendMessage(step.scenarioId, "incoming", step.text);
      if (liveDemoState !== "running") return;

      if (liveDemoStepIdx >= LIVE_DEMO_SEQUENCE.length) {
        stopLiveDemo("Live Demo completed.");
        return;
      }

      liveDemoTimer = setTimeout(() => {
        runNextLiveDemoStep();
      }, demoIntervalMs);
    }

    function startLiveDemo() {
      if (liveDemoTimer) clearTimeout(liveDemoTimer);
      liveDemoStepIdx = 0;
      liveDemoState = "running";
      updateLiveDemoUI();
      return runNextLiveDemoStep();
    }

    function togglePauseLiveDemo() {
      if (liveDemoState === "running") {
        if (liveDemoTimer) clearTimeout(liveDemoTimer);
        liveDemoTimer = null;
        liveDemoState = "paused";
        updateLiveDemoUI();
      } else if (liveDemoState === "paused") {
        liveDemoState = "running";
        updateLiveDemoUI();
        runNextLiveDemoStep();
      }
    }

    function stopLiveDemo(finalMessage) {
      if (liveDemoTimer) clearTimeout(liveDemoTimer);
      liveDemoTimer = null;
      liveDemoState = "idle";
      updateLiveDemoUI();
      if (finalMessage && liveStatusEl) {
        liveStatusEl.textContent = finalMessage;
        liveStatusEl.classList.remove("hidden", "paused");
      }
    }

    // Wire up UI event listeners
    if (scenarioSelect) {
      scenarioSelect.addEventListener("change", () => {
        selectConversation(scenarioSelect.value, { openMobileChat: true });
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        searchQuery = searchInput.value;
        renderChatList();
      });
    }

    filterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeFilter = btn.dataset.filter || "all";
        filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
        renderChatList();
      });
    });

    if (mobileBackBtn && appShell) {
      mobileBackBtn.addEventListener("click", () => {
        appShell.dataset.mobileView = "list";
      });
    }

    if (composerForm && composerInput) {
      composerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const val = composerInput.value.trim();
        if (!val) return;
        composerInput.value = "";
        await appendMessage(activeScenarioId, "outgoing", val);
      });
    }

    if (sendIncomingBtn && composerInput) {
      sendIncomingBtn.addEventListener("click", async () => {
        const val = composerInput.value.trim();
        if (!val) {
          composerInput.focus();
          return;
        }
        composerInput.value = "";
        await appendMessage(activeScenarioId, "incoming", val);
      });
    }

    if (triggerIncomingBtn) {
      triggerIncomingBtn.addEventListener("click", () => {
        triggerNextScenarioIncoming();
      });
    }

    if (resetChatBtn) {
      resetChatBtn.addEventListener("click", () => {
        resetActiveConversation();
      });
    }

    if (liveStartBtn) {
      liveStartBtn.addEventListener("click", () => {
        startLiveDemo();
      });
    }

    if (livePauseBtn) {
      livePauseBtn.addEventListener("click", () => {
        togglePauseLiveDemo();
      });
    }

    if (liveStopBtn) {
      liveStopBtn.addEventListener("click", () => {
        stopLiveDemo();
      });
    }

    // Initial render & startup checks
    renderChatList();
    renderActiveConversation({ scrollToBottom: true });
    const readyPromise = Promise.all([
      checkBackendHealth(),
      analyzePendingInConversation(conversations.get(activeScenarioId)),
    ]);

    return {
      readyPromise,
      selectConversation,
      appendMessage,
      triggerNextScenarioIncoming,
      resetActiveConversation,
      startLiveDemo,
      togglePauseLiveDemo,
      stopLiveDemo,
      getActiveScenarioId: () => activeScenarioId,
      getLiveDemoState: () => liveDemoState,
      getConversation: (id) => conversations.get(id),
    };
  }

  return {
    PRELOADED_SCENARIOS,
    LIVE_DEMO_SEQUENCE,
    VERDICT_META,
    hasCalibratedConfidence,
    createWhatsAppSimulator,
  };
});
