/**
 * "Lager" in the top bar: opens and closes the home's tree on the left of the plan. Pressed while
 * the tree is open. Desktop only, like the tree.
 */

import { useTranslation } from 'react-i18next';
import { ListTree } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTreeStore } from './treeStore';

export function LayersButton() {
  const { t } = useTranslation();
  const open = useTreeStore((s) => s.open);
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn('hidden h-8 gap-1.5 px-2 text-xs text-muted-foreground md:inline-flex', open && 'bg-gray-100 text-gray-900')}
      onClick={() => useTreeStore.getState().setOpen(!open)}
      aria-pressed={open}
      title={t('floormap.tree.buttonHint', 'Visa hemmet som en lista: rum, golv, väggar, inredning och el')}
      data-testid="layers-toggle"
    >
      <ListTree className="h-4 w-4" />
      <span className="hidden lg:inline">{t('floormap.layers.title', 'Lager')}</span>
    </Button>
  );
}
