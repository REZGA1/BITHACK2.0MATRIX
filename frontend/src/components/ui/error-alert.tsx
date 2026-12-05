import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

type ErrorAlertProps = {
  message: string | null;
  className?: string;
  scrollOnMount?: boolean;
};

// Shared error banner: every validation/conflict message is scrolled into view
// and focused so it stays visible on long pages.
export function ErrorAlert({ message, className, scrollOnMount = true }: ErrorAlertProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!message || !scrollOnMount) {
      return;
    }
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    ref.current?.focus({ preventScroll: true });
  }, [message, scrollOnMount]);

  if (!message) {
    return null;
  }

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn(
        'rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive outline-none',
        className,
      )}
    >
      {message}
    </div>
  );
}
