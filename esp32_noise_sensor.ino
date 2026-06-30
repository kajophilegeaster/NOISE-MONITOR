/**
 * esp32_noise_sensor.ino
 * ============================================================
 *  Noise Monitor – Firmware ESP32
 *  Capteur sonore analogique (ex: MAX4466, KY-038, INMP441)
 *  Envoi des données via HTTP REST API (POST /api/noise)
 * ============================================================
 *
 *  Matériel :
 *    - ESP32 (DevKitC ou NodeMCU-32S)
 *    - Capteur micro KY-038 ou MAX4466 branché sur GPIO34 (ADC)
 *
 *  Bibliothèques Arduino IDE requises :
 *    - WiFi.h        (intégrée ESP32)
 *    - HTTPClient.h  (intégrée ESP32)
 *    - ArduinoJson   (Benoit Blanchon, v6+)
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

// ── Configuration Wi-Fi ──────────────────────────────────────
const char* WIFI_SSID     = "NOM_DE_VOTRE_RESEAU";
const char* WIFI_PASSWORD = "VOTRE_MOT_DE_PASSE";

// ── Configuration API ────────────────────────────────────────
const char* SERVER_URL   = "http://192.168.1.100:3000/api/noise";
const int   CAPTEUR_ID   = 1;           // ID du capteur dans la BDD
const char* API_KEY      = "esp32_secret_key_change_in_production";

// ── Capteur sonore ───────────────────────────────────────────
const int   MIC_PIN      = 34;          // GPIO34 – entrée ADC1_CH6
const int   SAMPLE_COUNT = 200;         // nombre d'échantillons par mesure
const int   SEND_INTERVAL_MS = 5000;    // intervalle d'envoi (5 secondes)

// Référence pour la conversion en dB (calibration à ajuster)
const float V_REF        = 3.3f;
const float ADC_MAX      = 4095.0f;
const float MIC_SENSITIVITY = -44.0f;  // dBV/Pa (MAX4466)
const float PREAMP_GAIN  = 25.0f;      // gain préamplificateur (dB)

// ── Variables globales ───────────────────────────────────────
unsigned long lastSendTime = 0;

// ── Prototype ────────────────────────────────────────────────
float readNoiseLevelDB();
bool  sendMeasure(float niveau_db);
void  connectWiFi();

// ══════════════════════════════════════════════════════════════
void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println("╔══════════════════════════════════════╗");
  Serial.println("║    Noise Monitor – ESP32 Firmware    ║");
  Serial.println("╚══════════════════════════════════════╝");

  analogReadResolution(12);            // résolution 12 bits (0-4095)
  analogSetAttenuation(ADC_11db);      // plage 0–3.3 V

  connectWiFi();
}

// ══════════════════════════════════════════════════════════════
void loop() {
  // Reconnexion Wi-Fi si nécessaire
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[WiFi] Reconnexion…");
    connectWiFi();
  }

  unsigned long now = millis();
  if (now - lastSendTime >= SEND_INTERVAL_MS) {
    lastSendTime = now;

    float niveau_db = readNoiseLevelDB();
    Serial.printf("[MESURE] %.2f dB\n", niveau_db);

    bool ok = sendMeasure(niveau_db);
    Serial.println(ok ? "[HTTP] ✅ Envoi réussi" : "[HTTP] ❌ Échec envoi");
  }
}

// ══════════════════════════════════════════════════════════════
/**
 * Lit le niveau sonore en décibels (RMS sur SAMPLE_COUNT échantillons)
 */
float readNoiseLevelDB() {
  long   sum      = 0;
  int    minVal   = 4095;
  int    maxVal   = 0;

  // Lecture des échantillons
  for (int i = 0; i < SAMPLE_COUNT; i++) {
    int raw = analogRead(MIC_PIN);
    sum += raw;
    if (raw < minVal) minVal = raw;
    if (raw > maxVal) maxVal = raw;
    delayMicroseconds(200);
  }

  int   avg    = sum / SAMPLE_COUNT;
  float peak   = (float)(maxVal - minVal) / 2.0f;

  // Conversion : amplitude ADC → tension → dB SPL (estimation)
  float voltage_peak = (peak / ADC_MAX) * V_REF;
  float dBV          = 20.0f * log10f(voltage_peak / 1.0f + 1e-9f);
  float dBSPL        = dBV - MIC_SENSITIVITY + PREAMP_GAIN + 94.0f;

  // Bornes réalistes
  dBSPL = constrain(dBSPL, 30.0f, 130.0f);

  return dBSPL;
}

// ══════════════════════════════════════════════════════════════
/**
 * Envoie la mesure au serveur Node.js via HTTP POST
 * Body JSON : { "capteur_id": 1, "niveau_db": 72.5 }
 */
bool sendMeasure(float niveau_db) {
  if (WiFi.status() != WL_CONNECTED) return false;

  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type",  "application/json");
  http.addHeader("X-API-Key",     API_KEY);
  http.setTimeout(8000);

  // Construction du corps JSON
  StaticJsonDocument<128> doc;
  doc["capteur_id"] = CAPTEUR_ID;
  doc["niveau_db"]  = round(niveau_db * 100) / 100.0;

  String body;
  serializeJson(doc, body);

  Serial.printf("[HTTP] POST %s → %s\n", SERVER_URL, body.c_str());

  int httpCode = http.POST(body);

  bool success = false;
  if (httpCode == 201) {
    String response = http.getString();
    Serial.printf("[HTTP] Réponse %d : %s\n", httpCode, response.c_str());
    success = true;
  } else {
    Serial.printf("[HTTP] Erreur %d : %s\n", httpCode, http.errorToString(httpCode).c_str());
  }

  http.end();
  return success;
}

// ══════════════════════════════════════════════════════════════
/**
 * Connexion Wi-Fi avec timeout
 */
void connectWiFi() {
  Serial.printf("[WiFi] Connexion à '%s'…\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\n[WiFi] ✅ Connecté – IP : %s\n", WiFi.localIP().toString().c_str());
  } else {
    Serial.println("\n[WiFi] ❌ Échec connexion");
  }
}

// ══════════════════════════════════════════════════════════════
/*
 * EXEMPLE DE REQUÊTE CURL (simulation ESP32) :
 *
 *  curl -X POST http://localhost:3000/api/noise \
 *    -H "Content-Type: application/json" \
 *    -H "X-API-Key: esp32_secret_key_change_in_production" \
 *    -d '{"capteur_id": 1, "niveau_db": 78.5}'
 *
 * RÉPONSE ATTENDUE (HTTP 201) :
 *  {
 *    "success": true,
 *    "message": "Mesure enregistrée avec succès",
 *    "data": {
 *      "id": 42,
 *      "capteur_id": 1,
 *      "capteur_nom": "Capteur-A1",
 *      "localisation": "Carrefour Akwa, Avenue de Gaulle",
 *      "niveau_db": 78.5,
 *      "date_mesure": "2024-06-07T14:30:00.000Z"
 *    }
 *  }
 */
