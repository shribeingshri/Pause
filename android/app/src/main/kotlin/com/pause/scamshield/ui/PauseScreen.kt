package com.pause.scamshield.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.pause.scamshield.data.HistorySummary
import com.pause.scamshield.data.PauseAnalysisResult
import com.pause.scamshield.data.VerdictCategory

private val PauseNavy = Color(0xFF0F1D3A)
private val PauseBg = Color(0xFFF6F8FB)
private val PauseBorder = Color(0xFFDCE3EE)
private val PauseMuted = Color(0xFF52607A)
private val ScamBg = Color(0xFFFEF2F2)
private val ScamInk = Color(0xFF991B1B)
private val ScamBorder = Color(0xFFDC2626)
private val WarnBg = Color(0xFFFFFBEB)
private val WarnInk = Color(0xFF92400E)
private val WarnBorder = Color(0xFFD97706)
private val OkBg = Color(0xFFECFDF5)
private val OkInk = Color(0xFF065F46)
private val OkBorder = Color(0xFF059669)
private val UnsureBg = Color(0xFFF1F5F9)
private val UnsureInk = Color(0xFF334155)
private val UnsureBorder = Color(0xFF475569)
private val WhatsAppGreen = Color(0xFF15803D)

data class PauseUiState(
  val inputText: String = "",
  val isSharedOrigin: Boolean = false,
  val isAnalyzing: Boolean = false,
  val result: PauseAnalysisResult? = null,
  val errorMessage: String? = null,
  val backendUrl: String = "http://10.0.2.2:8000",
  val healthStatus: String = "",
  val historyEnabled: Boolean = false,
  val historyItems: List<HistorySummary> = emptyList(),
)

@Composable
fun PauseScreen(
  state: PauseUiState,
  onInputChange: (String) -> Unit,
  onAnalyzeClick: () -> Unit,
  onAnalyzeAnother: () -> Unit,
  onSaveSettings: (String) -> Unit,
  onTestConnection: (String) -> Unit,
  onToggleHistory: (Boolean) -> Unit,
  onClearHistory: () -> Unit,
) {
  val context = LocalContext.current
  var showSettings by remember { mutableStateOf(false) }
  var urlDraft by remember(state.backendUrl) { mutableStateOf(state.backendUrl) }

  Scaffold(
    containerColor = PauseBg,
    topBar = {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .background(PauseNavy)
          .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
      ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Box(
            modifier = Modifier
              .size(34.dp)
              .background(Color.White, RoundedCornerShape(8.dp)),
            contentAlignment = Alignment.Center,
          ) {
            Text("||", color = PauseNavy, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
          }
          Spacer(Modifier.width(10.dp))
          Column {
            Text("PAUSE", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            Text(
              "Spot it. Stop it. Before it costs anything.",
              color = Color(0xFFCBD5E1),
              fontSize = 11.sp,
            )
          }
        }
        TextButton(onClick = { showSettings = !showSettings }) {
          Text(if (showSettings) "Close" else "Settings", color = Color.White, fontWeight = FontWeight.SemiBold)
        }
      }
    },
  ) { innerPadding ->
    Column(
      modifier = Modifier
        .fillMaxSize()
        .padding(innerPadding)
        .verticalScroll(rememberScrollState())
        .padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
      if (showSettings) {
        SettingsPanel(
          urlDraft = urlDraft,
          onUrlChange = { urlDraft = it },
          healthStatus = state.healthStatus,
          historyEnabled = state.historyEnabled,
          onSave = { onSaveSettings(urlDraft) },
          onTest = { onTestConnection(urlDraft) },
          onToggleHistory = onToggleHistory,
          onClearHistory = onClearHistory,
        )
      }

      // Shared message preview or manual check card
      Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
          .fillMaxWidth()
          .border(1.dp, PauseBorder, RoundedCornerShape(14.dp)),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Text(
            text = if (state.isSharedOrigin) "Shared from WhatsApp" else "Check a WhatsApp message",
            fontWeight = FontWeight.Bold,
            fontSize = 16.sp,
            color = PauseNavy,
          )
          Text(
            text = if (state.isSharedOrigin) {
              "Only the message you shared is sent to your PAUSE server."
            } else {
              "Tip: In WhatsApp, tap and hold any suspicious message → Share → Check with PAUSE."
            },
            fontSize = 13.sp,
            color = PauseMuted,
          )
          OutlinedTextField(
            value = state.inputText,
            onValueChange = onInputChange,
            label = { Text("Message text") },
            minLines = 3,
            maxLines = 6,
            modifier = Modifier.fillMaxWidth(),
          )
          Button(
            onClick = onAnalyzeClick,
            enabled = !state.isAnalyzing && state.inputText.isNotBlank(),
            colors = ButtonDefaults.buttonColors(containerColor = PauseNavy),
            shape = RoundedCornerShape(10.dp),
            modifier = Modifier
              .fillMaxWidth()
              .height(48.dp),
          ) {
            Text(
              text = if (state.isAnalyzing) "Analysing..." else "Check with PAUSE",
              fontWeight = FontWeight.Bold,
            )
          }
        }
      }

      if (state.isAnalyzing) {
        Card(
          colors = CardDefaults.cardColors(containerColor = Color.White),
          shape = RoundedCornerShape(14.dp),
          modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, PauseBorder, RoundedCornerShape(14.dp)),
        ) {
          Row(
            modifier = Modifier.padding(18.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp),
          ) {
            CircularProgressIndicator(modifier = Modifier.size(26.dp), color = PauseNavy)
            Column {
              Text("Checking message...", fontWeight = FontWeight.Bold, color = PauseNavy)
              Text(
                "Looking for urgency tricks, OTP requests, and unsafe links.",
                fontSize = 13.sp,
                color = PauseMuted,
              )
            }
          }
        }
      }

      if (state.errorMessage != null) {
        Card(
          colors = CardDefaults.cardColors(containerColor = UnsureBg),
          shape = RoundedCornerShape(14.dp),
          modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, UnsureBorder, RoundedCornerShape(14.dp)),
        ) {
          Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("COULD NOT CHECK", fontWeight = FontWeight.ExtraBold, color = UnsureInk)
            Text(state.errorMessage, color = UnsureInk, fontSize = 14.sp)
            OutlinedButton(onClick = onAnalyzeClick) {
              Text("Try again")
            }
          }
        }
      }

      if (state.result != null) {
        VerdictCard(
          result = state.result,
          onAskSomeone = {
            val url = state.result.whatsappShareUrl.ifBlank {
              "https://wa.me/?text=${Uri.encode(state.result.checkWithSomeoneMessage)}"
            }
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
            context.startActivity(intent)
          },
          onAnalyzeAnother = onAnalyzeAnother,
        )
      }

      if (state.historyEnabled && state.historyItems.isNotEmpty()) {
        Card(
          colors = CardDefaults.cardColors(containerColor = Color.White),
          shape = RoundedCornerShape(14.dp),
          modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, PauseBorder, RoundedCornerShape(14.dp)),
        ) {
          Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text("Recent checks (saved locally)", fontWeight = FontWeight.Bold, color = PauseNavy)
              TextButton(onClick = onClearHistory) { Text("Clear") }
            }
            state.historyItems.forEach { h ->
              HorizontalDivider(color = PauseBorder)
              Text("${h.verdictLabel}: ${h.preview}", fontSize = 13.sp, color = PauseNavy)
            }
          }
        }
      }
    }
  }
}

