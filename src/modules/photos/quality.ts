/**
 * Photos are kept sharp (HIGH_QUALITY, about 2 to 3 MB each) wherever they
 * are stored, now the database has room for them. Set PHOTO_QUALITY=standard
 * to go back to the smaller size (about 0.7 MB) if storage runs short.
 */
export function photosInHighQuality(): boolean {
  return process.env.PHOTO_QUALITY !== 'standard';
}
