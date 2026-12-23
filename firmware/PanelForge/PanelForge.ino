#if defined(ESP8266)
#include <ESP8266WiFi.h>
#else
#include <WiFi.h>
#endif
#include <WebSocketsServer.h>
#include <ArduinoJson.h>

WebSocketsServer ws(81);
uint32_t previous = 0;

void onMessage(uint8_t client, WStype_t kind, uint8_t *data, size_t length) {
  if (kind != WStype_TEXT || length > 512) return;
  JsonDocument doc;
  if (deserializeJson(doc, data, length)) return;
  const char *key = doc["key"] | "";
  if (!*key) return;
  Serial.print(key);
  Serial.print(" = ");
  serializeJson(doc["value"], Serial);
  Serial.println();
  ws.sendTXT(client, data, length);
}

void setup() {
  Serial.begin(115200);
  WiFi.mode(WIFI_STA);
  WiFi.begin("YOUR_WIFI_NAME", "YOUR_WIFI_PASSWORD");
  while (WiFi.status() != WL_CONNECTED) delay(250);
  Serial.println(WiFi.localIP());
  ws.begin();
  ws.onEvent(onMessage);
}

void loop() {
  ws.loop();
  if (millis() - previous >= 750) {
    previous = millis();
    String reading = String("{\"rssi\":") + WiFi.RSSI() + "}";
    ws.broadcastTXT(reading);
  }
}
