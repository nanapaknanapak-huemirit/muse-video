import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { assetUrl } from '../lib/asset';

export function HoverVideo({
  src,
  poster,
  className,
  alt = '',
}: {
  src?: string | null;
  poster?: string | null;
  className?: string;
  alt?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (hovered) {
      video.muted = true;
      void video.play().catch(() => undefined);
    } else {
      video.pause();
      try {
        video.currentTime = 0;
      } catch {
        // Metadata may not be loaded yet.
      }
    }
  }, [hovered, src]);

  const showVideo = Boolean(src && hovered && !failed);
  const posterSrc = poster ? assetUrl(poster) : undefined;
  const videoSrc = src ? assetUrl(src) : undefined;

  return (
    <div
      className={clsx('relative h-full w-full overflow-hidden bg-panel-2', className)}
      onMouseEnter={() => {
        if (src) setHovered(true);
      }}
      onMouseLeave={() => setHovered(false)}
    >
      {poster ? (
        <img
          src={posterSrc}
          alt={alt}
          loading="lazy"
          className={clsx(
            'absolute inset-0 h-full w-full object-cover transition duration-500',
            showVideo ? 'scale-105 opacity-0' : 'opacity-100',
          )}
        />
      ) : null}
      {showVideo ? (
        <video
          ref={videoRef}
          src={videoSrc}
          poster={posterSrc}
          muted
          loop
          playsInline
          preload="none"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
    </div>
  );
}
