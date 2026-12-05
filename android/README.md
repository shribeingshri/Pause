# PAUSE Android — Share to PAUSE for WhatsApp

A companion Android application (Kotlin + Jetpack Compose) that registers **Check with PAUSE** in Android's native Share sheet (`ACTION_SEND`, `text/plain`) and sends shared WhatsApp messages to the existing PAUSE FastAPI backend (`/api/analyze`).

## How It Works

1. Open any suspicious message in **WhatsApp** on Android.
2. Tap and hold the message → tap **Share** → select **Check with PAUSE**.
3. PAUSE opens, previews the shared text, automatically sends `{"text": "...", "channel": "whatsapp"}` to your configured PAUSE server, and displays:
   - Verdict (`LIKELY SCAM`, `BE CAREFUL`, `LOOKS OK`, `NOT SURE`)
   - Risk level & plain-English explanation
   - Suspicious phrases & detected manipulation tactics
   - Extracted links
   - Recommended safe actions & **Ask someone you trust on WhatsApp** button

## Platform Limitation & Privacy

- **WhatsApp has no public API** for third-party Android apps to read personal WhatsApp conversations automatically. PAUSE **never** accesses WhatsApp's private database, **never** requests WhatsApp login credentials, and **never** attempts to bypass encryption.
- Only the exact message text you explicitly share via Android's Share menu (or paste into the app) is sent to your PAUSE backend.
- **Recent history is OFF by default** in Settings (`HistoryStore`); nothing you share is saved on the phone unless you explicitly enable it.

## Build, Test & Install Instructions

### Prerequisites
- Java 17+
- Android SDK (`ANDROID_HOME=$HOME/Library/Android/sdk`, platform `android-36`, `build-tools/36.0.0`)

### Build & Run Unit Tests
```bash
cd android
ANDROID_HOME="$HOME/Library/Android/sdk" ./gradlew testDebugUnitTest assembleDebug
```

### Install on Android Emulator or Device
1. Start the PAUSE FastAPI backend on your computer:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
2. Install the debug APK onto a connected emulator or USB-debugging phone:
   ```bash
   ANDROID_HOME="$HOME/Library/Android/sdk" ./gradlew installDebug
   ```
   *(Or open the `android/` folder in Android Studio and click **Run**.)*
3. Configure the backend URL in **Settings**:
   - **Android Emulator**: keep the default `http://10.0.2.2:8000` (which maps to your computer's `localhost:8000`).
   - **Physical Phone over Wi-Fi**: enter `http://<your-computer-lan-ip>:8000` (or your deployed HTTPS Render/Cloud Run URL) and tap **Save** + **Test connection**.

### Testing Note
Automated JVM unit tests (`PauseCoreTest.kt`) verify share-text sanitization, truncation, URL extraction, verdict mapping, and `PauseApiClient` against a local `HttpServer`. End-to-end sharing inside the native Android WhatsApp app requires installing the built APK on an Android emulator or physical Android device.
