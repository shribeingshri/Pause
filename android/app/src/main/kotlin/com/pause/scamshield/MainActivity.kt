package com.pause.scamshield

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.lifecycleScope
import com.pause.scamshield.data.ApiCallOutcome
import com.pause.scamshield.data.HistoryStore
import com.pause.scamshield.data.PauseApiClient
import com.pause.scamshield.data.ShareTextExtractor
import com.pause.scamshield.ui.PauseScreen
import com.pause.scamshield.ui.PauseUiState
import com.pause.scamshield.ui.theme.PAUSETheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
  private lateinit var store: HistoryStore
  private val apiClient = PauseApiClient()
  private var uiState by mutableStateOf(PauseUiState())

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    store = HistoryStore.create(applicationContext)
    uiState = uiState.copy(
      backendUrl = store.getBackendUrl(),
      historyEnabled = store.isHistoryEnabled(),
      historyItems = store.getHistory(),
    )

    handleIncomingIntent(intent)

    enableEdgeToEdge()
    setContent {
      PAUSETheme {
        PauseScreen(
          state = uiState,
          onInputChange = { updated ->
            uiState = uiState.copy(inputText = updated, errorMessage = null)
          },
          onAnalyzeClick = { submitAnalysis(uiState.inputText) },
          onAnalyzeAnother = {
            uiState = uiState.copy(
              inputText = "",
              isSharedOrigin = false,
              result = null,
              errorMessage = null,
            )
          },
          onSaveSettings = { rawUrl ->
            val clean = PauseApiClient.normalizeBaseUrl(rawUrl)
            if (clean == null) {
              uiState = uiState.copy(healthStatus = "Invalid server URL. Use http:// or https://.")
            } else {
              store.setBackendUrl(clean)
              uiState = uiState.copy(backendUrl = clean, healthStatus = "Saved. Testing connection...")
              runHealthCheck(clean)
            }
          },
          onTestConnection = { rawUrl -> runHealthCheck(rawUrl) },
          onToggleHistory = { enabled ->
            store.setHistoryEnabled(enabled)
            uiState = uiState.copy(
              historyEnabled = enabled,
              historyItems = store.getHistory(),
            )
          },
          onClearHistory = {
            store.clearHistory()
            uiState = uiState.copy(historyItems = emptyList())
          },
        )
      }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleIncomingIntent(intent)
  }

  private fun handleIncomingIntent(incoming: Intent?) {
    if (incoming?.action != Intent.ACTION_SEND) return
    val mime = incoming.type ?: ""
    if (!mime.startsWith("text/")) {
      uiState = uiState.copy(
        isSharedOrigin = true,
        result = null,
        errorMessage = "PAUSE can only check shared text messages right now.",
      )
      return
    }

    val sharedText = incoming.getStringExtra(Intent.EXTRA_TEXT)
    val sharedSubject = incoming.getStringExtra(Intent.EXTRA_SUBJECT)
    val extracted = ShareTextExtractor.extractFromShare(sharedText, sharedSubject)
    if (extracted == null) {
      uiState = uiState.copy(
        isSharedOrigin = true,
        result = null,
        errorMessage = "The shared message was empty.",
      )
      return
    }

    uiState = uiState.copy(
      inputText = extracted.text,
      isSharedOrigin = true,
      result = null,
      errorMessage = null,
    )
    submitAnalysis(extracted.text)
  }

  private fun submitAnalysis(text: String) {
    val clean = ShareTextExtractor.truncateText(text)
    if (clean.isEmpty()) {
      uiState = uiState.copy(errorMessage = "Please enter or share a message first.")
      return
    }

    val targetUrl = uiState.backendUrl
    uiState = uiState.copy(isAnalyzing = true, result = null, errorMessage = null)

    lifecycleScope.launch {
      val outcome = withContext(Dispatchers.IO) {
        apiClient.analyzeWhatsAppText(targetUrl, clean)
      }
      when (outcome) {
        is ApiCallOutcome.Success -> {
          store.recordIfEnabled(clean, outcome.data)
          uiState = uiState.copy(
            isAnalyzing = false,
            result = outcome.data,
            errorMessage = null,
            historyItems = store.getHistory(),
          )
        }
        is ApiCallOutcome.Error -> {
          uiState = uiState.copy(
            isAnalyzing = false,
            result = null,
            errorMessage = outcome.message,
          )
        }
      }
    }
  }

  private fun runHealthCheck(rawUrl: String) {
    uiState = uiState.copy(healthStatus = "Testing...")
    lifecycleScope.launch {
      val outcome = withContext(Dispatchers.IO) {
        apiClient.checkHealth(rawUrl)
      }
      uiState = when (outcome) {
        is ApiCallOutcome.Success -> uiState.copy(healthStatus = "Connected.")
        is ApiCallOutcome.Error -> uiState.copy(healthStatus = outcome.message)
      }
    }
  }
}
