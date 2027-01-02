import { useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  className?: string;
  children: ReactNode;
}

const THRESHOLD = 68;
const MAX_PULL = 96;

export function PullToRefresh({
  onRefresh,
  className = '',
  children,
}: PullToRefreshProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    if (refreshing) return;
    const el = containerRef.current;
    if (!el || el.scrollTop > 0) {
      startYRef.current = null;
      return;
    }
    startYRef.current = e.touches[0].clientY;
  }

  function handleTouchMove(e: TouchEvent<HTMLDivElement>) {
    if (startYRef.current === null || refreshing) return;
    const el = containerRef.current;
    if (!el || el.scrollTop > 0) {
      startYRef.current = null;
      setPullDistance(0);
      return;
    }

    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0) {
      // Smooth rubber-band damping
      const damped = Math.min(MAX_PULL, delta * 0.5);
      setPullDistance(damped);
    } else {
      setPullDistance(0);
    }
  }

  async function handleTouchEnd() {
    if (startYRef.current === null) return;
    startYRef.current = null;

    if (pullDistance >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPullDistance(48);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  }

  const showIndicator = pullDistance > 8 || refreshing;

  return (
    <div
      ref={containerRef}
      className={`ptr-container ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => void handleTouchEnd()}
      onTouchCancel={() => {
        startYRef.current = null;
        if (!refreshing) setPullDistance(0);
      }}
    >
      <div
        className={`ptr-indicator ${showIndicator ? 'visible' : ''} ${refreshing ? 'spinning' : ''}`}
        style={{ height: showIndicator ? Math.max(36, pullDistance) : 0 }}
        aria-hidden={!showIndicator}
      >
        <RefreshCw
          size={15}
          style={{
            transform: refreshing
              ? undefined
              : `rotate(${Math.min(360, pullDistance * 4)}deg)`,
          }}
        />
        <span>
          {refreshing
            ? 'Actualizando...'
            : pullDistance >= THRESHOLD
              ? 'Soltá para actualizar'
              : 'Deslizá para actualizar'}
        </span>
      </div>
      {children}
    </div>
  );
}
