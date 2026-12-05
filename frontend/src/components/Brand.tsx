import { useI18n } from '@/i18n/I18nProvider';
import { cn } from '@/lib/utils';

type BrandProps = {
  variant?: 'header' | 'login';
  tone?: 'default' | 'inverse';
  className?: string;
  nameClassName?: string;
};

export default function Brand({
  variant = 'header',
  tone = 'default',
  className = '',
  nameClassName = '',
}: BrandProps) {
  const { t } = useI18n();
  const login = variant === 'login';
  const inverse = tone === 'inverse';

  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <span
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/80 bg-white',
          login ? 'h-16 w-16 p-2' : 'h-10 w-10 p-1',
        )}
      >
        <img
          src="/logo.png"
          alt={t('common.university')}
          className="h-full w-full object-contain"
          width={login ? 64 : 40}
          height={login ? 64 : 40}
        />
      </span>
      <div className={cn('min-w-0', nameClassName)}>
        <p
          className={cn(
            'truncate font-semibold leading-tight',
            login ? 'font-display text-lg tracking-tight sm:text-xl' : 'text-[13px] sm:text-sm',
            inverse ? 'text-white' : 'text-primary',
          )}
        >
          {t('common.university')}
        </p>
        <p
          className={cn(
            'truncate',
            login ? 'mt-0.5 text-sm' : 'hidden text-[11px] sm:block',
            inverse ? 'text-white/70' : 'text-muted-foreground',
          )}
        >
          {t('brand.portal')}
        </p>
      </div>
    </div>
  );
}
