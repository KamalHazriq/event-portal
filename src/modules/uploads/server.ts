/**
 * Ties an uploaded file to where attendees will find it: a session's poster
 * or a file under a resource. Lays the change over the saved event edits,
 * checks the result against the event file's rules, and only then stores it.
 */
import { revalidatePath } from 'next/cache';

import { getEventConfig, loadFileConfig } from '@/lib/config';
import { mergeConfig, overlayRaw, parseOverlay, serialiseOverlay } from '@/lib/config-overlay';
import { refreshConfigOverlay, storeOverlay } from '@/lib/config-sync';
import { COMING_SOON_URL } from '@/lib/placeholder';

import type { UploadTarget } from './logic';

/** Saves the edit. False when the result would not be a valid event. */
async function save(change: (o: ReturnType<typeof parseOverlay>) => boolean): Promise<boolean> {
  await refreshConfigOverlay(true);
  const overlay = parseOverlay(overlayRaw());
  if (!change(overlay)) return false;
  const raw = serialiseOverlay(overlay);
  const { problems } = mergeConfig(loadFileConfig(), raw);
  if (problems.length > 0) return false;
  await storeOverlay(raw);
  revalidatePath('/', 'layout');
  return true;
}

/** Puts the file where it was meant to go. */
export async function attachUpload(
  target: UploadTarget,
  url: string,
  title: string,
  /**
   * For a speaker photo: whether its background is removed (see SpeakerPhotoInput).
   * For a poster: the name typed for it, such as "Group A: Data for all".
   */
  options: { cutout?: boolean; label?: string } = {},
): Promise<boolean> {
  if (target.kind === 'none') return true;
  // The thank-you photo is a setting, saved by the upload route itself.
  if (target.kind === 'thanks') return false;
  return save((overlay) => {
    if (target.kind === 'speaker') {
      const added = overlay.addedSpeakers?.find((s) => s.id === target.id);
      const photoCutout = options.cutout === true;
      if (added) {
        added.photoPath = url;
        added.photoCutout = photoCutout;
        return true;
      }
      if (!getEventConfig().speakers.some((s) => s.id === target.id)) return false;
      overlay.speakers = {
        ...overlay.speakers,
        [target.id]: { ...overlay.speakers?.[target.id], photoPath: url, photoCutout },
      };
      return true;
    }
    if (target.kind === 'poster') {
      // One more poster for the session, after the ones it has.
      const extra = { url, label: options.label ?? '' };
      const added = overlay.addedSessions?.find((a) => a.session.id === target.id);
      if (added) {
        added.session = {
          ...added.session,
          morePosters: [...(added.session.morePosters ?? []), extra],
        };
        return true;
      }
      const inFile = getEventConfig()
        .days.flatMap((d) => d.sessions)
        .find((s) => s.id === target.id);
      if (!inFile) return false;
      const patch = overlay.sessions?.[target.id];
      const current = patch?.morePosters ?? inFile.morePosters ?? [];
      overlay.sessions = {
        ...overlay.sessions,
        [target.id]: { ...patch, morePosters: [...current, extra] },
      };
      return true;
    }
    if (target.kind === 'session' || target.kind === 'slides') {
      // A poster, or the slides behind the session's "Open the slides" button.
      const field = target.kind === 'slides' ? 'slidesUrl' : 'posterUrl';
      const added = overlay.addedSessions?.find((a) => a.session.id === target.id);
      // A poster's typed name goes with it; an empty one leaves the name as it was.
      const named =
        target.kind === 'session' && options.label ? { posterLabel: options.label } : {};
      if (added) {
        added.session = { ...added.session, [field]: url, ...named };
        return true;
      }
      const inFile = getEventConfig().days.some((d) => d.sessions.some((s) => s.id === target.id));
      if (!inFile) return false;
      overlay.sessions = {
        ...overlay.sessions,
        [target.id]: { ...overlay.sessions?.[target.id], [field]: url, ...named },
      };
      return true;
    }
    const resources = structuredClone(overlay.resources ?? getEventConfig().resources);
    const resource = resources.find((r) => r.id === target.id);
    if (!resource) return false;
    if (target.kind === 'file') {
      const row = resource.files[target.index];
      if (!row) return false;
      row.url = url;
    } else {
      resource.files = [...resource.files, { title: title || 'File', url }];
    }
    overlay.resources = resources;
    return true;
  });
}

/** Takes a removed file's link off every session and resource. */
export async function detachUpload(url: string): Promise<void> {
  await save((overlay) => {
    const config = getEventConfig();
    for (const day of config.days) {
      for (const session of day.sessions) {
        if (session.morePosters?.some((p) => p.url === url)) {
          const kept = session.morePosters.filter((p) => p.url !== url);
          const added = overlay.addedSessions?.find((a) => a.session.id === session.id);
          if (added) added.session.morePosters = kept;
          else
            overlay.sessions = {
              ...overlay.sessions,
              [session.id]: { ...overlay.sessions?.[session.id], morePosters: kept },
            };
        }
        for (const field of ['posterUrl', 'slidesUrl'] as const) {
          if (session[field] !== url) continue;
          const added = overlay.addedSessions?.find((a) => a.session.id === session.id);
          if (added) delete added.session[field];
          else
            overlay.sessions = {
              ...overlay.sessions,
              [session.id]: { ...overlay.sessions?.[session.id], [field]: '' },
            };
        }
      }
    }
    for (const speaker of config.speakers) {
      if (speaker.photoPath !== url) continue;
      const added = overlay.addedSpeakers?.find((s) => s.id === speaker.id);
      if (added) {
        delete added.photoPath;
        delete added.photoCutout;
      } else
        overlay.speakers = {
          ...overlay.speakers,
          [speaker.id]: { ...overlay.speakers?.[speaker.id], photoPath: '', photoCutout: false },
        };
    }
    if (config.resources.some((r) => r.url === url || r.files.some((f) => f.url === url))) {
      overlay.resources = structuredClone(overlay.resources ?? config.resources).map((r) => ({
        ...r,
        url: r.url === url ? COMING_SOON_URL : r.url,
        files: r.files.filter((f) => f.url !== url),
      }));
    }
    return true;
  });
}
