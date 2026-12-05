import { AlertCircle } from 'lucide-react';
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
        'flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/[0.06] px-4 py-3 text-sm leading-relaxed text-destructive outline-none',
        className,
      )}
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
