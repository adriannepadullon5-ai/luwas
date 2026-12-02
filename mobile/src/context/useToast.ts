import { useCallback, useEffect, useRef, useState } from 'react';
import { ToastMessage } from '../types';
import { makeId } from './helpers';

/** One toast at a time; a new one replaces the old and clears itself after ~4 seconds. */
export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: makeId('toast'), text, tone });
    timer.current = setTimeout(() => setToast(null), 4_200);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { toast, notify };
}
