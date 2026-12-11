import { TRANSITION_FRAMES } from "./theme";

/** Frame em que começa cada cena e duração total (as transições sobrepõem as cenas). */
export function timeline(scenes: { frames: number }[]) {
  const starts: number[] = [];
  let t = 0;
  scenes.forEach((s, i) => {
    starts.push(t);
    t += s.frames - (i < scenes.length - 1 ? TRANSITION_FRAMES : 0);
  });
  return { starts, total: Math.max(1, t) };
}
