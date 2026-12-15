/** A large folder takes a few seconds to look through: said while it does, silent for a handful of files. */
import { toast } from 'sonner';
import i18n from '@/i18n/config';

const MANY = 15;

export async function sayingSoWhenMany<T>(count: number, work: () => Promise<T>): Promise<T> {
  if (count < MANY) return work();
  const id = toast.loading(i18n.t('addSheet.looking', { count, defaultValue: 'Tittar igenom {{count}} filer …' }));
  try {
    return await work();
  } finally {
    toast.dismiss(id);
  }
}
