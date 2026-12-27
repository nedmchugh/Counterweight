import { initRubble } from '../sim/castle';
import { endlessLevel } from './endless';

/** Finding a fair siege takes a second or two, so it is done away from the main thread. */
self.addEventListener('message', (e: MessageEvent<{ seed: number; round: number }>) => {
  void initRubble().then(() => self.postMessage(endlessLevel(e.data.seed, e.data.round)));
});