@Composable
private fun VerdictCard(
  result: PauseAnalysisResult,
  onAskSomeone: () -> Unit,
  onAnalyzeAnother: () -> Unit,
) {
  val (bg, border, ink) = when (result.verdict) {
    VerdictCategory.LIKELY_SCAM -> Triple(ScamBg, ScamBorder, ScamInk)
    VerdictCategory.BE_CAREFUL -> Triple(WarnBg, WarnBorder, WarnInk)
    VerdictCategory.LOOKS_OK -> Triple(OkBg, OkBorder, OkInk)
    VerdictCategory.NOT_SURE -> Triple(UnsureBg, UnsureBorder, UnsureInk)
  }

  Card(
    colors = CardDefaults.cardColors(containerColor = Color.White),
    shape = RoundedCornerShape(14.dp),
    modifier = Modifier
      .fillMaxWidth()
      .border(1.dp, PauseBorder, RoundedCornerShape(14.dp)),
  ) {
    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
      Column(
        modifier = Modifier
          .fillMaxWidth()
          .background(bg, RoundedCornerShape(10.dp))
          .border(1.5.dp, border, RoundedCornerShape(10.dp))
          .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
      ) {
        Text(
          text = "${result.verdict.displayLabel} · ${result.confidence.uppercase()} CONFIDENCE",
          fontWeight = FontWeight.ExtraBold,
          fontSize = 13.sp,
          color = ink,
        )
        Text(result.headline, fontWeight = FontWeight.Bold, fontSize = 17.sp, color = ink)
        if (result.summary.isNotBlank()) {
          Text(result.summary, fontSize = 14.sp, color = ink)
        }
      }

      if (result.evidencePhrases.isNotEmpty()) {
        Text("Suspicious phrases", fontWeight = FontWeight.Bold, color = PauseNavy)
        result.evidencePhrases.forEach { phrase ->
          Text(
            text = "• \"$phrase\"",
            fontSize = 13.5.sp,
            color = WarnInk,
            modifier = Modifier
              .fillMaxWidth()
              .background(WarnBg, RoundedCornerShape(6.dp))
              .padding(horizontal = 8.dp, vertical = 4.dp),
          )
        }
      }

      if (result.tactics.isNotEmpty()) {
        Text("Detected manipulation tactics", fontWeight = FontWeight.Bold, color = PauseNavy)
        result.tactics.forEach { t ->
          Column(modifier = Modifier.padding(bottom = 4.dp)) {
            Text("• ${t.label}", fontWeight = FontWeight.SemiBold, color = PauseNavy, fontSize = 14.sp)
            if (t.explanation.isNotBlank()) {
              Text(t.explanation, fontSize = 13.sp, color = PauseMuted)
            }
          }
        }
      }

      if (result.extractedLinks.isNotEmpty()) {
        Text("Links inside message", fontWeight = FontWeight.Bold, color = PauseNavy)
        result.extractedLinks.forEach { link ->
          Text("• $link", fontSize = 13.sp, color = ScamInk)
        }
      }

      Column(
        modifier = Modifier
          .fillMaxWidth()
          .background(PauseBg, RoundedCornerShape(10.dp))
          .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
      ) {
        Text("Recommended safe action", fontWeight = FontWeight.Bold, color = PauseNavy)
        Text(result.safeAction.headline, fontWeight = FontWeight.SemiBold, color = PauseNavy, fontSize = 14.sp)
        result.safeAction.steps.forEach { step ->
          Text("• $step", fontSize = 13.sp, color = PauseNavy)
        }
      }

      Button(
        onClick = onAskSomeone,
        colors = ButtonDefaults.buttonColors(containerColor = WhatsAppGreen),
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier
          .fillMaxWidth()
          .height(48.dp),
      ) {
        Text("Ask someone you trust on WhatsApp", fontWeight = FontWeight.Bold)
      }

      OutlinedButton(
        onClick = onAnalyzeAnother,
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier
          .fillMaxWidth()
          .height(46.dp),
      ) {
        Text("Analyse another message", color = PauseNavy, fontWeight = FontWeight.SemiBold)
      }
    }
  }
}

