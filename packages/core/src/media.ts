/** The kinds of media a question, answer option or ending can show. */
export type MediaType = 'image' | 'video' | 'audio';

/**
 * An image, video or audio clip shown with a question (a story scene), an answer option (a choice) or an ending.
 * The library only carries media; the app that renders the survey decides how to show it.
 */
export interface MediaItem {
  /** An `http(s)` URL, a relative path, or a `data:image/…`, `data:video/…` or `data:audio/…` URL. */
  src: string;
  /** Inferred from the file extension of `src` when left out, falling back to `image`. See {@link mediaType}. */
  type?: MediaType;
  /** Text alternative for images, and a label for video and audio. Leave it empty for decorative images. */
  alt?: string;
  /** Shown under the media. */
  caption?: string;
  /** An image shown before a video plays. */
  poster?: string;
  /** Start playing video or audio on its own. Browsers only allow this muted, so autoplaying media starts muted. */
  autoplay?: boolean;
  /** Play video or audio again from the start when it ends. */
  loop?: boolean;
}

const VIDEO = /\.(mp4|m4v|webm|ogv|mov)$/i;
const AUDIO = /\.(mp3|m4a|aac|wav|oga|ogg|opus|flac)$/i;

/** The media item's type: its `type`, or one inferred from `src` (data URL type or file extension), or `image`. */
export function mediaType(item: MediaItem): MediaType {
  if (item.type !== undefined) {
    return item.type;
  }
  const data = /^data:(image|video|audio)\//i.exec(item.src);
  if (data?.[1] !== undefined) {
    return data[1].toLowerCase() as MediaType;
  }
  const path = item.src.split(/[?#]/)[0] ?? '';
  return VIDEO.test(path) ? 'video' : AUDIO.test(path) ? 'audio' : 'image';
}

/**
 * Whether `src` is safe to put in a page: an `http:` or `https:` URL, a relative path, or a `data:` URL for an image,
 * video or audio clip. `javascript:` and other schemes are refused, and so are `data:` URLs of other types (such as
 * `data:text/html` or `data:image/svg+xml`, which can carry scripts). `lintDefinition` reports unsafe sources.
 */
export function isSafeMediaSource(src: string): boolean {
  // Browsers ignore tabs, newlines and other control characters inside a URL, so `java\tscript:` is `javascript:`.
  // eslint-disable-next-line no-control-regex -- matching control characters is the point
  const value = src.replace(/[\u0000-\u0020]/g, '');
  if (value === '') {
    return false;
  }
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase();
  if (scheme === undefined) {
    return true;
  }
  if (scheme === 'http' || scheme === 'https') {
    return true;
  }
  return scheme === 'data' && /^data:(image\/(png|jpe?g|gif|webp|avif)|video\/[a-z0-9.+-]+|audio\/[a-z0-9.+-]+)[;,]/i.test(value);
}

/** Accepts one media item or a list, as authors write them, and returns a copied list. */
export function mediaList(media: MediaItem | MediaItem[] | undefined): MediaItem[] | undefined {
  if (media === undefined) {
    return undefined;
  }
  return (Array.isArray(media) ? media : [media]).map((item) => ({ ...item }));
}
