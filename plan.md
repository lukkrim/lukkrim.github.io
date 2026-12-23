# Site plan

Improvements for lukkrim.github.io. New ideas go at the bottom of the matching section (or under "Ideas" if they don't fit yet). Check them off when they're live.

## Done

- [x] Projects section ("Things I made"): pinned screenshots of Lakeside, Airmail (marked in progress) and three data-viz class projects, with live demo and code links
- [x] GitHub links in Contact and the sidebar
- [x] Clicking the cork board in the room jumps to the projects section
- [x] Day-to-night room: follows the real sun over San Diego (sunrise, midday, golden hour, blue hour, night)
  - [x] Clicking the window skips ahead in time, and loops back to the real time
  - [x] `?time=sunrise|midday|sunset|dusk|night` in the URL to preview each look
  - [x] Greeting shows ☀ while the sun is up; the lamp switches itself on after dark
  - [x] Page background shifts slightly with the time of day
  - [x] Push to the live site
- [x] Fixed the speaker buzz: removed the vinyl crackle layer from the music (also in Lakeside)

## 1. Room colors: real paint, mood from the light

The room is painted purple, so it stays purple in daylight and mornings look flat. Give it real colors and let moonlight make the night blue/indigo.

- [x] Walls: eucalyptus sage `#a7bba3`
- [x] Floor: warm oak planks `#9c7656` (darker than the desk)
- [x] Rug: dusty coral with cream stripes `#e0897c`
- [x] Ceiling and window trim: warm white `#f1e9da`
- [x] Keep the pink lamp, orange cat, yellow name tag and sticky notes as accents
- [x] Retune the night lighting so night stays a cozy deep indigo, close to today's mood
- [x] Compare sunrise, midday, golden hour, blue hour and night side by side before pushing

## 2. New things in the room (one at a time)

Only things that do something or say something about me.

- [x] Wall clock showing the real San Diego time (spins forward when you skip ahead; click it for the time)
- [x] Curtains on the window, maybe swaying a little (oat linen; click one to swish it)
- [x] Record player or speaker: click to play/pause the lofi music (turntable on the desk; spins while music plays)
- [x] Tall leafy plant in the empty right corner (monstera right of the desk; click to water it)
- [x] Small whiteboard with a math scribble (BabyLM idea on the left wall; click to jump to research)
- [x] Click the curtains to close/open them: they slide across the window and the room dims to lamp light (rod moved out so the cat naps behind them)
- [x] Taps on phones now work for everything in the room (clicks check what's under the finger, not the last hover)

## 3. Calm the rest of the page so the room stands out

- [x] ~~Keep the retro window style for one or two signature pieces; set the other sections as plain text~~ Decided against (tried it): every section keeps its retro window box, which keeps the page organized
- [x] Remove the slide-in animation on every section (number count-ups and the budget bar stay)
- [ ] Remove the sparkle trail behind the mouse *(built locally, not live yet)*
- [ ] Say hello once instead of three times (room title, laptop screen, name tag) *(built locally, not live yet)*

## 4. Shorter and easier to get through

The page is about 8,600px tall on desktop and 12,700px on a phone.

- [ ] Make experience bullets expandable *(built locally, not live yet)*
- [ ] Shrink the course grid to one line *(built locally, not live yet)*
- [ ] Shrink the music player to a small pill until someone presses play (it covers text on laptop screens) *(built locally, not live yet)*
- [ ] Let returning visitors skip the boot screen (it only remembers within one browser session now) *(built locally, not live yet)*

## Atrium version (now the front page)

A second version of the site, in the style of a cinematic 3D portfolio: a concrete atrium with a reflecting pool and a skylight, and a glowing particle object that re-forms for each section. It is the default at lukkrim.github.io; the lofi room lives at lukkrim.github.io/room. See README.md for the folder layout.

- [x] Atrium scene built in code (concrete, pool reflections, light shaft, uplights, plants), bloom and film grain
- [x] Particle shapes: tonight's real moon phase, swing, paper plane, record + equalizer, flame over map contours, bicycle, neural net, globe with China → Brooklyn → San Diego arcs, stacked windows, envelope
- [x] HUD: section nav, San Diego clock, callout line from the object to the project title
- [x] Work index: scroll or click through the five projects; project detail view with screenshot, links and next project (`#work/<id>` links open it)
- [x] Research, about, experience (expandable roles), education, community, contact (click to copy email)
- [x] Phone layout and a lighter scene on phones and slower machines; reduced-motion support
- [x] Push to the live site
- [x] Atrium / room switch in both versions (top bar in the atrium, sticker in the room plus the room's links window); the choice is remembered per browser
- [x] Atrium is the default page; the room moved to /room; old /v2 links forward to the front page
- [x] Star instead of moon for the atrium's tab icon and logo (the room keeps its moon)
- [x] Clicking the version you're already on does nothing (no reload, no replayed intro)
- [x] Text fades out at the top and bottom bars instead of sliding under them between sections
- [x] Particles follow the cursor without lag; the scene renders fewer pixels on its own if a laptop can't hold ~45 FPS
- [x] Morphs follow the scroll: each shape is pinned to a scroll position and the gap between sections is the morph itself, scrubbable both ways (the project detail view keeps a timed morph)
- [x] Share card: `shared/og-atrium.jpg` (1200×630, rendered from the scene) plus og/twitter tags, so links show a picture
- [x] Slower, clearer morphs in Work: each project gets more scroll; the shape breaks into chunks, drifts, then gathers into the next
- [x] Work text no longer scrambles: it fades out as the shape breaks apart and fades back in with the next project
- [x] Cursor is now a small light that brightens nearby particles, instead of pushing a big hole through the shape
- [x] Atrium follows San Diego right now: the skylight and its light shaft change with the real sun (night, blue hour, golden hour, daytime), and rain falls through the skylight onto the pool when it's raining there (Open-Meteo, checked every 15 minutes). The bottom bar says which, e.g. "night, clear". Preview with `?time=sunrise|midday|sunset|dusk|night` and `?weather=clear|cloudy|rain`
- [x] Plinth: the leftover blue circle is gone; a lit lens sits in its top and a soft beam rises into the shape, brightening while a shape breaks apart and gathers
- [x] Plants: real clumps of stalks with folded, veined leaves that sway gently (in the shader, no per-frame JS); about 770 leaves on desktop, 425 on phones
- [x] Pool: slow rolling waves, a stronger mirror the flatter you look across it, and glints where waves catch the skylight
- [x] Performance: concrete uses a cheaper lighting model that looks the same (about a third less GPU per frame), which pays for the above; on a slow machine the reflection refreshes every other frame before the resolution drops
- [x] Nav jumps morph once: clicking a section (or a project in the Work list) goes straight from the current shape to the destination's, and the camera heads straight there, instead of flicking through every shape scrolled past. Scrolling by hand mid-jump hands control back to the scroll. Work lands on its first project fully formed
- [x] Click or tap the object: it blows outward in spinning chunks across most of the screen and gathers back over about a second and a half (the cursor turns into a pointer over it)
- [x] Each click also sends a ripple across the pool from the plinth, like a stone dropped in water: a few rings that spread apart and fade, bending the reflections. Quick clicks stack (up to six ripples at once) instead of restarting
- [x] Double-clicking empty space (or the object) no longer selects nearby text; a double click only selects when it lands on the words. Same in the room (shared/select-guard.js, loaded by both)
- [x] ← → or J / K step through the Work projects, and through project pages when one is open
- [x] Research: each cell of the ablation grid lights the part of the net it changes (reweighting: the input side, distillation: the output side)
- [x] Experience: opening a role brings its window of the stack forward and dims the others (newest role = front window)
- [x] Tall sections (Research, Experience) hold their shape until their end is on screen, instead of morphing while you read them
- [x] "Less motion" switch in the bottom bar: no glow or grain, no drifting or swaying, plain morphs, instant jumps. Remembered per browser; on by default when the system asks for reduced motion
- [x] Returning visitors get a quick fade instead of the counting loader, and a shorter intro
- [x] Design cleanup: removed the bracketed all-caps labels above sections ("[ about ]" etc.) and swapped middle dots for commas; Education and Community are plain headings now

### Atrium environment: closing the gap with the reference reel

Compared side by side with the reference portfolio reel (instagram.com/reel/DgmTLxYuoBR), our atrium reads as a shallow box: one wall, a ledge, pillars, then black. The reference reads as a tall courtyard you could walk into. What it has that we lack: layers of depth, height overhead, one strong key light in haze, baked shadows, familiar objects for scale, and specks only where light falls. Goal: absorb those ideas in our own scene (keeping the live San Diego sky and rain, the morph shapes, the plinth and the ripples), not copy it.

Phase A, in code (cheap to run):
- [x] Open the back wall into an opening with a far, hazy building and a few lit windows behind it (a tall bay on the left, a high window on the right, a slab in between)
- [x] A heavy concrete canopy hanging over the object, open in the middle: a square steel collar (channel sections, rounded edges, bolts, hung on steel rods) with a soft square shaft of light below it. Two tinted glass panes close the opening and soften the light; when it rains in San Diego they swing open like gull wings and the rain falls through onto the pool
- [x] Steps down to the pool in front, and wall slabs stepping back at different depths: stepped terraces climb from both sides of the pool to the side walls, planted on top, with a warm lamp in each riser (the moon label moved up and the side gradients got a little deeper so text stays readable over them)
- [x] One cool key light from above-left raking down the walls (with shadows drawn once), soft shafts of moonlight in the haze, and fog that's thicker near the ground with far things fading bluer
- [x] Dust specks only inside light beams, not across the whole screen
- [x] Camera slightly lower, tilted up and a little wider, so the height shows
- [x] Check the frame cost and the phone version (about 14–16 ms GPU per frame at 1280×800 retina, shadows add ~1–1.5 ms; phones skip the shadows)
- [x] Text stays readable over the brighter scene: the object moved off the text in Index, About and Contact, the left side is darker, all text has a soft dark halo, and dim text is a little brighter (contrast measured per section)

Phase B, baked in Blender (most realistic, bigger download):
- [x] Pipeline: the live scene's layout is exported to `blender/atrium-layout.json`; `blender/build_atrium.py` rebuilds it in Blender (`blender/atrium-bake.blend`) with lights in three groups; `blender/bake_atrium.py` joins the concrete, unwraps lightmap UVs and bakes one 2048 lightmap with a layer per channel (R sky, G lamps, B plinth) into `atrium/assets/` (about 5 minutes on the GPU)
- [x] Load the baked concrete on the page: one mesh with the lightmap, each layer tinted live by the sky and lamp colours, the plinth layer swelling with each morph; phones keep the live-lit scene; lightmap as a 240 KB WebP. The roof slabs stay out of the bake so the moonlight reaches the walls as before. About 2 ms less GPU per frame than live lighting
- [x] Model the courtyard and a real branching tree in Blender and bake light and shadows into textures (cheaper to draw than live lights). The tree grows in the back-left planter (a skinned skeleton, ~290 KB) and its ~1,000 leaves are drawn on the page with the same swaying leaf as the other plants; its shadows are baked into the walls
- [x] Bigger, fuller tree like the reference: about 9 m tall with ~3,300 leaves (phones get half); its branches steer around the mezzanine slab, the back wall and the pillars. Fixed: plants on the mezzanine ledge drooped so far their leaves poked through the ceiling below; they now spread out flat
- [x] Pool reflection near the right steps: at a low angle the water mirrored the warm-lit back wall as thin horizontal bands that shimmered with the waves. The reflection is now smeared vertically and softened like real water, and the waves shift it half as much
- [x] Pool edge: the 'dark line across the water' was the unlit side of the far deck between the warm-lit deck top and its warm reflection. The pool now has a light stone coping that overhangs the water a little (baked too), and the reflection is glossy (a wider vertical blur) so edges near the waterline fade instead of banding
- [x] Fit the particles, pool ripples, live sky and rain onto the baked scene; keep the in-code scene as the phone fallback
- [x] Bake the light in separate layers (moonlight/sky, warm lamps, the plinth projector) so the page can still brighten each one live: the plinth glow on the floor and water edge swells during morphs, and day/night still follows San Diego
- [x] Model the plinth properly in Blender (bevels, an overhanging cap with a shadow line, the lens sunk into a square well) so its baked glow, soft shadow under the lip and bounce light read as real

### Atrium: the view out and a few quiet details

The far apartment block reads as a flat grey wall with random lit squares through the narrow bay. Replace it with a San Diego landscape that follows the real sky, and add a few small details that add realism without competing with the particle object.

- [x] View out: layered San Diego hills instead of the far building. Near: dark Torrey pine and eucalyptus silhouettes; middle: rolling hills; far: a mountain ridge (like the Cuyamaca range) fading into haze; a sky gradient behind that follows San Diego's real sky (orange ridge line at sunset, moonlit blue at night) and a few warm lights of hillside homes after dark
  - Live. The far block is gone; the ridge and hills are tall enough to cross the upper windows, which look 10–20° above the horizon. The Research text shade is a little deeper and wider to keep text readable at sunset.
- [x] Trailing vines hanging over the mezzanine edge from the ledge planters, swaying with the other plants
  - Live. Clumps of strands of different lengths on both ledges; they sway from the edge, so the tips move most.
- [x] A few leaves floating on the pool that bob when a click ripple passes under them
  - Live. Eight fallen leaves on the part of the pool the cameras can see; each rides a click ripple up and over and tips with the wave. They hold still in Less motion.
- [ ] Low mist drifting just above the water at night and when it rains *(built locally, not live yet)*
  - Thicker in the rain at any hour, none on a clear day; about 1 ms of GPU per frame on desktop. It holds still in Less motion.
- [ ] A plain concrete bench on the deck, for human scale *(built locally, not live yet)*
  - On the far deck by the right-hand planters, baked in with the rest of the concrete (its shadow is real).

### Site review, 2026-12-22

Three reviews (design and wording, 3D scene and motion, phones/accessibility/loading), with the main findings checked in the code. Each item is marked "built locally, not live yet" until it is pushed.

Scene and motion:
- [ ] Pool reflection: most sections shift the view sideways for the text, and the mirror shifts the wrong way, so part of the water shows a smeared edge (worst in About and Experience) *(built locally, not live yet)*
- [ ] Plants and floating leaves are lit through solid concrete (yellow at night, neon at midday): shorten the uplights' reach and narrow the skylight once the baked concrete has loaded *(built locally, not live yet)*
- [ ] Airmail shape: turn the plane so it reads as a folded paper plane instead of a comet *(built locally, not live yet)*
- [ ] Lakeside shape: tilt the water rings toward the camera so they read as water instead of a flat bar *(built locally, not live yet)*
- [ ] Fire shape: fuller base, separate tongues and a deeper orange *(built locally, not live yet)*
- [ ] Moon shape: no ring (it looks like Saturn), darker craters and seas *(built locally, not live yet)*
- [ ] Contact: frame the whole envelope with the pool and steps; take the wall's round tie-holes off the floor *(built locally, not live yet)*
- [ ] Daytime should look like day, and rain should look grey instead of keeping the sunset colours *(built locally, not live yet)*
- [ ] The glass panes open downward; they should open upward like gull wings *(built locally, not live yet)*
- [ ] Bloom at half size on phones (the setting is there but never takes effect), and as the first step down on slow laptops *(built locally, not live yet)*
- [ ] "Less motion" also stops the dust, specks and light-shaft drift; dust falls at the same speed on every screen; nothing is redrawn while nothing moves *(built locally, not live yet)*

Design and wording:
- [ ] First screen: say what I've done (JD.com, class of 2027, language-model research), add a résumé button, make the moon label smaller *(built locally, not live yet)*
- [ ] Experience: a one-line summary on every role, with the newest one open, so the results show without a click *(built locally, not live yet)*
- [ ] Project pages: "Stack" lists real tools (check each repo) *(built locally, not live yet)*
- [ ] Research: explain what BabyLM is and add the prosody proposal the room and résumé already mention *(built locally, not live yet)*
- [ ] Small labels are too small (9.5–11.5px capitals): bigger, and fewer of them *(built locally, not live yet)*
- [ ] `#work/<project>` links also work when the page is already open *(built locally, not live yet)*
- [ ] Wording: "To index" returns to Work; Lakeside's headline clashes with the lofi room; "about 100M" vs "under 100M" words *(built locally, not live yet)*
- [ ] Room: the music player and version switch cover text *(built locally, not live yet)*

Phones, keyboard, loading and sharing:
- [ ] Phones: the project title and "View project" button sit half faded all the time; keep them fully visible *(built locally, not live yet)*
- [ ] The loader can't get stuck: show the text after a few seconds even if the 3D code hangs, let any key or tap skip it, and never cover the page when JavaScript is off *(built locally, not live yet)*
- [ ] The browser's Back button closes a project page instead of leaving the site *(built locally, not live yet)*
- [ ] Phones and small tablets get a section menu (there is none now, and Contact is 13 screens down) *(built locally, not live yet)*
- [ ] "Next project" on a phone starts at the top of the next project *(built locally, not live yet)*
- [ ] Portrait phones skip downloading the tree they can't see (about half of their download) *(built locally, not live yet)*
- [ ] Load the code files in parallel instead of one after another *(built locally, not live yet)*
- [ ] Bigger tap targets on phones, and Work fits above the iPhone toolbar *(built locally, not live yet)*
- [ ] Screen readers hear "Samson Wan" instead of the scrambled letters; Work gets a real heading and its projects are in the page's HTML *(built locally, not live yet)*
- [ ] Room: choosing "enter quietly" with the keyboard no longer starts the music *(built locally, not live yet)*
- [ ] Room: a share picture and page tags; my name as the main heading *(built locally, not live yet)*
- [ ] Structured data for search, a sitemap and robots.txt, and a "page not found" page *(built locally, not live yet)*
- [ ] Tablets held upright use the phone layout (shape on top, text below), so shapes no longer sit behind the text *(built locally, not live yet)*
- [ ] Daytime: more shade behind the About text and the small labels *(built locally, not live yet)*
- [ ] New share picture for the atrium (the old one showed the ringed moon and the old building) *(built locally, not live yet)*

## Needs something from me

- [x] Résumé PDF at `shared/samson-wan-resume.pdf` (phone number removed), linked from the atrium's Contact and the room's contact window and ★ links
- [ ] Links or screenshots for NoCrastination and SkillTree, for the projects section
- [ ] My own part in each class project and in Airmail/Lakeside, one line each, for the project pages
- [ ] One line each on what NoCrastination and SkillTree are
- [ ] Research status: what has been run so far, if anything
- [ ] Check the honors wording: "Magna Cum Laude" is listed before the June 2027 graduation, and "Provost Honor(s)" is spelled two ways
- [ ] Résumé: no GitHub or website link, no projects, a generic summary, a "Google Docs" skill line, and the 2025 JD role splits across two pages (I only have the PDF here, so this needs the source file)
- [ ] Airmail: list the bugs I've hit, then do a bug-fix and phone-speed pass in the airmail folder

## Ideas

Atrium ideas from the 2026-12-06 brainstorm still open (the rest are done above):

- Project detail: short looping clip instead of a still screenshot (needs a screen recording of each project)
- Phones: tilt the phone to move the camera, instead of the cursor drift (iPhones ask for motion permission first, so it needs a tap-to-enable)
