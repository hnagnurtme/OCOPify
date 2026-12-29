import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import { useLocalStorage } from '@/shared/hooks';
import { FOCUS_RING } from '@/shared/ui';

/** Distance from the bottom-right corner, so the button keeps its corner on resize. */
interface Offset {
  right: number;
  bottom: number;
}

const STORAGE_KEY = 'ocopify:ai-launcher-offset';
const DEFAULT_OFFSET: Offset = { right: 24, bottom: 24 };
const BUTTON_SIZE = 56;
const EDGE_GAP = 8;
/** Below this many pixels a press is a click, not a drag. */
const DRAG_THRESHOLD = 6;
const KEY_STEP = 24;

const KEY_MOVES: Partial<Record<string, Offset>> = {
  ArrowLeft: { right: KEY_STEP, bottom: 0 },
  ArrowRight: { right: -KEY_STEP, bottom: 0 },
  ArrowUp: { right: 0, bottom: KEY_STEP },
  ArrowDown: { right: 0, bottom: -KEY_STEP },
};

function clamp(value: number, viewport: number): number {
  const max = Math.max(EDGE_GAP, viewport - BUTTON_SIZE - EDGE_GAP);
  return Math.min(Math.max(Number.isFinite(value) ? value : EDGE_GAP, EDGE_GAP), max);
}

function toVisible(offset: Offset, viewport: { width: number; height: number }): Offset {
  return {
    right: clamp(offset.right, viewport.width),
    bottom: clamp(offset.bottom, viewport.height),
  };
}

const readViewport = () => ({ width: window.innerWidth, height: window.innerHeight });

/**
 * The button that opens AIPify. It floats over page content, so the reader can
 * drag it (or move it with the arrow keys) off whatever it covers; the spot is
 * remembered on this device.
 */
export function AiLauncher({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation('aiAssistant');
  const [saved, setSaved] = useLocalStorage<Offset>(STORAGE_KEY, DEFAULT_OFFSET);
  const [dragged, setDragged] = useState<Offset | null>(null);
  const [viewport, setViewport] = useState(readViewport);
  const press = useRef<{ x: number; y: number; from: Offset } | null>(null);
  const wasDragged = useRef(false);

  useEffect(() => {
    const onResize = () => {
      setViewport(readViewport());
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const position = toVisible(dragged ?? saved, viewport);

  const offsetAt = (event: PointerEvent): Offset | null => {
    if (press.current === null) return null;
    const dx = event.clientX - press.current.x;
    const dy = event.clientY - press.current.y;
    if (!wasDragged.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return null;
    wasDragged.current = true;
    const { from } = press.current;
    return toVisible({ right: from.right - dx, bottom: from.bottom - dy }, viewport);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const move = KEY_MOVES[event.key];
    if (move === undefined) return;
    event.preventDefault();
    setSaved(
      toVisible(
        { right: position.right + move.right, bottom: position.bottom + move.bottom },
        viewport,
      ),
    );
  };

  return (
    <button
      type="button"
      style={position}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        press.current = { x: event.clientX, y: event.clientY, from: position };
        wasDragged.current = false;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const next = offsetAt(event);
        if (next !== null) setDragged(next);
      }}
      onPointerUp={(event) => {
        const next = offsetAt(event);
        if (next !== null) setSaved(next);
        press.current = null;
        setDragged(null);
      }}
      onPointerCancel={() => {
        press.current = null;
        setDragged(null);
      }}
      onClick={(event) => {
        // The click that ends a drag is not a request to open. A keyboard click
        // has `detail` 0 and always opens.
        if (wasDragged.current && event.detail !== 0) return;
        onOpen();
      }}
      onKeyDown={handleKeyDown}
      className={cn(
        'border-primary/25 bg-card shadow-floating hover:shadow-overlay rounded-pill fixed z-40 flex size-14 touch-none select-none items-center justify-center border transition-[transform,box-shadow] duration-200 hover:scale-105',
        dragged === null ? 'cursor-pointer' : 'cursor-grabbing',
        FOCUS_RING,
      )}
      aria-label={t('openCopilot')}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
      title={t('launcherHint')}
    >
      <img
        src="/logo-ocopify-emblem.svg"
        alt=""
        draggable={false}
        className="size-8.5 shrink-0 object-contain"
      />
    </button>
  );
}
