import { useEffect, useState } from 'react';

export interface MediaThumbProps {
  /** A stored picture's address, or the file the shop has just chosen. */
  source: string | File;
  alt: string;
}

/**
 * One 7rem square of a photo. A chosen file is shown through an object URL,
 * revoked on unmount: a 6 MB photo read into a data URL is 8 MB of React state
 * for a thumbnail (the reason `ImageField` does the same).
 */
export function MediaThumb({ source, alt }: MediaThumbProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (typeof source === 'string') {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(source);
    setObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [source]);

  const src = typeof source === 'string' ? source : objectUrl;
  if (src === null) return <div className="bg-muted rounded-surface size-28" />;

  return (
    <img
      src={src}
      alt={alt}
      className="border-border rounded-surface size-28 border object-cover"
    />
  );
}
