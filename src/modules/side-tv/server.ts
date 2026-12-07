import { getData } from '@/data';

import {
  parseHold,
  parseLoop,
  parseMode,
  SIDE_TV_KEYS,
  type LoopStep,
  type SideTvMode,
  type SideTvView,
} from './logic';

export type SideTvSettings = { mode: SideTvMode; hold: SideTvView; loop: LoopStep[] };

export async function readSideTvSettings(): Promise<SideTvSettings> {
  const data = getData();
  const [mode, hold, loop] = await Promise.all([
    data.settings.get(SIDE_TV_KEYS.mode),
    data.settings.get(SIDE_TV_KEYS.hold),
    data.settings.get(SIDE_TV_KEYS.loop),
  ]);
  return { mode: parseMode(mode), hold: parseHold(hold), loop: parseLoop(loop) };
}
