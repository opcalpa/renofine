/**
 * What an object is bought as (surface-and-object-product-links): the product's link, which the
 * worker opens in the field, and its purchase line: planned in Budget, ordered and paid from there,
 * so the budget sees whether it was bought.
 * The link is stored on the shape (one Ångra takes it back) and mirrored to its room post and its
 * purchase line; the purchase line is an ordinary `materials` row, linked from the post
 * (`room_items.purchase_order_item_id`).
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { Row } from './panelParts';
import { updateRoomItemDetailForShape } from '../utils/roomItemLink';

export interface LinkedRoomItem {
  id: string;
  title: string;
  room_id: string | null;
  task_id: string | null;
  purchase_order_item_id: string | null;
  detail: { product_link?: string; quantity?: number } | null;
}

/** "ikea.com" for a long product URL: what the row shows closed. */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** A pasted "ikea.com/se/…" becomes a link that opens. */
export function normaliseLink(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function ProductLinkRow({ shape, item, fallback, open, onToggle, disabled }: {
  shape: FloorMapShape;
  item: LinkedRoomItem | null | undefined;
  /** A link written in the colour picker before this row existed. */
  fallback?: string | null;
  open: boolean;
  onToggle: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const current = shape.productLink ?? item?.detail?.product_link ?? fallback ?? '';
  const [value, setValue] = useState(current);
  useEffect(() => setValue(current), [shape.id, current]);

  const save = (shapeId: string, raw: string) => {
    const next = normaliseLink(raw);
    const s = useFloorMapStore.getState().shapes.find((x) => x.id === shapeId);
    if (!s || (s.productLink ?? '') === next) return;
    execute('shape.update', { id: shapeId, updates: { productLink: next || undefined } });
    void updateRoomItemDetailForShape(shapeId, 'product_link', next || null).catch(() => undefined);
    if (item?.purchase_order_item_id) {
      void supabase.from('materials').update({ vendor_link: next || null }).eq('id', item.purchase_order_item_id).then(() => undefined);
    }
  };
  // Saved also when the panel closes before the field loses focus (a click on the plan).
  const typed = useRef(value);
  typed.current = value;
  useEffect(() => {
    const id = shape.id;
    return () => save(id, typed.current);
  }, [shape.id]);

  const commit = () => {
    setValue(normaliseLink(value));
    save(shape.id, value);
  };

  return (
    <Row
      id="object-product-link"
      label={t('objectDetails.productLink', 'Produktlänk')}
      value={current ? linkHost(current) : t('objectDetails.noProductLink', 'ingen')}
      unset={!current}
      open={open}
      onToggle={onToggle}
    >
      <input
        type="url"
        inputMode="url"
        className="w-full rounded-md border px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-primary"
        value={value}
        placeholder={t('objectDetails.productLinkPlaceholder', 'Klistra in länken till produkten')}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        onBlur={commit}
        disabled={disabled}
        data-testid="object-product-link"
      />
      <div className="mt-1 flex items-baseline justify-between gap-2 text-xs text-gray-500">
        <span>{t('objectDetails.productLinkHint', 'Hantverkaren kan öppna länken i sin vy.')}</span>
        {current && (
          <a href={current} target="_blank" rel="noopener noreferrer" className="shrink-0 text-gray-700 underline underline-offset-2 hover:text-gray-900">
            {t('objectDetails.openLink', 'Öppna länken')}
          </a>
        )}
      </div>
    </Row>
  );
}

interface MaterialLine {
  id: string;
  name: string;
  status: string;
  quantity: number | null;
}

export function PurchaseRow({ projectId, item, name, productLink, open, onToggle, disabled }: {
  projectId: string;
  item: LinkedRoomItem;
  /** The object as it reads in the panel ("Underskåp 60"): the purchase line's name. */
  name: string;
  productLink: string | null;
  open: boolean;
  onToggle: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const lineId = item.purchase_order_item_id;

  const line = useQuery({
    queryKey: ['object-purchase-line', lineId],
    enabled: !!lineId,
    queryFn: async () => {
      const { data, error } = await supabase.from('materials').select('id, name, status, quantity').eq('id', lineId!).maybeSingle();
      if (error) throw error;
      return data as MaterialLine | null;
    },
  });
  // Lines to link to, only once the row is open and nothing is linked yet.
  const others = useQuery({
    queryKey: ['project-purchase-lines', projectId],
    enabled: open && !lineId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('materials')
        .select('id, name, status, quantity')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as MaterialLine[];
    },
  });

  const link = async (materialId: string | null) => {
    const { error } = await supabase.from('room_items').update({ purchase_order_item_id: materialId }).eq('id', item.id);
    if (error) throw error;
    await queryClient.invalidateQueries({ queryKey: ['linked-room-item'] });
  };

  const addToList = async () => {
    setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: profile } = user
        ? await supabase.from('profiles').select('id').eq('user_id', user.id).maybeSingle()
        : { data: null };
      const { data, error } = await supabase
        .from('materials')
        .insert({
          project_id: projectId,
          name,
          quantity: item.detail?.quantity ?? 1,
          unit: 'st',
          status: 'planned',
          room_id: item.room_id,
          task_id: item.task_id,
          vendor_link: productLink,
          created_by_user_id: profile?.id ?? null,
        })
        .select('id')
        .single();
      if (error || !data) throw error ?? new Error('no row');
      await link(data.id);
      toast.success(t('objectDetails.purchaseAdded', 'Lagt i budgeten som planerat inköp'));
    } catch (err) {
      console.error('Failed to add purchase line:', err);
      toast.error(t('objectDetails.purchaseFailed', 'Kunde inte lägga till inköpet'));
    } finally {
      setBusy(false);
    }
  };

  const linkExisting = async (materialId: string) => {
    setBusy(true);
    try {
      await link(materialId);
      toast.success(t('objectDetails.purchaseLinked', 'Kopplad till inköpet'));
    } catch (err) {
      console.error('Failed to link purchase line:', err);
      toast.error(t('objectDetails.purchaseFailed', 'Kunde inte lägga till inköpet'));
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    setBusy(true);
    try {
      await link(null);
    } catch (err) {
      console.error('Failed to unlink purchase line:', err);
      toast.error(t('objectDetails.purchaseFailed', 'Kunde inte lägga till inköpet'));
    } finally {
      setBusy(false);
    }
  };

  const status = (s: string) => t(`materialStatuses.${s}`, s);
  const current = line.data;
  const value = lineId
    ? current
      ? `${status(current.status)}${current.quantity != null ? ` · ×${current.quantity}` : ''}`
      : '…'
    : t('objectDetails.notInPurchases', 'inte planerat än');

  return (
    <Row
      id="object-purchase"
      label={t('objectDetails.purchase', 'Inköp')}
      value={value}
      unset={!lineId}
      open={open}
      onToggle={onToggle}
    >
      {lineId ? (
        <div className="space-y-2 text-sm" data-testid="object-purchase-linked">
          <p className="text-gray-700">
            {current ? `${current.name} · ${status(current.status)}` : t('objectDetails.purchaseGone', 'Inköpet finns inte längre')}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <button type="button" className="whitespace-nowrap text-gray-700 underline underline-offset-2 hover:text-gray-900" onClick={() => navigate({ search: '?tab=budget' })} data-testid="object-purchase-show">
              {t('objectDetails.showPurchases', 'Visa i Budget')}
            </button>
            {!disabled && (
              <button type="button" className="whitespace-nowrap text-gray-500 hover:text-gray-900" onClick={unlink} disabled={busy} data-testid="object-purchase-unlink">
                {t('objectDetails.unlinkPurchase', 'Koppla loss (inköpet ligger kvar)')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            className="w-full rounded-md border px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            onClick={addToList}
            disabled={disabled || busy}
            data-testid="object-purchase-add"
          >
            {t('objectDetails.addToPurchases', 'Lägg i budgeten som planerat inköp')}
          </button>
          {(others.data?.length ?? 0) > 0 && (
            <select
              className="w-full rounded-md border px-2 py-1.5 text-sm text-gray-700"
              value=""
              onChange={(e) => e.target.value && void linkExisting(e.target.value)}
              disabled={disabled || busy}
              data-testid="object-purchase-existing"
            >
              <option value="">{t('objectDetails.linkExistingPurchase', 'Eller koppla till ett inköp som redan finns …')}</option>
              {others.data!.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · {status(m.status)}
                </option>
              ))}
            </select>
          )}
          <p className="text-xs text-gray-500">
            {t('objectDetails.purchaseHint', 'Det står då i Budget som planerat. Därifrån beställs det, och man ser när det är beställt och betalt.')}
          </p>
        </div>
      )}
    </Row>
  );
}
