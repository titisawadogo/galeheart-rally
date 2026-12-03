# Galeheart Rally

Race across floating harbor bridges, sandstone switchbacks, and moonlit gardens in an eight-kart field. One computer runs the race. Up to four people can join on the same Wi-Fi and use their phones as wireless gamepads. Solo players can also use the keyboard.

![Galeheart Rally launcher with the local pairing panel](docs/screenshots/launcher.jpg)

## Install and start

On the host computer, install Node.js 22 or newer with npm. From Terminal, run the following once. The game includes its models, music, tracks, and effects.

```sh
git clone https://github.com/titisawadogo/galeheart-rally.git
cd galeheart-rally
npm ci
npm start
```

Open the **Launcher** address printed in Terminal, normally `https://localhost:8443/`. Leave Terminal running during the race. For future sessions, run `npm start` from the same folder. Press **Ctrl+C** in that terminal to stop the server.

## Join from a phone

1. Connect the computer and each phone to the same Wi-Fi. Open the computer’s launcher and scan **its live QR code** with the phone camera. The screenshot above uses an example address. You can also type the **Phone remote** address printed in Terminal into the phone browser.
2. Enter your gamertag and tap **Join race**, then **Open gamepad**. The first phone gets P1, the next gets P2, up to P4. Your player number and name appear together. Everything runs in the browser.
3. Hold the phone **sideways with the stick on your left**. If portrait orientation lock is on, turn the top of the phone to your left. The gamepad draws sideways even when the browser stays portrait-locked. Keep the controller tab open.
4. P1 taps **A** to open the race on the computer. Each player moves their stick to choose a courier and taps **A** to ready up. Once everyone is ready, P1 uses **up/down** to select the circuit and **left/right** to choose one or three laps, then taps **A** to start.

![Landscape phone controller showing the left thumbstick, four racing buttons, Home, and Pause](docs/screenshots/controller-landscape.png)

## Drive

| Action | Phone | Keyboard |
| --- | --- | --- |
| Steer | Move the left stick left or right | Left / right arrows |
| Accelerate | Hold **A** | Hold **Z** |
| Brake or reverse | Hold **B** | Hold **X** |
| Drift and boost | Hold **Y** while turning, then release it after charging | Hold and release **Shift** while turning |
| Use a collected power | Tap **X** | **Space** |
| Choose and confirm | Move the stick, then tap **A** | Arrow keys, then **Enter** |
| Pause or resume | Tap **Pause**, then **A** to resume | **Escape**, then **Enter** |

Look for turquoise prisms to collect powers. Amber cells raise your normal top speed. Start a drift before a bend, ease the stick back as you approach the exit, and release **Y** for a boost.

![Eight sky couriers racing through Sunforge Canyon](docs/screenshots/sunforge-canyon.jpg)

## Connection help

- **Phone cannot connect.** Open the current Phone remote address on the phone. The computer’s localhost address only works on the computer. Guest Wi-Fi and some VPNs block connections between devices.
- **Browser shows a certificate warning.** The local server uses OpenSSL to create a self-signed development certificate. Check the address against your own Terminal. For touch-only play on a trusted home network, you can instead stop the server and run `HTTP=1 npm start` on macOS or Linux, then scan the new QR code.
- **Port 8443 is busy.** Check whether the launcher is already running. You can reuse that session or stop it in the terminal where you started it. To use another port on macOS or Linux, run `PORT=8444 npm start`.

## Development and credits

The game uses Three.js for graphics and Node.js, Express, and Socket.IO for the local server and controller relay. The host simulates all eight racers. With multiple players, each phone controls one kart and the computer renders split screen.

Run `npm test` for the simulation, controller, and relay tests. With Google Chrome installed and a local server running, `npm run test:browser` exercises pairing, sideways touch steering, and a complete race. Editable Blender scenes are in `art/source/`. Blender is optional for playing. The circuit and handling design is documented in [design.md](design.md).

The game code is released under the [MIT License](LICENSE) and builds on Patrick Sun’s OpenWii. The project includes credited CC0 assets from Kay Lousberg, Kenney, PamNawi, and Greg Zaal / Poly Haven, plus the MIT-licensed Effekseer runtime. See the [notices](NOTICE.md) and [asset manifest](assets/galeheart-rally/provenance.json) for individual credits and licenses.
