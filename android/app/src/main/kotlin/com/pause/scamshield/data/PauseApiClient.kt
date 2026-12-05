package com.pause.scamshield.data

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL

/**
 * HTTP client talking directly to the existing PAUSE FastAPI backend (/api/analyze, /healthz).
 */
class PauseApiClient(
  private val timeoutMs: Int = 20_000,
) {
  companion object {
    // 10.0.2.2 reaches the host machine's localhost:8000 from Android Emulator
    const val DEFAULT_BASE_URL = "http://10.0.2.2:8000"

    fun normalizeBaseUrl(raw: String): String? {
      val trimmed = raw.trim().trimEnd('/')
      if (trimmed.isEmpty()) return null
      return try {
        val u = URL(trimmed)
        if ((u.protocol != "http" && u.protocol != "https") || !u.userInfo.isNullOrEmpty() || u.host.isNullOrEmpty()) {
          null
        } else {
          trimmed
        }
      } catch (_: Exception) {
        null
      }
    }
  }

  fun checkHealth(baseUrl: String): ApiCallOutcome<Boolean> {
    val cleanUrl = normalizeBaseUrl(baseUrl)
      ?: return ApiCallOutcome.Error("invalid_url", "Invalid PAUSE server address.")
    var conn: HttpURLConnection? = null
    return try {
      conn = (URL("$cleanUrl/healthz").openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = timeoutMs
        readTimeout = timeoutMs
      }
      val code = conn.responseCode
      if (code !in 200..299) {
        return ApiCallOutcome.Error("http_error", "Server returned HTTP $code.")
      }
      val body = conn.inputStream.bufferedReader().use { it.readText() }
      val json = JSONObject(body)
      if (json.optString("status") == "ok") {
        ApiCallOutcome.Success(true)
      } else {
        ApiCallOutcome.Error("bad_response", "Unexpected health response from server.")
      }
    } catch (_: SocketTimeoutException) {
      ApiCallOutcome.Error("timeout", "PAUSE server took too long to reply.")
    } catch (_: Exception) {
      ApiCallOutcome.Error(
        "unreachable",
        "Could not reach PAUSE server at $cleanUrl. Make sure the backend is running."
      )
    } finally {
      conn?.disconnect()
    }
  }

  fun analyzeWhatsAppText(baseUrl: String, text: String): ApiCallOutcome<PauseAnalysisResult> {
    val cleanText = ShareTextExtractor.truncateText(text)
    if (cleanText.isEmpty()) {
      return ApiCallOutcome.Error("empty", "No readable message text was shared.")
    }
    val cleanUrl = normalizeBaseUrl(baseUrl)
      ?: return ApiCallOutcome.Error("invalid_url", "Invalid PAUSE server address. Check Settings.")

    var conn: HttpURLConnection? = null
    return try {
      conn = (URL("$cleanUrl/api/analyze").openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = timeoutMs
        readTimeout = timeoutMs
        doOutput = true
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
      }

      val reqBody = JSONObject().apply {
        put("text", cleanText)
        put("channel", "whatsapp")
      }.toString()

      OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
        writer.write(reqBody)
      }

      val statusCode = conn.responseCode
      if (statusCode !in 200..299) {
        return ApiCallOutcome.Error(
          "http_error",
          "PAUSE server returned HTTP $statusCode. Please try again."
        )
      }

      val rawResp = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use {
        it.readText()
      }
      val parsed = parseAnalysisJson(rawResp, ShareTextExtractor.extractLinks(cleanText))
      ApiCallOutcome.Success(parsed)
    } catch (_: SocketTimeoutException) {
      ApiCallOutcome.Error("timeout", "PAUSE server took too long to respond. Try again.")
    } catch (_: org.json.JSONException) {
      ApiCallOutcome.Error("bad_json", "PAUSE server sent an unexpected reply.")
    } catch (_: Exception) {
      ApiCallOutcome.Error(
        "unreachable",
        "Could not connect to PAUSE at $cleanUrl. Check that the backend is running."
      )
    } finally {
      conn?.disconnect()
    }
  }

  internal fun parseAnalysisJson(rawJson: String, extractedLinks: List<String>): PauseAnalysisResult {
    val root = JSONObject(rawJson)
    val verdict = VerdictCategory.fromApi(root.optString("verdict", "not_sure"))
    val confidence = root.optString("confidence", "low")
    val headline = root.optString("headline").ifBlank { verdict.defaultHeadline }
    val summary = root.optString("summary", "")
    val scamType = root.optString("scam_type", "general_scam_spam")
    val stage = root.optString("stage", "none")

    val tactics = mutableListOf<TacticItem>()
    val tacticsArr = root.optJSONArray("tactics") ?: JSONArray()
    for (i in 0 until tacticsArr.length()) {
      val t = tacticsArr.optJSONObject(i) ?: continue
      tactics.add(
        TacticItem(
          id = t.optString("id", ""),
          label = t.optString("label", "Warning sign"),
          matchedPhrase = t.optString("matched_phrase", ""),
          explanation = t.optString("explanation", ""),
          severity = t.optString("severity", "medium"),
        )
      )
    }

    val evidence = jsonArrayToStrings(root.optJSONArray("evidence_phrases"))

    val safeObj = root.optJSONObject("safe_action")
    val safeHeadline = safeObj?.optString("headline").orEmpty()
      .ifBlank { "Verify directly before replying, clicking, or paying." }
    val safeSteps = jsonArrayToStrings(safeObj?.optJSONArray("steps"))

    val doNot = jsonArrayToStrings(root.optJSONArray("do_not"))
    val checkMsg = root.optString(
      "check_with_someone_message",
      "Hi, I received a suspicious WhatsApp message. Can you help me check it?"
    )
    val waUrl = root.optString("whatsapp_share_url", "")
    val mode = root.optString("analysis_mode", "rules+ml")

    return PauseAnalysisResult(
      verdict = verdict,
      confidence = confidence,
      headline = headline,
      summary = summary,
      scamType = scamType,
      stage = stage,
      tactics = tactics,
      evidencePhrases = evidence,
      safeAction = SafeActionInfo(headline = safeHeadline, steps = safeSteps),
      doNot = doNot,
      checkWithSomeoneMessage = checkMsg,
      whatsappShareUrl = waUrl,
      analysisMode = mode,
      extractedLinks = extractedLinks,
    )
  }

  private fun jsonArrayToStrings(arr: JSONArray?): List<String> {
    if (arr == null) return emptyList()
    val list = mutableListOf<String>()
    for (i in 0 until arr.length()) {
      val s = arr.optString(i, "").trim()
      if (s.isNotEmpty()) list.add(s)
    }
    return list
  }
}
