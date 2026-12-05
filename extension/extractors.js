/**
 * PAUSE — Pure, testable message extraction and sanitization helpers.
 *
 * IMPORTANT MAINTENANCE NOTE:
 * Gmail (mail.google.com) and WhatsApp Web (web.whatsapp.com) update their
 * internal DOM class names and attributes periodically. Both extractors use
 * layered strategies (semantic roles/ARIA -> data attributes -> known classes
 * -> safe heuristics) so minor UI changes degrade gracefully, though selectors
 * may still require occasional maintenance.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseExtractors = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_MAX_LENGTH = 4000;
  const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
  const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const PAUSE_HOST_ID = "pause-extension-shadow-host";

  function sanitizeText(text) {
    if (typeof text !== "string") return "";
    return text
      .replace(CONTROL_CHARS_RE, " ")
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t\f\v]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function truncateText(text, maxLength = DEFAULT_MAX_LENGTH) {
    const clean = sanitizeText(text);
    if (!clean) return "";
    const limit = Number.isFinite(maxLength) && maxLength > 0 ? Math.floor(maxLength) : DEFAULT_MAX_LENGTH;
    if (clean.length <= limit) return clean;
    return clean.slice(0, limit).trim();
  }

  function hashString(input) {
    let h = 2166136261;
    for (let i = 0; i < input.length; i += 1) {
      h ^= input.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function isElementVisible(el) {
    try {
      if (!el || el.nodeType !== 1) return false;
      const tag = (el.tagName || "").toUpperCase();
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "SVG") {
        return false;
      }
      if (el.id === PAUSE_HOST_ID) return false;
      if (el.hasAttribute && el.hasAttribute("hidden")) return false;
      if (el.getAttribute && el.getAttribute("aria-hidden") === "true") return false;

      if (el.style) {
        if (el.style.display === "none" || el.style.visibility === "hidden" || el.style.opacity === "0") {
          return false;
        }
      }

      const win = el.ownerDocument && el.ownerDocument.defaultView;
      if (win && typeof win.getComputedStyle === "function") {
        const cs = win.getComputedStyle(el);
        if (cs) {
          if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") {
            return false;
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function collectVisibleChunks(node, chunks, seenSet, skipSelector) {
    if (!node) return;
    if (node.nodeType === 3) {
      const val = sanitizeText(node.nodeValue || "");
      if (val) {
        if (chunks.length === 0 || chunks[chunks.length - 1] !== val) {
          if (!seenSet.has(val) || val.length < 4) {
            chunks.push(val);
            if (val.length >= 4) seenSet.add(val);
          }
        }
      }
      return;
    }
    if (node.nodeType !== 1) return;
    if (!isElementVisible(node)) return;
    if (skipSelector && typeof node.matches === "function" && node.matches(skipSelector)) {
      return;
    }

    const tag = (node.tagName || "").toUpperCase();
    const isBlock = tag === "P" || tag === "DIV" || tag === "LI" || tag === "BR" || tag === "TR" || tag === "H1" || tag === "H2" || tag === "H3";
    const beforeLen = chunks.length;

    const children = node.childNodes || [];
    for (let i = 0; i < children.length; i += 1) {
      collectVisibleChunks(children[i], chunks, seenSet, skipSelector);
    }

    if (tag === "BR" || (isBlock && chunks.length > beforeLen)) {
      if (chunks.length > 0 && chunks[chunks.length - 1] !== "\n") {
        chunks.push("\n");
      }
    }
  }

  function getVisibleText(rootEl, skipSelector) {
    try {
      if (!rootEl || !isElementVisible(rootEl)) return "";
      const chunks = [];
      const seen = new Set();
      collectVisibleChunks(rootEl, chunks, seen, skipSelector);
      const joined = chunks
        .join(" ")
        .replace(/ *\n */g, "\n");
      return sanitizeText(joined);
    } catch {
      return "";
    }
  }

  function getSelectedText(win) {
    try {
      const targetWin = win || (typeof window !== "undefined" ? window : null);
      if (!targetWin || typeof targetWin.getSelection !== "function") return "";
      const sel = targetWin.getSelection();
      if (!sel) return "";
      const raw = typeof sel.toString === "function" ? sel.toString() : "";
      return truncateText(raw, DEFAULT_MAX_LENGTH);
    } catch {
      return "";
    }
  }

  function findFirstVisible(root, selectors) {
    for (let i = 0; i < selectors.length; i += 1) {
      const list = root.querySelectorAll(selectors[i]);
      for (let j = 0; j < list.length; j += 1) {
        if (isElementVisible(list[j])) return list[j];
      }
    }
    return null;
  }

  function findLastVisible(root, selectors) {
    for (let i = 0; i < selectors.length; i += 1) {
      const list = root.querySelectorAll(selectors[i]);
      for (let j = list.length - 1; j >= 0; j -= 1) {
        if (isElementVisible(list[j])) return list[j];
      }
    }
    return null;
  }

  function extractEmailAddress(str) {
    if (!str) return null;
    const m = String(str).match(EMAIL_RE);
    return m ? m[0].toLowerCase() : null;
  }

  function findActiveGmailMessagePane(doc) {
    const main = doc.querySelector('[role="main"]') || doc.body;
    if (!main) return null;

    // Strategy 1 & 2: Explicit message-id / listitem email containers (last expanded = currently open email)
    const msgContainers = main.querySelectorAll('[data-message-id], [data-legacy-message-id], [role="listitem"]');
    const visibleContainers = [];
    for (let i = 0; i < msgContainers.length; i += 1) {
      const el = msgContainers[i];
      if (!isElementVisible(el)) continue;
      if (el.getAttribute("aria-expanded") === "false") continue;
      // Avoid matching inbox row items
      if (el.closest('[role="grid"]')) continue;
      visibleContainers.push(el);
    }
    if (visibleContainers.length > 0) {
      return visibleContainers[visibleContainers.length - 1];
    }

    // Strategy 3: Thread or article view
    const article = findLastVisible(main, ['[role="article"]', '.adn.ads', '.gs']);
    if (article && !article.closest('[role="grid"]')) {
      return article;
    }

    return null;
  }

  function extractGmailSubject(doc) {
    const main = doc.querySelector('[role="main"]') || doc.body;
    if (!main) return "";

    const subjectSelectors = [
      '[data-thread-perm-id] h2',
      'h2[data-legacy-thread-id]',
      '[data-subject]',
      'h2.hP',
      '.ha h2',
      '[role="heading"][aria-level="2"]',
    ];
    for (let i = 0; i < subjectSelectors.length; i += 1) {
      const candidates = main.querySelectorAll(subjectSelectors[i]);
      for (let j = 0; j < candidates.length; j += 1) {
        const el = candidates[j];
        if (!isElementVisible(el) || el.closest('[role="grid"]')) continue;
        const txt = getVisibleText(el);
        if (txt) return txt;
      }
    }
    return "";
  }

  function extractGmailSender(pane, doc) {
    const searchRoot = pane || doc.querySelector('[role="main"]') || doc.body;
    if (!searchRoot) return null;

    const senderSelectors = [
      '[email]',
      '[data-hovercard-id*="@"]',
      'a[href^="mailto:"]',
      '.gD',
      '[data-testid="sender-email"]',
    ];

    for (let i = 0; i < senderSelectors.length; i += 1) {
      const nodes = searchRoot.querySelectorAll(senderSelectors[i]);
      for (let j = 0; j < nodes.length; j += 1) {
        const el = nodes[j];
        if (!isElementVisible(el)) continue;
        // Ignore quoted history or recipient lists (To/CC/BCC)
        if (el.closest(".gmail_quote, blockquote, [data-tooltip*='Recipients']")) continue;
        const attrVal =
          el.getAttribute("email") ||
          el.getAttribute("data-hovercard-id") ||
          (el.getAttribute("href") || "").replace(/^mailto:/i, "") ||
          el.textContent;
        const email = extractEmailAddress(attrVal);
        if (email) return email;
      }
    }
    return null;
  }

  function extractGmailBody(pane, doc) {
    const main = doc.querySelector('[role="main"]') || doc.body;
    const searchRoot = pane || main;
    if (!searchRoot) return "";

    // Skip quoted replies, attachments, and PAUSE UI
    const skipSelector = [
      ".gmail_quote",
      "blockquote",
      ".aZo",
      ".aQH",
      "[data-attachment-id]",
      '[aria-label*="Attachment" i]',
      `#${PAUSE_HOST_ID}`,
    ].join(", ");

    // Layered body selectors: semantic -> data attributes -> Gmail classes
    const bodySelectors = [
      '[data-message-body]',
      '[role="region"][aria-label*="message" i]',
      'div.a3s.aiL',
      'div.a3s',
      'div.ii.gt',
      '[data-testid="email-body"]',
    ];

    const bodyEl = findFirstVisible(searchRoot, bodySelectors);
    if (bodyEl) {
      const text = getVisibleText(bodyEl, skipSelector);
      if (text) return text;
    }

    // Strategy 5: Largest visible text block heuristic inside the open message pane ONLY
    if (pane) {
      const blocks = pane.querySelectorAll("div, section, article, p");
      let bestText = "";
      for (let i = 0; i < blocks.length; i += 1) {
        const blk = blocks[i];
        if (!isElementVisible(blk)) continue;
        if (blk.matches(skipSelector) || blk.closest(skipSelector)) continue;
        if (blk.closest('[role="grid"], nav, header')) continue;
        const candidate = getVisibleText(blk, skipSelector);
        if (candidate.length > bestText.length && candidate.length <= 20000) {
          bestText = candidate;
        }
      }
      if (bestText) return bestText;
    }

    return "";
  }

  function isGmailInboxListOnly(doc, pane, subject) {
    if (pane || subject) return false;
    const grid = doc.querySelector('[role="main"] [role="grid"], [role="main"] table.F.cf.zt');
    return Boolean(grid);
  }

  function extractGmail(doc) {
    try {
      if (!doc || !doc.body) return null;
      const pane = findActiveGmailMessagePane(doc);
      const subject = extractGmailSubject(doc);
      if (isGmailInboxListOnly(doc, pane, subject)) {
        return null;
      }

      const body = extractGmailBody(pane, doc);
      if (!body && !subject) return null;
      // Require either a clear body or an open pane with subject (avoid inbox/settings titles)
      if (!body && !pane) return null;

      const sender = extractGmailSender(pane, doc);
      const parts = [];
      if (subject) parts.push(`Subject: ${subject}`);
      if (body) parts.push(body);
      const combined = truncateText(parts.join("\n\n"), DEFAULT_MAX_LENGTH);
      if (!combined) return null;

      const msgIdAttr = pane ? (pane.getAttribute("data-message-id") || pane.getAttribute("data-legacy-message-id") || "") : "";
      const messageKey = msgIdAttr
        ? `id:${hashString(msgIdAttr)}`
        : `fp:${hashString(`${subject}|${sender || ""}|${combined.length}|${combined.slice(0, 32)}`)}`;

      return {
        subject: truncateText(subject, 300),
        sender: sender || null,
        body: truncateText(body, DEFAULT_MAX_LENGTH),
        text: combined,
        messageKey,
      };
    } catch {
      return null;
    }
  }

  function findWhatsAppBubbleAncestor(element) {
    if (!element || element.nodeType !== 1) return null;
    if (element.closest(`#${PAUSE_HOST_ID}`)) return null;
    // Ignore sidebar/chat-list, conversation header, and message composer
    if (
      element.closest(
        '#pane-side, [data-testid="chat-list"], [aria-label*="Chat list" i], header, [data-testid="conversation-header"], footer, [data-testid="compose-box"], [contenteditable="true"]'
      )
    ) {
      return null;
    }

    // Layered bubble selectors: semantic/data-testid -> data-pre-plain-text -> data-id -> legacy classes
    const bubbleSelectors = [
      '[data-testid="msg-container"]',
      '[data-pre-plain-text]',
      '.message-in, .message-out',
      '[role="row"] [data-id]',
    ];

    for (let i = 0; i < bubbleSelectors.length; i += 1) {
      const found = element.closest(bubbleSelectors[i]);
      if (found && isElementVisible(found)) {
        // Ensure we didn't somehow match the outer chat panel
        if (
          found.matches('[data-testid="conversation-panel-messages"], #main') ||
          found.querySelectorAll('[data-testid="msg-container"], .message-in, .message-out').length > 1
        ) {
          continue;
        }
        // If we matched [data-pre-plain-text], climb one step if wrapped directly by msg-container
        const container = found.closest('[data-testid="msg-container"]');
        return container && isElementVisible(container) ? container : found;
      }
    }
    return null;
  }

  function extractWhatsAppBubble(element) {
    try {
      const bubble = findWhatsAppBubbleAncestor(element);
      if (!bubble) return null;

      // Never include metadata, timestamps, author/contact headers, or status icons
      const skipSelector = [
        '[data-testid="msg-meta"]',
        '[data-testid="msg-time"]',
        '[data-testid="msg-author"]',
        '[data-testid="author"]',
        '[data-testid="forwarded-label"]',
        '[data-testid="status-check"]',
        '[data-testid="status-dblcheck"]',
        `#${PAUSE_HOST_ID}`,
      ].join(", ");

      // Layered text-node selectors inside a single bubble
      const textSelectors = [
        '[data-testid="msg-text"]',
        '.selectable-text.copyable-text',
        '.copyable-text .selectable-text',
        'span.selectable-text',
      ];

      let extracted = "";
      for (let i = 0; i < textSelectors.length; i += 1) {
        const nodes = bubble.querySelectorAll(textSelectors[i]);
        const pieces = [];
        const seen = new Set();
        for (let j = 0; j < nodes.length; j += 1) {
          const n = nodes[j];
          if (!isElementVisible(n)) continue;
          if (n.closest(skipSelector)) continue;
          const t = getVisibleText(n, skipSelector);
          if (t && !seen.has(t)) {
            seen.add(t);
            pieces.push(t);
          }
        }
        if (pieces.length > 0) {
          extracted = pieces.join("\n");
          break;
        }
      }

      if (!extracted) {
        // Fallback: visible text inside bubble excluding metadata/author elements
        extracted = getVisibleText(bubble, skipSelector);
      }

      const finalText = truncateText(extracted, DEFAULT_MAX_LENGTH);
      if (!finalText) return null;
      return { text: finalText };
    } catch {
      return null;
    }
  }

  return {
    DEFAULT_MAX_LENGTH,
    PAUSE_HOST_ID,
    sanitizeText,
    truncateText,
    isElementVisible,
    getVisibleText,
    getSelectedText,
    extractGmail,
    extractWhatsAppBubble,
    findWhatsAppBubbleAncestor,
  };
});
