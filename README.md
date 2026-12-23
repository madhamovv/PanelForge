# PanelForge

A local-first dashboard builder for ESP32 and ESP8266. Open index.html in a modern browser or serve the folder with `python3 -m http.server 8000 --bind 127.0.0.1` and open http://127.0.0.1:8000. No build step.

![Rover editor](studio.png)

## Studio

Choose Rover control or Greenhouse, or start a new board. Add widgets from the palette. Tap a widget to edit its label, channel and size. Drag onto another tile to reorder or drag the lower right corner to resize. The desktop grid has six columns. Small screens use two. Run enables the controls. Demo readings are synthetic.

Boards are saved in this browser for this origin. Export JSON for backups. Import adds a separate board. Custom view stores an HTML document including inline CSS and JS with the dashboard. Run preview executes it in an isolated frame without a device bridge. Only preview trusted code.

## Hardware test

1. Install the Arduino core for your board, WebSockets by Markus Sattler and ArduinoJson 7. Open firmware/PanelForge/PanelForge.ino.
2. Set the Wi-Fi credentials locally. Never commit real credentials. Flash and read the board IP from Serial Monitor at 115200 baud.
3. On the same trusted isolated Wi-Fi, open the local app, select Connect and enter ws://BOARD_IP:81/ with your actual IP. HTTPS pages may block plain WebSockets.
4. Watch Signal change on Rover control. Press Run and toggle Headlights. The sketch logs commands to Serial and echoes them. It does not drive hardware.

The example has no authentication or encryption. Keep it off public networks. Use an authenticated WSS gateway for remote use. Implement a device-side timeout and physical stop before connecting motors.

Commands use `{"key":"lights","value":true}` or `{"key":"drive","value":{"x":20,"y":-12}}`. Joystick axes range from -100 to 100 with positive Y up. Release sends zero. Slider and gauge use 0–100. Send telemetry as `{"rpm":1320,"battery":82,"temp":24.5}` or one key/value pair. Charts retain 60 samples.
