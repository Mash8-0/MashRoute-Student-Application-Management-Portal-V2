import { useEffect, useRef, useState } from "react";
import { useRequestActivity } from "../../store/requestActivity";

export default function RequestActivity() {
  const active = useRequestActivity((state) => state.pending > 0);
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);
  useEffect(() => {
    // Fast responses never flash a loading bar. Once shown, allow it to settle.
    const timer = setTimeout(
      () => {
        if (active) shownAt.current = Date.now();
        setVisible(active);
      },
      active ? 180 : Math.max(0, 300 - (Date.now() - shownAt.current)),
    );
    return () => clearTimeout(timer);
  }, [active]);
  if (!visible) return null;
  return (
    <div
      className="request-activity"
      role="status"
      aria-live="polite"
      aria-label="Loading page data"
    >
      <span className="request-activity-track" aria-hidden="true" />
    </div>
  );
}
