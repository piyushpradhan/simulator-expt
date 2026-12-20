# Flatmates

A 2D side-view pixel-art life sim set on a rainy street at night. You rent a furnished flat in a small brick building, do odd jobs for credits, buy furniture and lights to decorate, save up to buy your flat, and pay into community projects that change the street for everyone.

## What's in it

- One building in cross-section: a lamp shop and a noodle bar on the ground floor, four flats above, a roof on top, plus the street around it (bus stop, mural wall, empty lot, community board, laundromat).
- Characters about 60 px tall, drawn in code from pixel grids with hue-shifted colour ramps.
- Lighting done by hand in Canvas 2D: albedo multiplied by a light map, glowing signs and windows, bloom, rim light on people, rain, and a wet road that mirrors the scene.
- Jobs: noodle-bar shifts, parcel deliveries, sweeping, watering the roof plants and fixing a flickering street lamp. Energy, hunger and fun change how much you earn.
- A shop with 12 items you can place in your flat, rent every game day, and buying your flat outright.
- Shared play: on its claude.ai page, each player gets their own flat and saved progress, sees who else is online, and funds three street projects together (a mural, a roof garden and a pocket park).
- Three camera views: Close, Medium and Wide.

## Running it

The game is plain ES modules with no build step. Serve the folder and open it in a browser:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

Shared saves and live neighbours use the claude.ai artifact runtime (`window.claude`), which is only there when the game runs as a claude.ai page. Anywhere else it runs as a single-player game and saves to the browser's local storage.

## Files

- `index.html`: page, HUD and styles
- `game.js`: movement, jobs, economy, decorating, shared state and the main loop
- `world.js`: layout, items, prices, time of day and save-data checks
- `art.js`: the environment, furniture and street, drawn in code
- `sprites.js`: the characters
- `render.js`: the lighting compositor
- `net.js`: shared data and presence on claude.ai

## Credits

The art technique follows guidance from three pixel-art skills on GitHub. No files from them are included here:

- `pixel-art-code` from [paean-ai/deeptide](https://github.com/paean-ai/deeptide)
- `pixel-art` from [omer-metin/skills-for-antigravity](https://github.com/omer-metin/skills-for-antigravity)
- `pixel-art-professional` from [willibrandon/pixel-plugin](https://github.com/willibrandon/pixel-plugin)

All art, characters, names and signs in the game are original.
