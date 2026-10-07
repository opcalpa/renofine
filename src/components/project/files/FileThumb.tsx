import { useState, type ReactNode } from "react";

interface FileThumbProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallback: ReactNode;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}

/**
 * An image thumbnail that degrades to an icon.
 *
 * Thumbnails are the original image scaled by the browser: Supabase image
 * transforms answer 403 FeatureNotEnabled on this plan, and an `<img>` with no
 * fallback rendered the alt text — a broken-image glyph and a fragment of the
 * file name — in every row. Lazy so a folder of photos loads only what shows.
 */
export function FileThumb({ src, alt, className, fallback, onClick, title }: FileThumbProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) return <>{fallback}</>;
  return (
    <img
      src={src}
      alt=""
      aria-label={alt}
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => setFailedSrc(src)}
      onClick={onClick}
      title={title}
    />
  );
}
