package com.pause.scamshield

import com.pause.scamshield.data.ApiCallOutcome
import com.pause.scamshield.data.PauseApiClient
import com.pause.scamshield.data.ShareTextExtractor
import com.pause.scamshield.data.VerdictCategory
import com.sun.net.httpserver.HttpServer
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.InetSocketAddress

class PauseCoreTest {
  @Test
  fun shareTextExtractorSanitizesTruncatesAndExtractsLinks() {
    val raw = "  Urgent\u0000 KYC expired!  Click http://sbi-kyc.xyz/login now.  "
    val extracted = ShareTextExtractor.extractFromShare(raw)
    assertNotNull(extracted)
    assertEquals("Urgent KYC expired! Click http://sbi-kyc.xyz/login now.", extracted!!.text)
    assertEquals(listOf("http://sbi-kyc.xyz/login"), extracted.links)

    val longText = "A".repeat(4500)
    assertEquals(4000, ShareTextExtractor.truncateText(longText).length)
    assertNull(ShareTextExtractor.extractFromShare("   \u0007  "))
  }

  @Test
  fun apiClientSubmitsWhatsAppChannelAndParsesScamAndLegitResponses() {
    val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    val capturedBodies = mutableListOf<JSONObject>()

    server.createContext("/healthz") { ex ->
      val body = """{"status":"ok"}""".toByteArray()
      ex.sendResponseHeaders(200, body.size.toLong())
      ex.responseBody.use { it.write(body) }
    }

    server.createContext("/api/analyze") { ex ->
      val reqText = ex.requestBody.bufferedReader().readText()
      val reqJson = JSONObject(reqText)
      capturedBodies.add(reqJson)
      val msg = reqJson.getString("text")
      val respJson = if (msg.contains("NEVER share")) {
        """
        {
          "verdict": "looks_ok",
          "confidence": "high",
          "headline": "This looks like a standard safety warning.",
          "summary": "Safe bank alert.",
          "scam_type": "legit",
          "stage": "none",
          "tactics": [],
          "evidence_phrases": [],
          "safe_action": {"headline": "Stay alert", "steps": ["Never share OTPs."]},
          "do_not": [],
          "check_with_someone_message": "Looks fine.",
          "whatsapp_share_url": "https://wa.me/?text=Looks%20fine.",
          "analysis_mode": "rules+ml"
        }
        """
      } else {
        """
        {
          "verdict": "likely_scam",
          "confidence": "high",
          "headline": "Pause. This shows strong signs of a scam.",
          "summary": "Urgent OTP and link trap.",
          "scam_type": "kyc_bank",
          "stage": "both",
          "tactics": [
            {
              "id": "credential_request",
              "label": "OTP or PIN Request",
              "matched_phrase": "Apna OTP abhi share karo",
              "explanation": "Real banks never ask for OTP.",
              "severity": "high"
            }
          ],
          "evidence_phrases": ["Apna OTP abhi share karo", "http://sbi-kyc.xyz"],
          "safe_action": {"headline": "Do not share OTP.", "steps": ["Open your official bank app."]},
          "do_not": ["Do not share OTP."],
          "check_with_someone_message": "Can you check this?",
          "whatsapp_share_url": "https://wa.me/?text=Can%20you%20check%20this%3F",
          "analysis_mode": "rules+ml"
        }
        """
      }
      val bytes = respJson.toByteArray()
      ex.sendResponseHeaders(200, bytes.size.toLong())
      ex.responseBody.use { it.write(bytes) }
    }
    server.start()

    try {
      val baseUrl = "http://127.0.0.1:${server.address.port}"
      val client = PauseApiClient(timeoutMs = 5000)

      val health = client.checkHealth(baseUrl)
      assertTrue(health is ApiCallOutcome.Success)

      val hinglishOutcome = client.analyzeWhatsAppText(
        baseUrl,
        "Sir SBI KYC band ho jayega. Apna OTP abhi share karo http://sbi-kyc.xyz"
      )
      assertTrue(hinglishOutcome is ApiCallOutcome.Success)
      val res = (hinglishOutcome as ApiCallOutcome.Success).data
      assertEquals(VerdictCategory.LIKELY_SCAM, res.verdict)
      assertEquals(listOf("http://sbi-kyc.xyz"), res.extractedLinks)
      assertEquals("whatsapp", capturedBodies[0].getString("channel"))

      val legitOutcome = client.analyzeWhatsAppText(
        baseUrl,
        "HDFC Bank: 482910 is your OTP. NEVER share this OTP with anyone."
      )
      assertTrue(legitOutcome is ApiCallOutcome.Success)
      assertEquals(VerdictCategory.LOOKS_OK, (legitOutcome as ApiCallOutcome.Success).data.verdict)
    } finally {
      server.stop(0)
    }
  }

  @Test
  fun apiClientHandlesUnreachableServerAndInvalidUrlsSafely() {
    val client = PauseApiClient(timeoutMs = 1000)
    val badUrl = client.analyzeWhatsAppText("ftp://bad-host", "hello")
    assertTrue(badUrl is ApiCallOutcome.Error)

    val unreachable = client.analyzeWhatsAppText("http://127.0.0.1:1", "Share OTP")
    assertTrue(unreachable is ApiCallOutcome.Error)
  }

  @Test
  fun verdictMappingHandlesAllCategoriesAndUnknownFallback() {
    assertEquals(VerdictCategory.LIKELY_SCAM, VerdictCategory.fromApi("likely_scam"))
    assertEquals(VerdictCategory.BE_CAREFUL, VerdictCategory.fromApi("be_careful"))
    assertEquals(VerdictCategory.LOOKS_OK, VerdictCategory.fromApi("looks_ok"))
    assertEquals(VerdictCategory.NOT_SURE, VerdictCategory.fromApi("not_sure"))
    assertEquals(VerdictCategory.NOT_SURE, VerdictCategory.fromApi("unexpected"))
  }
}
