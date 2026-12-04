import { Download, Loader2, Plus, Upload } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translations';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAppContext } from '@/lib/app-context';
import { formatDateTime, formatFileSize } from '@/lib/format';
import {
  type Material,
  type MaterialVersion,
  type ResourceCategory,
  type TeachingPair,
} from '@/lib/types';

const ACCEPTED_FILES =
  '.pdf,.docx,.pptx,.zip,.jpg,.jpeg,.png,.webp,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/zip,image/jpeg,image/png,image/webp,text/plain,text/markdown';

const CATEGORIES: ResourceCategory[] = ['COURSE', 'TUTORIAL', 'PRACTICAL', 'EXAM', 'BIBLIOGRAPHY'];

function ErrorNotice({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
    >
      {message}
    </div>
  );
}

async function downloadVersion(material: Material, version: MaterialVersion) {
  const blob = await apiDownload(
    `/api/materials/${material.id}/versions/${version.version}/download`,
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = version.fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function UploadVersionForm({
  material,
  onUploaded,
}: {
  material: Material;
  onUploaded: () => void;
}) {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpload() {
    if (!file) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/materials/${material.id}/versions`, {
        method: 'POST',
        data: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        params: { fileName: file.name },
      });
      setFile(null);
      onUploaded();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : t('materials.uploadError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 border-t pt-3">
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-input px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
        <Upload size={14} />
        {file ? file.name : t('materials.chooseVersion')}
        <input
          type="file"
          accept={ACCEPTED_FILES}
          className="sr-only"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setError(null);
          }}
        />
      </label>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <Button type="button" size="sm" onClick={handleUpload} disabled={!file || busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Plus />}
        {t('materials.publishVersion')}
      </Button>
      <p className="text-xs text-muted-foreground">{t('materials.fileHint')}</p>
    </div>
  );
}

export default function MaterialsPage() {
  const { me } = useAppContext();
  const { t } = useI18n();
  const isTeacher = me.role === 'TEACHER';
  const [materials, setMaterials] = useState<Material[]>([]);
  const [pairs, setPairs] = useState<TeachingPair[]>([]);
  const [pairKey, setPairKey] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('COURSE');
  const [filterCategory, setFilterCategory] = useState<ResourceCategory | ''>('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = filterCategory ? `?category=${encodeURIComponent(filterCategory)}` : '';
        const requests: [
          Promise<{ materials: Material[] }>,
          Promise<{ pairs: TeachingPair[] }> | null,
        ] = [
          apiRequest<{ materials: Material[] }>(`/api/materials${params}`),
          isTeacher ? apiRequest<{ pairs: TeachingPair[] }>('/api/materials/teachable') : null,
        ];

        const [materialsResult, pairsResult] = await Promise.all(requests);
        if (!cancelled) {
          setMaterials(materialsResult.materials);
          setPairs(pairsResult?.pairs ?? []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : t('materials.loadError'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [isTeacher, filterCategory, refreshKey, t]);

  const pairOptions = useMemo(
    () =>
      pairs.map((pair) => ({
        value: `${pair.courseId}:${pair.groupId}`,
        label: `${pair.courseCode} — ${pair.courseName} · ${pair.groupName}`,
        pair,
      })),
    [pairs],
  );

  function refresh() {
    setRefreshKey((value) => value + 1);
    setSuccess(t('materials.updated'));
  }

  async function createMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const selected = pairOptions.find((entry) => entry.value === pairKey);
    if (!selected) {
      setError(t('materials.chooseCourseError'));
      return;
    }

    setBusy(true);
    try {
      await apiRequest<{ material: Material }>('/api/materials', {
        method: 'POST',
        data: {
          courseId: selected.pair.courseId,
          groupId: selected.pair.groupId,
          title,
          description: description || undefined,
          category,
        },
      });
      setTitle('');
      setDescription('');
      setPairKey('');
      refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : t('materials.createError'));
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(material: Material, version: MaterialVersion) {
    setError(null);
    try {
      await downloadVersion(material, version);
    } catch (downloadError) {
      setError(
        downloadError instanceof Error ? downloadError.message : t('materials.downloadError'),
      );
    }
  }

  const path = [me.specialization ?? '—', me.level ?? '—', me.section ?? me.groupName ?? '—'].join(
    ' · ',
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          {isTeacher ? t('materials.titleTeacher') : t('materials.titleStudent')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {isTeacher ? t('materials.subtitleTeacher') : t('materials.subtitleStudent')}
        </p>
      </div>

      <ErrorNotice message={error} />
      {success ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {success}
        </div>
      ) : null}

      {me.role === 'STUDENT' ? (
        <p className="rounded-md border bg-card p-3 text-sm text-muted-foreground">
          {t('materials.path', { path })}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-48 space-y-1">
          <label className="text-xs font-medium text-muted-foreground" htmlFor="material-filter">
            {t('materials.category')}
          </label>
          <Select
            id="material-filter"
            value={filterCategory}
            onChange={(event) => setFilterCategory(event.target.value as ResourceCategory | '')}
          >
            <option value="">{t('materials.allCategories')}</option>
            {CATEGORIES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`resourceCategory.${entry}` as TranslationKey)}
              </option>
            ))}
          </Select>
        </div>
        <p className="text-sm text-muted-foreground">
          {t('materials.count', { count: materials.length })}
        </p>
      </div>

      {isTeacher ? (
        <form onSubmit={createMaterial} className="space-y-3 rounded-lg border bg-card p-4">
          <h3 className="font-semibold">{t('materials.new')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="material-pair">{t('materials.courseGroup')}</Label>
              <Select
                id="material-pair"
                value={pairKey}
                onChange={(event) => setPairKey(event.target.value)}
                required
              >
                <option value="">{t('materials.chooseCourse')}</option>
                {pairOptions.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="material-title">{t('materials.title')}</Label>
              <Input
                id="material-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t('materials.titlePlaceholder')}
                required
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="material-category">{t('materials.category')}</Label>
            <Select
              id="material-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as ResourceCategory)}
            >
              {CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>
                  {t(`resourceCategory.${entry}` as TranslationKey)}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="material-description">{t('materials.description')}</Label>
            <Input
              id="material-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('materials.descriptionPlaceholder')}
            />
          </div>
          <Button type="submit" disabled={busy || pairOptions.length === 0}>
            {busy ? <Loader2 className="animate-spin" /> : <Plus />}
            {t('materials.create')}
          </Button>
          {pairOptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('materials.teachingHint')}</p>
          ) : null}
        </form>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2
            className="animate-spin text-muted-foreground"
            aria-label={t('common.loading')}
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {materials.map((material) => (
            <article key={material.id} className="space-y-3 rounded-lg border bg-card p-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">
                  {material.courseCode} · {material.courseName} · {material.groupName}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border bg-muted/40 px-2 py-0.5 text-xs">
                    {t(`resourceCategory.${material.category}` as TranslationKey)}
                  </span>
                  {material.courseLevel ? (
                    <span className="text-xs text-muted-foreground">{material.courseLevel}</span>
                  ) : null}
                </div>
                <h3 className="font-semibold">{material.title}</h3>
                {material.description ? (
                  <p className="text-sm text-muted-foreground">{material.description}</p>
                ) : null}
                <p className="mt-1 text-xs text-muted-foreground">
                  {t('materials.publishedBy', {
                    name: material.createdByName,
                    date: formatDateTime(material.createdAt),
                  })}
                </p>
              </div>

              <div className="space-y-2">
                {material.versions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('materials.noFile')}</p>
                ) : (
                  material.versions.map((version) => (
                    <div
                      key={version.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-medium">
                          {t('materials.version', {
                            version: version.version,
                            file: version.fileName,
                          })}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatFileSize(version.size)} · {formatDateTime(version.createdAt)}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownload(material, version)}
                      >
                        <Download /> {t('common.download')}
                      </Button>
                    </div>
                  ))
                )}
              </div>

              {isTeacher ? <UploadVersionForm material={material} onUploaded={refresh} /> : null}
            </article>
          ))}
          {materials.length === 0 ? (
            <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
              {t('materials.none')}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
