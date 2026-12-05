import { ITEMS } from '../../shared/game.ts';

// A tárgycsempék színei a tárgylistából: .t-<azonosító> { --t1; --t2 }.
const css = Object.entries(ITEMS).map(([id, it]) => `.t-${id} { --t1: ${it.color[0]}; --t2: ${it.color[1]}; }`).join('\n');
const style = document.createElement('style');
style.textContent = css;
document.head.append(style);
