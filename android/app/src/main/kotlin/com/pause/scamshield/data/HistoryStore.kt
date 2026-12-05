package com.pause.scamshield.data

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

/**
 * Privacy-first local preferences and optional analysis history.
 * History is strictly OFF by default; no raw message text is saved unless user explicitly enables it.
 */
class HistoryStore(
  private val prefs: SharedPreferences,
) {
  companion object {
    private const val PREF_NAME = "pause_settings"
    private const val KEY_BACKEND_URL = "backend_url"
    private const val KEY_HISTORY_ENABLED = "history_enabled"
    private const val KEY_HISTORY_JSON = "history_items"
    private const val MAX_HISTORY = 10

    fun create(context: Context): HistoryStore {
      val sp = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
      return HistoryStore(sp)
    }
  }

  fun getBackendUrl(): String {
    return prefs.getString(KEY_BACKEND_URL, PauseApiClient.DEFAULT_BASE_URL)
      ?: PauseApiClient.DEFAULT_BASE_URL
  }

  fun setBackendUrl(url: String) {
    prefs.edit().putString(KEY_BACKEND_URL, url).apply()
  }

  fun isHistoryEnabled(): Boolean = prefs.getBoolean(KEY_HISTORY_ENABLED, false)

  fun setHistoryEnabled(enabled: Boolean) {
    val editor = prefs.edit().putBoolean(KEY_HISTORY_ENABLED, enabled)
    if (!enabled) {
      editor.remove(KEY_HISTORY_JSON)
    }
    editor.apply()
  }

  fun recordIfEnabled(text: String, result: PauseAnalysisResult) {
    if (!isHistoryEnabled()) return
    val current = getHistory().toMutableList()
    val preview = ShareTextExtractor.truncateText(text, 80)
    current.add(
      0,
      HistorySummary(
        timestampMs = System.currentTimeMillis(),
        preview = preview,
        verdictLabel = result.verdict.displayLabel,
        headline = result.headline,
      )
    )
    val trimmed = current.take(MAX_HISTORY)
    val arr = JSONArray()
    for (item in trimmed) {
      arr.put(
        JSONObject().apply {
          put("ts", item.timestampMs)
          put("preview", item.preview)
          put("verdict", item.verdictLabel)
          put("headline", item.headline)
        }
      )
    }
    prefs.edit().putString(KEY_HISTORY_JSON, arr.toString()).apply()
  }

  fun getHistory(): List<HistorySummary> {
    if (!isHistoryEnabled()) return emptyList()
    val raw = prefs.getString(KEY_HISTORY_JSON, null) ?: return emptyList()
    return try {
      val arr = JSONArray(raw)
      val out = mutableListOf<HistorySummary>()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        out.add(
          HistorySummary(
            timestampMs = obj.optLong("ts", 0L),
            preview = obj.optString("preview", ""),
            verdictLabel = obj.optString("verdict", "NOT SURE"),
            headline = obj.optString("headline", ""),
          )
        )
      }
      out
    } catch (_: Exception) {
      emptyList()
    }
  }

  fun clearHistory() {
    prefs.edit().remove(KEY_HISTORY_JSON).apply()
  }
}
