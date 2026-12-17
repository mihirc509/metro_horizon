import { useEffect, useState } from 'react';

interface WorldThumbnailImageProps {
  src: string;
  alt: string;
  accent: string;
  className?: string;
}

export function WorldThumbnailImage({
  src,
  alt,
  accent,
  className = '',
}: WorldThumbnailImageProps) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setAttempt(0);
    setFailed(false);
  }, [src]);

  const resolvedSrc = attempt > 0 ? `${src}${src.includes('?') ? '&' : '?'}r=${attempt}` : src;

  return (
    <>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 28% 30%, ${accent}40 0%, rgba(15, 23, 42, 0.92) 68%, rgba(9, 12, 18, 1) 100%)`,
        }}
      />
      {!failed && (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="eager"
          decoding="async"
          onLoad={() => setFailed(false)}
          onError={() => {
            if (attempt < 2) {
              setAttempt((prev) => prev + 1);
            } else {
              setFailed(true);
            }
          }}
          className={className}
        />
      )}
    </>
  );
}
