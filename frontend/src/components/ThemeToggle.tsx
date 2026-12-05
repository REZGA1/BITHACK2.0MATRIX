import { Monitor, Moon, Sun } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { useTheme, type Theme } from '@/lib/theme';

const OPTIONS: { value: Theme; labelKey: TranslationKey }[] = [
  { value: 'light', labelKey: 'theme.light' },
  { value: 'dark', labelKey: 'theme.dark' },
  { value: 'system', labelKey: 'theme.system' },
];

export default function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, resolved, setTheme } = useTheme();
  const { t } = useI18n();
  const Icon = theme === 'system' ? Monitor : resolved === 'dark' ? Moon : Sun;

  return (
    <label className={`relative inline-flex items-center gap-1.5 ${className}`}>
      <Icon size={16} aria-hidden="true" className="text-muted-foreground" />
      <span className="sr-only">{t('theme.toggle')}</span>
      <select
        value={theme}
        name="theme"
        onChange={(event) => setTheme(event.target.value as Theme)}
        aria-label={t('theme.toggle')}
        className="h-8 cursor-pointer rounded-md border border-input bg-background px-2 text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.labelKey)}
          </option>
        ))}
      </select>
    </label>
  );
}
