# lukkrim.github.io

Samson Wan's personal site, in two versions that share the same content.
Static files, no build step; GitHub Pages serves `main` as is.

| URL | Version |
|-----|---------|
| `/` | **Atrium** (default): dark concrete atrium, morphing particle object (three.js) |
| `/room/` | **Lofi room**: cozy day-to-night room, retro window boxes, generative lofi |
| `/v2/` | Old link to the atrium; forwards to `/` |

A switch in each version moves between them. The visitor's choice is saved in
`localStorage` (`samson-site:version`), so someone who picks the room lands on
`/room/` the next time they open `/`. Links with a `#hash` always open the atrium.

## Layout

```
index.html            atrium page (the front door)
atrium/
  css/atrium.css
  js/main.js          page wiring: sections, HUD, callout, project detail
  js/stage.js         renderer, camera moves, bloom/film post
  js/atrium.js        the building: concrete, pool, light shaft, plants
  js/particles.js     the morphing point cloud
  js/shapes.js        one point-cloud shape per section/project
  js/land-mask.js     where the land is, for the globe in About
  js/content.js       project data
  js/sky.js           skylight colour and rain from San Diego's real sun and weather
room/
  index.html          lofi room page
  styles/             base/, components/, layout/, sections/
  scripts/            room/ (three.js scene + props), intro/ (boot screen, where the page opens), audio/, hero/, ...
shared/
  theme.js            version switch + remembered choice (both pages load it)
  daylight.js         where the sun is over San Diego right now (both versions use it)
  weather.js          rain and cloud over San Diego right now (both versions use it)
  projects/           project screenshots used by both versions
  og-atrium.jpg       share card shown when the site is linked (rendered from the atrium scene)
  og-room.jpg         the same for the lofi room
v2/index.html         redirect to /
404.html              shown for any address that doesn't exist
robots.txt, sitemap.xml   for search engines
plan.md               to-do list for the site
```

## Run locally

```
python3 -m http.server 5180
```

Then open http://localhost:5180/ (atrium) or http://localhost:5180/room/.
Add `?debug` to the atrium URL to expose `window.__stage` for testing.
Both versions take `?time=sunrise|midday|sunset|dusk|night` and `?weather=clear|cloudy|rain`.
