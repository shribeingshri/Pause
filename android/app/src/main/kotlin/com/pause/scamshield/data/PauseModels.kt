package com.pause.scamshield.data

enum class VerdictCategory(
  val apiValue: String,
  val displayLabel: String,
  val defaultHeadline: String,
) {
  LIKELY_SCAM("likely_scam", "LIKELY SCAM", "This message may be a scam."),
  BE_CAREFUL("be_careful", "BE CAREFUL", "Be careful with this message."),
  LOOKS_OK("looks_ok", "LOOKS OK", "No obvious scam signs found."),
  NOT_SURE("not_sure", "NOT SURE", "Not sure. Verify directly first.");

  companion object {
    fun fromApi(value: String?): VerdictCategory {
      return entries.firstOrNull { it.apiValue == value } ?: NOT_SURE
    }
  }
}

data class TacticItem(
  val id: String,
  val label: String,
  val matchedPhrase: String,
  val explanation: String,
  val severity: String,
)

data class SafeActionInfo(
  val headline: String,
  val steps: List<String>,
)

data class PauseAnalysisResult(
  val verdict: VerdictCategory,
  val confidence: String,
  val headline: String,
  val summary: String,
  val scamType: String,
  val stage: String,
  val tactics: List<TacticItem>,
  val evidencePhrases: List<String>,
  val safeAction: SafeActionInfo,
  val doNot: List<String>,
  val checkWithSomeoneMessage: String,
  val whatsappShareUrl: String,
  val analysisMode: String,
  val extractedLinks: List<String> = emptyList(),
)

data class HistorySummary(
  val timestampMs: Long,
  val preview: String,
  val verdictLabel: String,
  val headline: String,
)

sealed interface ApiCallOutcome<out T> {
  data class Success<T>(val data: T) : ApiCallOutcome<T>
  data class Error(val code: String, val message: String) : ApiCallOutcome<Nothing>
}
