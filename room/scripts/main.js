// main.js — entry point. Each feature lives in its own folder; this just starts them in order.
import { LofiRadio } from './audio/lofi.js';
import { initPlayer } from './audio/player.js';
import { initBoot } from './intro/boot.js';
import { initHero } from './hero/hero.js';
import { initStarfield } from './background/starfield.js';
import { initSidebar } from './sidebar/sidebar.js';
import { initResearch } from './sections/research.js';
import { initReveal } from './effects/reveal.js';
import { initSparkles } from './effects/sparkles.js';
import { initDaylight } from '../../shared/daylight.js';

// always start at the top so the camera intro plays from the beginning
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

initDaylight(); // before the room loads, so it starts on the right time of day
const radio = new LofiRadio();

initBoot({ onEnter: (withMusic) => { if (withMusic) radio.play(); } });
initHero({ radio });
initPlayer(radio);
initStarfield();
initSidebar();
initResearch();
initReveal();
initSparkles();
