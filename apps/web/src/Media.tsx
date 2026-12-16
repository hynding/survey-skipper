import { isSafeMediaSource, mediaType, type MediaItem } from 'survey-skipper';

/**
 * One image, video or audio clip. Sources that are not safe to put in a page (see `isSafeMediaSource`) are not
 * rendered at all. Autoplaying media starts muted, because browsers block autoplay with sound.
 */
export function Media({ item, className }: { item: MediaItem; className?: string }) {
  if (!isSafeMediaSource(item.src)) {
    return null;
  }
  const poster = item.poster !== undefined && isSafeMediaSource(item.poster) ? item.poster : undefined;
  const type = mediaType(item);
  const play = { autoPlay: item.autoplay === true, muted: item.autoplay === true, loop: item.loop === true };
  let body;
  if (type === 'video') {
    body = <video src={item.src} poster={poster} controls playsInline preload="metadata" aria-label={item.alt || undefined} {...play} />;
  } else if (type === 'audio') {
    body = <audio src={item.src} controls preload="metadata" aria-label={item.alt || 'Audio'} {...play} />;
  } else {
    // An empty alt marks a decorative image, which screen readers skip.
    body = <img src={item.src} alt={item.alt ?? ''} loading="lazy" decoding="async" />;
  }
  return (
    <figure className={['media', `media-${type}`, className].filter(Boolean).join(' ')}>
      {body}
      {item.caption ? <figcaption>{item.caption}</figcaption> : null}
    </figure>
  );
}

/** A question's or ending's media, in order. */
export function MediaList({ media }: { media: MediaItem | MediaItem[] | undefined }) {
  const list = media === undefined ? [] : Array.isArray(media) ? media : [media];
  if (list.length === 0) {
    return null;
  }
  return (
    <div className="media-list">
      {list.map((item, i) => <Media key={`${String(i)}-${item.src}`} item={item} />)}
    </div>
  );
}
