import { X, ZoomIn, ZoomOut } from 'lucide-react';
import { useState } from 'react';

export interface ImageLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string | null | undefined;
  altText?: string | undefined;
  title?: string | undefined;
}

export function ImageLightboxModal({
  isOpen,
  onClose,
  imageUrl,
  altText = 'Hình ảnh',
  title,
}: ImageLightboxModalProps) {
  const [scale, setScale] = useState(1);

  if (!isOpen || !imageUrl) return null;

  const handleZoomIn = () => {
    setScale((prev) => Math.min(prev + 0.25, 2.5));
  };
  const handleZoomOut = () => {
    setScale((prev) => Math.max(prev - 0.25, 0.75));
  };
  const handleReset = () => {
    setScale(1);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        className="backdrop-blur-xs fixed inset-0 bg-black/80"
        role="button"
        tabIndex={0}
        onClick={() => {
          onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || e.key === 'Enter') {
            onClose();
          }
        }}
        aria-label="Đóng cửa sổ"
      />

      <div className="relative z-10 flex max-h-[90vh] max-w-4xl flex-col items-center justify-center">
        {/* Controls Bar */}
        <div className="absolute -top-12 left-0 right-0 flex items-center justify-between text-white">
          <span className="text-body truncate font-medium">{title ?? altText}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleZoomOut}
              className="rounded-surface bg-white/20 p-1.5 transition-colors hover:bg-white/30"
              title="Thu nhỏ"
            >
              <ZoomOut className="size-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-surface text-label bg-white/20 px-2.5 py-1 font-medium transition-colors hover:bg-white/30"
            >
              {String(Math.round(scale * 100))}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              className="rounded-surface bg-white/20 p-1.5 transition-colors hover:bg-white/30"
              title="Phóng to"
            >
              <ZoomIn className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
              }}
              className="rounded-surface ml-2 bg-white/20 p-1.5 transition-colors hover:bg-white/30"
              title="Đóng"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Image Container */}
        <div className="bg-card rounded-overlay shadow-overlay overflow-auto">
          <img
            src={imageUrl}
            alt={altText}
            style={{ transform: `scale(${String(scale)})`, transition: 'transform 0.15s ease-out' }}
            className="max-h-[80vh] w-auto max-w-full object-contain"
          />
        </div>
      </div>
    </div>
  );
}
