import { useCallback, useEffect, useState } from 'react';

/**
 * Provides a transient toast message and a stable function for displaying it.
 * The message is cleared automatically after the configured duration.
 */
export function useToast(duration = 3500) {
  const [toastMessage, setToastMessage] = useState(null);

  useEffect(() => {
    if (!toastMessage) return undefined;
    const timeoutId = setTimeout(() => setToastMessage(null), duration);
    return () => clearTimeout(timeoutId);
  }, [toastMessage, duration]);

  const triggerToast = useCallback((message) => setToastMessage(message), []);

  return { toastMessage, triggerToast };
}
