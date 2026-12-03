# Galeheart Rally

Original sky-courier racing game. Node/Socket.IO serves a Three.js computer game
and a shared browser phone controller over local HTTPS. See README.md.

## Layout

- public/: original launcher and modern Gamepad/Motion phone controller.
- games/galeheart-rally/: racing rules, route, renderer, audio and tests.
- core/: shared calibrated motion math and relay client.
- assets/galeheart-rally/: original Blender exports, portraits and synthesized audio.
- art/source/: editable Blender files.
- scripts/: original asset and audio builders plus certificate helper.

## Required behavior

Sensors need HTTPS and user permission. Never send orientation as volatile
Socket.IO packets. Preserve calibrated device-frame steering rather than raw
Euler-angle mapping. Touch input must not require sensor permission. Keep
long-press selection/callouts disabled without breaking multi-touch. Rebuild
course geometry from the same route used by physics. Preserve LICENSE and NOTICE.

## Working agreement

Commit directly to main — no feature branches, no PRs. Commit only when asked.

## Circuits and actions

Each Race owns an immutable circuit from track.js. Keep physics independent of the currently displayed circuit. Renderer geometry, exposed edges, launch zones, moving hazards, previews and minimap must read the same circuit definition. Falling/rescue must never advance checkpoints or grant a lap. Power-up scenarios in action-visual.mjs intentionally use fixtures; action-review.mjs drives full circuits through actual input. Preserve both checks when changing action behavior.

## Local multiplayer

Support one to four human slots in an eight-racer field. Packet slot and public identity come from the server, never the submitted payload. Reconnect tokens remain private; public player IDs must change when an expired slot is reused. A late newcomer cannot control a locked race member. Do not compress or reorder active player slots. Each player owns a WheelInput and independent fixed-step input and item queue. Finish only after every human racer has crossed the line, then settle CPU standings. Preserve solo mode and the same QR flow. Split views share the same scene and simulation, with per-player HUD and targeted feedback.

Gamertags are server-sanitized cosmetic labels, not identity. Use textContent for user names. Only the current controller socket may rename its own slot; renaming must not reset readiness or inputs. Keep text editing enabled on the name input while controller holds remain unselectable. The name follows the phone's private reconnect token.

Effekseer effects are optional presentation. They must never block race loading or advance once per camera. Restore Three.js state after native drawing and re-enable scissor testing before every split view. Preserve the tested fallback for runtime/asset download failure. Keep active effects bounded and original effect sources editable. Jolt remains an isolated development evaluation until complete-race handling and arcade actions are proven; do not silently enable it in production.
