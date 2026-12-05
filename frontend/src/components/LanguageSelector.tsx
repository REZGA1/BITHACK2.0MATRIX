import { Languages } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { LANGS, type Lang } from '@/i18n/translations';

export default function LanguageSelector({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n();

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
