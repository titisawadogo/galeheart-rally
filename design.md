# Galeheart Rally design system

An original sky-courier race through a sunlit working harbor. The game world and the courier lead every screen; menus exist to choose, connect and race.

- Materials: teal enamel, warm brass, canvas, dark leather, limestone. Amber marks the primary action and the selected courier. Warm ivory text on deep harbor teal. Interface palettes live in CSS tokens.
- Type: Avenir Next for controls, Avenir Next Condensed for the game title and racer name, with local sans-serif fallbacks. No remote font dependency.
- Layout: a title screen, prominent Play action and visible phone pairing; a large rendered courier with a quiet roster strip. No feature cards, numbered marketing steps, slogans or fake stats.
- Each rider has a silhouette you can recognize from the chase camera. Look for Veya’s split scarf, Orro’s exhaust and toolbox, Nessa’s leaf vanes, Cael’s swept wings, Lumi’s lanterns, Brin’s cable drums, Suri’s chart rolls and Tavi’s pennant.
- Feedback follows actions: the driver leans into turns, tires mark a drift, impacts throw sparks, landings disturb air. Effects use fixed pools. Camera impact motion respects reduced-motion preferences.
- The phone remains a controller. Touch never asks for sensor access. Sensor mode keeps device-frame calibration and explicit permission. Multi-touch holds suppress text selection, dragging and context menus.

## Provenance and limits

The eight riders adapt five KayKit Adventurers bases to seated driving rigs. Their gear and karts are built in Blender. Kenney ships and docks sit beside locally modeled hoists and stalls, and PamNawi’s painted tiles surface the harbor road. All three skies use the credited Poly Haven panorama with circuit-specific grading. Title artwork and portraits are captures of the game. See NOTICE.md for credits.

Sunforge Canyon follows terraced sandstone and spires. Moonveil Gardens winds around planted hills and pavilions. Each track has a distinct key light, enamel signs and alternating apex kerbs. Drift tire scrub follows the difference between the kart’s heading and its direction of travel.

Development references from the [GameDev Agent Skills catalog](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) include Create Game Assets, Three.js Materials & Lighting, and Physics Tuning.

Art workflow guidance: Character Artist in https://github.com/arjun988/blender-skills. Interface guidance and automated checks: Hallmark in https://github.com/nutlope/hallmark. These are workflow references, not evidence of a particular production quality.

This remains a stylized browser game. The geometry is authored programmatically, with rigid garment weights and Drive/Celebrate clips; it does not have hand-sculpted production faces, facial animation, or finished studio character animation. A future art pass should improve anatomy, hair, expression and terrain silhouette against the concept, then test actual iPhone play.

## Circuits and action systems

The simulation owns a circuit instance. Track geometry, AI, map previews, boost pads, pickups, exposed edges and ramps read that same definition in `track.js`. Changing the displayed course does not alter another race instance. Harbor retains the original Blender scenery; all road surfaces and advanced-course scenery are constructed from the shared circuit data in `circuit-world.js`.

- Lanternwind Harbor: the original route, with an exposed bridge edge and a launch ramp.
- Sunforge Canyon: longer cliff switchbacks, two jump zones, exposed ridges and moving wind bells.
- Moonveil Gardens: two separated overpasses, terraced bends, a flight section and moving wind bells. Centerline crossing clearance is tested.

A fall stops route progress. Gravity and forward inertia continue for 1.3 seconds, then a courier drone lifts the kart to its last safe road position over 0.9 seconds. The clock continues, two cells are lost, and short immunity prevents repeated hits during recovery. No checkpoint is awarded by rescue.

Animation layers over the Blender driving rig: steering anticipation, drift lean, ballistic launch pitch, landing compression, a throw gesture, hit recoil, fall tumble and rescue. These are procedural game poses, not newly hand-animated Blender clips. Impacts, shockwaves, skids and debris use bounded pools.

Nine original item presentations: Tether mine, Arc ricochet, Paperwing seeker, Gale rush, Mirage veil, Tempest bell, Aegis bloom, Cyclone mantle and Sonic crest. Shield blocks one hit; cyclone gathers cells and repels nearby opponents; sonic crest clears projectiles and hits nearby racers. Inventory icons render the actual power models. Active effects display their remaining time. Seekers and storms show incoming warnings.

Kartboard (https://kartboard.makio.io/) informed the desired pacing, action readability and varied-course presentation. No Kartboard code, sounds, branding or art was imported.

## Local party presentation

The lobby shows each connected player, their chosen courier and ready state. Portrait ownership is explicit and couriers cannot be duplicated. P1 controls the shared circuit choice after everyone confirms. Pairing remains available inside the lobby. Use amber, mint, rose and pale green as functional P1-P4 identifiers. Two-player views sit side by side; three-player mode uses the remaining quadrant for standings; four-player mode uses equal quadrants. HUD elements belong to their viewport. Pause and final standings are shared.

The phone's first join asks for a short gamertag. Keep the field editable and readable at 16px; driving controls retain their hold protections. Player number and color stay alongside the name across the phone, lobby, race and results. Lobby chips use two lines: human identity first, courier/readiness second. Courier names remain part of character selection. Names are plain text, with ellipsis for narrow views and full values in editing.

Action effects use original wind crescents, slivers, glints, leaf shapes and a fine shockwave ring authored under art/effects. Effekseer supplies playback; its sample artwork is not included. Brightness and density must preserve the road, rival silhouettes and player HUD. Physical camera shake still respects reduced-motion preferences.
