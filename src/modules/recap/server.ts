import { getData } from '@/data';
import { getEventConfig } from '@/lib/config';
import { buildAgenda } from '@/modules/schedule/logic';

import { looksLikeImage, postersOf, recapDays, type RecapDay } from './logic';

/** The address an upload is served at: /files/<id>. */
const UPLOAD_PATH = /^\/files\/([^/?#]+)/;

/** Days with session summary posters that are pictures (PDF posters are left out). */
export async function loadRecap(): Promise<RecapDay[]> {
  const agenda = buildAgenda(getEventConfig());
  const hasUploads = agenda.sessions.some((s) => postersOf(s).some((p) => UPLOAD_PATH.test(p.url)));
  const types = new Map<string, string>();
  if (hasUploads) {
    for (const upload of await getData().uploads.list()) types.set(upload.id, upload.mime);
  }
  return recapDays(agenda, (url) => {
    const id = UPLOAD_PATH.exec(url)?.[1];
    if (id) return (types.get(id) ?? '').startsWith('image/');
    return looksLikeImage(url);
  });
}
