import { isSafeMediaSource, type Cover } from 'survey-skipper';
import { ILLUSTRATIONS, illustrationUrl, resolveCover, suggestCovers, type CoverTopic } from './covers';

/**
 * A survey's cover picture: its own image, its named illustration, or (when it has neither) the built-in
 * illustration that best fits its title and description. Unsafe image sources fall back to the suggestion.
 */
export function SurveyCover({ cover, topic, className }: { cover: Cover | undefined; topic: CoverTopic; className?: string }) {
  const safe = cover?.src !== undefined && !isSafeMediaSource(cover.src) ? { ...cover, src: undefined } : cover;
  const shown = resolveCover(safe, topic);
  return (
    <img
      className={['cover', className].filter(Boolean).join(' ')}
      src={shown.src}
      alt={shown.alt}
      width={320}
      height={160}
      loading="lazy"
      decoding="async"
      data-illustration={shown.illustration}
    />
  );
}

/**
 * The builder's cover picker: suggestions for the survey's topic, every built-in illustration, or an image URL of
 * the creator's own. "Automatic" leaves `cover` out, so lists show the best suggestion as the survey changes.
 */
export function CoverPicker({ value, topic, onChange }: { value: Cover | undefined; topic: CoverTopic; onChange: (cover: Cover | undefined) => void }) {
  const suggested = suggestCovers(topic, 3);
  const chosen = value?.src ? undefined : value?.illustration;
  const pick = (name: string | undefined) => {
    onChange(name === undefined ? undefined : { illustration: name, ...(value?.alt ? { alt: value.alt } : {}) });
  };
  const choice = (name: string, label: string, url: string) => (
    <button
      key={name}
      type="button"
      className="cover-choice"
      aria-pressed={chosen === name}
      title={label}
      onClick={() => { pick(name); }}
    >
      <img src={url} alt="" width={96} height={48} />
      <span>{label}</span>
    </button>
  );
  return (
    <div className="cover-picker">
      <SurveyCover cover={value} topic={topic} className="cover-preview" />
      <div>
        <h4>Suggested for this survey</h4>
        <div className="cover-choices">
          <button type="button" className="cover-choice auto" aria-pressed={value === undefined} onClick={() => { pick(undefined); }}>
            <span className="auto-mark" aria-hidden="true">✨</span>
            <span>Automatic</span>
          </button>
          {suggested.map((i) => choice(i.name, i.label, illustrationUrl(i)))}
        </div>
        <details>
          <summary>All illustrations</summary>
          <div className="cover-choices">{ILLUSTRATIONS.map((i) => choice(i.name, i.label, illustrationUrl(i)))}</div>
        </details>
        <div className="cover-own">
          <label>
            <span>Or your own image URL</span>
            <input
              type="url"
              placeholder="https://example.com/cover.jpg"
              value={value?.src ?? ''}
              onChange={(e) => {
                const src = e.target.value;
                onChange(src === '' ? (value?.illustration ? { illustration: value.illustration, ...(value.alt ? { alt: value.alt } : {}) } : undefined) : { src, ...(value?.alt ? { alt: value.alt } : {}) });
              }}
            />
          </label>
          {value?.src ? <AltField src={value.src} alt={value.alt} onChange={onChange} /> : null}
        </div>
      </div>
    </div>
  );
}

function AltField({ src, alt, onChange }: { src: string; alt: string | undefined; onChange: (cover: Cover) => void }) {
  return (
    <label>
      <span>Image description (alt text)</span>
      <input value={alt ?? ''} onChange={(e) => { onChange({ src, ...(e.target.value ? { alt: e.target.value } : {}) }); }} />
    </label>
  );
}
