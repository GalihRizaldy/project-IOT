#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include <Adafruit_Sensor.h>
#include <DHT.h>
#include <DHT_U.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// --- KONFIGURASI WIFI & MQTT ---
const char* ssid = "BEM 2025";
const char* password = "12345678";
const char* mqtt_server = "18.140.238.101";
const char* mqtt_user = "user_iot";
const char* mqtt_pass = "rizaldy123";

// --- DEFINISI PIN ---
#define DHTPIN 13       // Pin D7 di NodeMCU
#define DHTTYPE DHT11
#define TRIG_PIN 14     // Pin D5 di NodeMCU
#define ECHO_PIN 12     // Pin D6 di NodeMCU

DHT_Unified dht(DHTPIN, DHTTYPE);
WiFiClient espClient;
PubSubClient client(espClient);
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup_wifi() {
  delay(10);
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("WiFi Connecting");
  
  WiFi.begin(ssid, password);
  
  int i = 0;
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    // Animasi titik-titik di baris kedua LCD
    lcd.setCursor(i % 16, 1);
    lcd.print(".");
    i++;
  }
  
  lcd.clear();
  lcd.print("WiFi Connected!");
  delay(1000); // Jeda agar tulisan terbaca
}

void reconnect() {
  while (!client.connected()) {
    lcd.clear();
    lcd.print("Connecting MQTT");
    
    if (client.connect("ESP8266_Unified_Combo", mqtt_user, mqtt_pass)) {
      lcd.clear();
      lcd.print("MQTT Connected!");
      delay(1000);
    } else {
      lcd.setCursor(0, 1);
      lcd.print("Retry in 3s...");
      delay(3000);
    }
  }
}

long getDistance() {
  long duration, distance;
  // Coba baca sampai 3 kali jika 0 agar lebih stabil (Retry Logic)
  for (int i = 0; i < 3; i++) {
    digitalWrite(TRIG_PIN, LOW);
    delayMicroseconds(2);
    digitalWrite(TRIG_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(TRIG_PIN, LOW);
    
    // Tambahkan timeout 30ms (sekitar 5m) agar tidak hang jika sensor error
    duration = pulseIn(ECHO_PIN, HIGH, 30000); 
    distance = duration * 0.034 / 2;
    
    // Filter hasil yang valid (non-zero dan masuk akal)
    if (distance > 0 && distance < 500) {
      return distance;
    }
    delay(20); // Jeda singkat sebelum coba lagi
  }
  return 0; // Kembalikan 0 jika 3x gagal
}

void setup() {
  Serial.begin(9600); // Samakan dengan baudrate yang berhasil tadi
  dht.begin();
  lcd.init();
  lcd.backlight();
  
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  setup_wifi();
  client.setServer(mqtt_server, 1883);
}

void loop() {
  if (!client.connected()) reconnect();
  client.loop();

  static unsigned long lastMsg = 0;
  if (millis() - lastMsg > 2000) { // Kirim data setiap 2 detik
    lastMsg = millis();

    // Baca DHT Unified
    sensors_event_t t_event, h_event;
    dht.temperature().getEvent(&t_event);
    dht.humidity().getEvent(&h_event);
    
    // Baca Jarak
    long jarak = getDistance();
    
    // Baca RSSI (Sinyal WiFi)
    long rssi = WiFi.RSSI();

    // Variabel tampilan
    String tStr = "--";
    String hStr = "--";
    bool dhtSuccess = false;

    if (isnan(t_event.temperature) || isnan(h_event.relative_humidity)) {
      Serial.println("Gagal baca DHT!");
      tStr = "Err";
      hStr = "Err";
    } else {
      tStr = String(t_event.temperature, 1);
      hStr = String(h_event.relative_humidity, 0);
      dhtSuccess = true;
    }

    // Tampilkan di LCD (Selalu update, meskipun DHT error)
    lcd.clear();
    lcd.setCursor(0, 0);
    lcd.print("T:" + tStr + "C H:" + hStr + "%");
    lcd.setCursor(0, 1);
    lcd.print("D:" + String(jarak) + "cm S:" + String(rssi));

    // Kirim Data ke Server (Hanya jika DHT aman, atau sesuaikan jika ingin kirim partial)
    if (dhtSuccess) {
      char msg[120];
      snprintf(msg, 120, "{\"temp\":%.1f,\"hum\":%.1f,\"dist\":%ld,\"rssi\":%ld}", 
               t_event.temperature, h_event.relative_humidity, jarak, rssi);
      
      client.publish("vps/sensor/data", msg);
      Serial.print("Data Terkirim: ");
      Serial.println(msg);
    }
  }
}