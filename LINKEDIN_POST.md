# Hackathon Announcement — PAUSE

**"Scammers don't beat your phone. They beat your calm."**

Scams in India have evolved far beyond obvious typos—from "digital arrest" video calls and fake Mumbai Police/CBI notices to polite AnyDesk support traps and urgent WhatsApp KYC links.

For the **Fraud Shield — Fighting AI-Powered Scams** challenge, I built **PAUSE**:
- **Spot it. Stop it. Before it costs anything.**

### What makes PAUSE practical:
1. **3-Layer Hybrid Risk Engine**: Combines 14 manipulation-tactic rules (distinguishing real OTP requests from legitimate `"NEVER share this OTP"` bank warnings), 4 trained scikit-learn TF-IDF + Logistic Regression classifiers (`sms`, `category`, `conversation`, `hinglish_call`), and an optional Gemini explanation layer that strictly verifies every quoted phrase is an exact substring of the input.
2. **Chrome Extension (Manifest V3)**: Highlight any suspicious text on **WhatsApp Web** or any website → right-click → **Check with PAUSE**. Zero automatic inbox scraping—only checks what you explicitly select.
3. **Rescue Flow for Victims**: Clear immediate steps for 6 incident types, India's **1930** cybercrime helpline, `cybercrime.gov.in`, Sanchar Saathi **Chakshu**, a one-tap **Ask someone you trust on WhatsApp** link, and a 100% browser-only complaint summary generator.

Built with Python 3.12, FastAPI, Scikit-Learn, Vanilla JS, and Chrome Manifest V3.

#FraudShield #CyberSecurity #ScamPrevention #MachineLearning #ChromeExtension #FastAPI #IndiaTech
