# Wallbreak 5v5

A round-based tactical shooter for the browser. Attackers plant a bomb, defenders stop them, and walls, floors and furniture break.

- **Modes:** Bomb (plant or defuse, first to 4 rounds) and Area control (one point, players return after 5 seconds, first to 150 points).
- **Maps:** Parliament (New Delhi), Coimbatore Junction and Border Ridge, an invented mountain border post for area control only. The outsides of the first two echo the real places. The room layouts are invented. A third location is planned from photos.
- **Players:** up to 10. Bots fill every empty place.
- **Online:** one player opens a room and shares the 5-character code. That player's browser runs the match, so they need to keep the page open.

## Run it

There is nothing to build. Serve the folder and open it in Chrome or Edge:

    npx http-server .

To put it online with GitHub Pages, use Settings > Pages > Deploy from a branch > `main` / root.

## How online play works

PeerJS (its free public service) introduces the browsers, then they talk directly over WebRTC. Some office, college and mobile networks block direct connections.
The host decides rounds, damage and breakage. Each player's own browser reports their movement and hits, so this suits games between friends, not strangers.

## Files

| File | What it holds |
| --- | --- |
| `js/world.js` | Rooms, breakable pieces, collision, pathfinding, baked light |
| `js/maps.js`, `js/props.js` | Map layouts, scenery and furniture |
| `js/game.js` | Weapons, rules, damage and events |
| `js/touch.js` | on-screen controls for phones and tablets |
| `js/player.js`, `js/bots.js` | The local player and the computer players |
| `js/net.js` | Online rooms |
| `js/relay.js` | Backup route for rooms, through a free public MQTT service, encrypted with a key made from the room code |
| `js/engine.js`, `js/tex.js`, `js/models.js` | Drawing, textures, models and sound |
| `js/storm.js` | Rain, snow, wet ground, fires, street lamps and lightning. Switch it off in Settings, Weather |
| `js/phys.js` | Rubble, falling bodies, dropped guns, spent cartridges and blast push. `test/phys.js` checks it |
| `js/post.js` | Contact shadows, glow, colour and sharpening |
| `assets/`, `tools/` | Photo surfaces, skies and guns, and the scripts that build them |
| `js/ui.js`, `js/main.js` | Menus, display and the frame loop |
| `test/` | Browser tests, run with Playwright against a local server on port 8123 |

Uses [three.js](https://threejs.org) r160 and [PeerJS](https://peerjs.com) 1.5.4, both MIT licensed.

## Art credits

- Guns: [AAA Weapon Pack](https://github.com/jaineil32624/AAA-Weapon-Pack) by Jaineil Rana (Jaking Company), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: folding sights removed, meshes simplified, textures shrunk and joined.
- Surfaces: [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0. `tools/surfaces.py` lists each one.
- Skies: Poly Haven, CC0.
