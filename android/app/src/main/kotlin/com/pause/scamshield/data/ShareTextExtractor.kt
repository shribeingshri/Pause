package com.pause.scamshield.data

/**
 * Pure text sanitization, truncation, and URL extraction for Android Share intents.
 */
object ShareTextExtractor {
  const val MAX_TEXT_LENGTH = 4000

  private val CONTROL_CHARS_REGEX = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F]")
  private val HORIZONTAL_SPACES_REGEX = Regex("[ \\t\\f\\u000B]+")
  private val MULTI_NEWLINES_REGEX = Regex("\\n{3,}")
  private val URL_REGEX = Regex("https?://[^\\s<>\"'()]+", RegexOption.IGNORE_CASE)

  data class ExtractedShare(
    val text: String,
    val links: List<String>,
  )

  fun sanitizeText(raw: String?): String {
    if (raw.isNullOrBlank()) return ""
    return raw
      .replace(CONTROL_CHARS_REGEX, " ")
      .replace("\r\n", "\n")
      .replace("\r", "\n")
      .replace(HORIZONTAL_SPACES_REGEX, " ")
      .replace(Regex(" *\\n *"), "\n")
      .replace(MULTI_NEWLINES_REGEX, "\n\n")
      .trim()
  }

  fun truncateText(text: String, maxLength: Int = MAX_TEXT_LENGTH): String {
    val clean = sanitizeText(text)
    if (clean.isEmpty()) return ""
    return if (clean.length <= maxLength) clean else clean.substring(0, maxLength).trim()
  }

  fun extractLinks(text: String): List<String> {
    if (text.isBlank()) return emptyList()
    val seen = LinkedHashSet<String>()
    for (m in URL_REGEX.findAll(text)) {
      val cleaned = m.value.trimEnd('.', ',', ';', ':', '!', '?')
      if (cleaned.isNotBlank()) seen.add(cleaned)
      if (seen.size >= 10) break
    }
    return seen.toList()
  }

  fun extractFromShare(sharedText: String?, sharedSubject: String? = null): ExtractedShare? {
    val body = sanitizeText(sharedText)
    val subject = sanitizeText(sharedSubject)
    val combined = when {
      subject.isNotEmpty() && body.isNotEmpty() && !body.startsWith(subject) ->
        "$subject\n\n$body"
      body.isNotEmpty() -> body
      subject.isNotEmpty() -> subject
      else -> return null
    }
    val finalText = truncateText(combined, MAX_TEXT_LENGTH)
    if (finalText.isEmpty()) return null
    return ExtractedShare(text = finalText, links = extractLinks(finalText))
  }
}
