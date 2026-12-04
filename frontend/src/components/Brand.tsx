import { useI18n } from '@/i18n/I18nProvider';

type BrandProps = {
  variant?: 'header' | 'login';
  className?: string;
};

export default function Brand({ variant = 'header', className = '' }: BrandProps) {
  const { t } = useI18n();
  const login = variant === 'login';

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-primary/15 bg-white shadow-sm ${
          login ? 'h-16 w-16 p-1.5' : 'h-11 w-11 p-1'
        }`}
      >
        <img
          src="/logo.png"
          alt={t('common.university')}
          className="h-full w-full object-contain"
          width={login ? 64 : 44}
          height={login ? 64 : 44}
        />
      </span>
      <div className="min-w-0">
        <p
          className={`font-semibold leading-tight text-primary ${
            login ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
          }`}
        >
          {t('common.university')}
        </p>
        <p className={`truncate text-muted-foreground ${login ? 'text-sm' : 'text-xs'}`}>
          {t('brand.tagline')} · {t('brand.portal')}
        </p>
      </div>
    </div>
  );
}
