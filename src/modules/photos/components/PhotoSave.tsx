'use client';

import { Icon } from '@/components/icons';

import { savePhoto } from './PhotoOpen';

/**
 * The save button on a photo card. It uses the phone's share sheet (Save Image
 * on an iPhone) or a download in the background, so the app never leaves the
 * wall: in the installed app a plain download link had no way back. Without
 * JavaScript the link still downloads the photo.
 */
export function PhotoSave({ photoId, caption }: { photoId: string; caption: string }) {
  return (
    <a
      href={`/api/photos/${photoId}?download=1`}
      download
      onClick={(event) => {
        event.preventDefault();
        void savePhoto(photoId);
      }}
      aria-label={caption ? `Save the photo: ${caption}` : 'Save the photo'}
      title="Save the photo"
      className="pressable hidden size-10 shrink-0 place-items-center rounded-full text-ink hover:bg-canvas min-[360px]:inline-grid"
    >
      <Icon name="download" className="size-5" />
    </a>
  );
}
