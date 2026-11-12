/**
 * A photo with numbered pins (kilen d, 12 nov): pin n marks where line n of the instruction applies.
 * Positions are fractions of the image (0..1), so the pins sit right at any size.
 */
export interface ImagePin {
  x: number;
  y: number;
}

interface PinnedImageProps {
  src: string;
  pins?: ImagePin[] | null;
  alt?: string;
  className?: string;
  onImageClick?: (point: ImagePin) => void;
  onPinClick?: (index: number) => void;
}

export function PinMark({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background ring-2 ring-background ${className}`}
    >
      {n}
    </span>
  );
}

export function PinnedImage({ src, pins, alt = "", className = "", onImageClick, onPinClick }: PinnedImageProps) {
  const handleClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!onImageClick) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onImageClick({
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    });
  };

  return (
    <div className="relative inline-block w-full">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onClick={handleClick}
        className={`block w-full ${onImageClick ? "cursor-crosshair" : ""} ${className}`}
      />
      {(pins ?? []).map((pin, i) => (
        <button
          key={i}
          type="button"
          tabIndex={onPinClick ? 0 : -1}
          onClick={onPinClick ? () => onPinClick(i) : undefined}
          className={`absolute -translate-x-1/2 -translate-y-1/2 ${onPinClick ? "" : "pointer-events-none"}`}
          style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
          aria-label={String(i + 1)}
        >
          <PinMark n={i + 1} />
        </button>
      ))}
    </div>
  );
}
