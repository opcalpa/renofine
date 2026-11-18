/**
 * The firm's photos on an instruction, and which picture the worker sees first
 * (beslut-fable-2026-11-18-hantverkarens-sida § 27): under the instruction's text, on the shape, one Ångra per
 * change. The drawn pictures (the close-up and where it is in the home) make themselves from the plan.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import type { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from '../editor/core/commands';
import { uploadToProjectStorage } from '@/services/smartUploadService';
import { getFileUrls } from '@/lib/fileUrl';
import { compressImage } from '@/lib/compressImage';

const MAX_PHOTOS = 6;

export function InstructionPhotos({ shape }: { shape: FloorMapShape }) {
  const { t } = useTranslation();
  const projectId = useFloorMapStore((s) => s.currentProjectId);
  const photos = shape.instructionPhotos ?? [];
  const first = shape.instructionFirst ?? (photos.length ? 'photo:0' : 'close');
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const key = photos.map((p) => p.path).join('|');

  useEffect(() => {
    if (!key) return;
    let live = true;
    void getFileUrls(key.split('|')).then((m) => live && setUrls(m));
    return () => {
      live = false;
    };
  }, [key]);

  if (!projectId) return null;

  const update = (updates: Partial<FloorMapShape>) => execute('shape.update', { id: shape.id, updates });

  const add = async (files: File[]) => {
    setBusy(true);
    try {
      const added: { path: string }[] = [];
      for (const f of files.slice(0, MAX_PHOTOS - photos.length)) {
        const small = await compressImage(f).catch(() => f);
        const { path } = await uploadToProjectStorage(small instanceof File ? small : new File([small], f.name, { type: f.type }), projectId, 'instructions');
        added.push({ path });
      }
      if (added.length) update({ instructionPhotos: [...photos, ...added] });
    } catch (err) {
      console.error('Instruction photo upload failed:', err);
      toast.error(t('objectDetails.photoFailed', 'Fotot kunde inte sparas'));
    } finally {
      setBusy(false);
    }
  };

  const choices = [
    ...photos.map((p, i) => ({ key: `photo:${i}`, label: t('objectDetails.photoN', 'Foto {{n}}', { n: i + 1 }), path: p.path })),
    { key: 'close', label: t('objectDetails.firstClose', 'Ritningen nära'), path: null },
    { key: 'home', label: t('objectDetails.firstHome', 'Var i bostaden'), path: null },
  ];

  return (
    <div className="mt-2 space-y-2" data-testid="instruction-photos">
      <div className="flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <div key={p.path} className="relative">
            {urls.get(p.path) ? (
              <img src={urls.get(p.path)} alt="" className="h-14 w-14 rounded-md border object-cover" />
            ) : (
              <div className="h-14 w-14 rounded-md border bg-muted" />
            )}
            <button
              type="button"
              onClick={() => {
                const next = photos.filter((_, j) => j !== i);
                update({ instructionPhotos: next.length ? next : undefined, instructionFirst: first === `photo:${i}` ? undefined : first });
              }}
              aria-label={t('objectDetails.removePhoto', 'Ta bort fotot')}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border bg-white"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="flex h-14 items-center gap-1 rounded-md border border-dashed px-3 text-xs text-gray-600"
            data-testid="instruction-photo-add"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            {t('objectDetails.addPhoto', 'Foto')}
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length) void add(files);
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-gray-500">{t('objectDetails.showFirst', 'Hantverkaren ser först:')}</span>
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => update({ instructionFirst: c.key })}
            aria-pressed={first === c.key}
            className={`rounded-full border px-2 py-0.5 ${first === c.key ? 'border-primary bg-primary/10 text-gray-900' : 'text-gray-600'}`}
            data-testid={`instruction-first-${c.key}`}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}
