import { Check, Languages } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import { LANGS, type Lang } from '@/i18n/translations';
import { cn } from '@/lib/utils';

type LanguageSelectorProps = {
  className?: string;
  variant?: 'select' | 'icon';
};

export default function LanguageSelector({
  className = '',
  variant = 'select',
}: LanguageSelectorProps) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function choose(next: Lang) {
    setLang(next);
    setOpen(false);
  }

  if (variant === 'icon') {
    return (
      <div ref={rootRef} className={cn('relative inline-flex', className)}>
        <button
          ref={buttonRef}
          type="button"
          aria-label={t('common.language')}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="inline-flex size-9 items-center justify-center rounded-md text-white/75 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Languages size={18} aria-hidden="true" />
        </button>

        {open ? (
          <div
            role="menu"
            aria-label={t('common.language')}
            className="absolute end-0 top-full z-50 mt-2 w-40 rounded-lg border border-border bg-card p-1 text-card-foreground shadow-panel"
          >
            {LANGS.map((entry) => (
              <button
                key={entry.value}
                type="button"
                role="menuitemradio"
                aria-checked={lang === entry.value}
                onClick={() => choose(entry.value)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                  lang === entry.value
                    ? 'bg-primary/[0.07] font-medium text-primary'
                    : 'text-foreground hover:bg-muted',
                )}
              >
                {entry.label}
                {lang === entry.value ? <Check className="size-4" aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <label className={`relative inline-flex items-center gap-1.5 ${className}`}>
      <Languages size={16} aria-hidden="true" className="text-muted-foreground" />
      <span className="sr-only">{t('common.language')}</span>
      <select
        value={lang}
        name="language"
        onChange={(event) => setLang(event.target.value as Lang)}
        aria-label={t('common.language')}
        className="h-8 cursor-pointer rounded-md border border-input bg-background px-2 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {LANGS.map((entry) => (
          <option key={entry.value} value={entry.value}>
            {entry.label}
          </option>
        ))}
      </select>
    </label>
  );
}