@Composable
private fun SettingsPanel(
  urlDraft: String,
  onUrlChange: (String) -> Unit,
  healthStatus: String,
  historyEnabled: Boolean,
  onSave: () -> Unit,
  onTest: () -> Unit,
  onToggleHistory: (Boolean) -> Unit,
  onClearHistory: () -> Unit,
) {
  Card(
    colors = CardDefaults.cardColors(containerColor = Color.White),
    shape = RoundedCornerShape(14.dp),
    modifier = Modifier
      .fillMaxWidth()
      .border(1.dp, PauseBorder, RoundedCornerShape(14.dp)),
  ) {
    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
      Text("Server & Privacy Settings", fontWeight = FontWeight.Bold, color = PauseNavy, fontSize = 16.sp)
      OutlinedTextField(
        value = urlDraft,
        onValueChange = onUrlChange,
        label = { Text("PAUSE Backend URL") },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
      )
      Text(
        "Emulator uses http://10.0.2.2:8000. On a real phone over Wi-Fi, use your laptop's LAN IP or deployed HTTPS URL.",
        fontSize = 12.sp,
        color = PauseMuted,
      )
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(onClick = onSave, colors = ButtonDefaults.buttonColors(containerColor = PauseNavy)) {
          Text("Save")
        }
        OutlinedButton(onClick = onTest) {
          Text("Test connection")
        }
      }
      if (healthStatus.isNotBlank()) {
        Text(healthStatus, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = PauseNavy)
      }

      HorizontalDivider(color = PauseBorder)

      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text("Save recent checks on this phone", fontWeight = FontWeight.SemiBold, color = PauseNavy)
          Text(
            "OFF by default. When OFF, nothing you share is saved.",
            fontSize = 12.sp,
            color = PauseMuted,
          )
        }
        Switch(checked = historyEnabled, onCheckedChange = onToggleHistory)
      }
      if (historyEnabled) {
        TextButton(onClick = onClearHistory) {
          Text("Clear saved history", color = ScamInk)
        }
      }

      Text(
        "Privacy note: PAUSE only checks messages you explicitly share via Android's Share menu or paste here. It cannot read private WhatsApp chats automatically.",
        fontSize = 12.sp,
        color = PauseMuted,
      )
    }
  }
}
