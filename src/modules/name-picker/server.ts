/**
 * Server only. The name picker's screen starts clean each time it is put on
 * the projector: the names from the last round are not shown again. Who has
 * been picked (so nobody goes twice) and the log stay as they are.
 */
import { getData } from '@/data';

import { parsePickerState, PICKER_KEY } from './logic';

export async function clearPickerScreen(): Promise<void> {
  const data = getData();
  const state = parsePickerState(await data.settings.get(PICKER_KEY));
  if (!state.latest) return;
  await data.settings.set(PICKER_KEY, JSON.stringify({ ...state, latest: null }));
}
