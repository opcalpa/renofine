/**
 * ObjectLibraryPanel - Shared object picker for Floor Plan and Elevation views
 *
 * Features:
 * - Category-based organization
 * - Search functionality
 * - Preview of symbols
 * - Drag-to-place or click-to-select
 */

import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FeatureSearchResults } from '../editor/FeatureSearchResults';
import { findFeatures } from '../editor/featureSearch';
import { Search, Plug, Droplets, Sofa, ChevronDown, ChevronRight, ChefHat, PencilRuler, Heater, BrickWall } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useIsProfessional } from '@/hooks/useIsProfessional';
import { UnifiedObjectDefinition, ObjectCategory } from './types';
import { ELECTRICAL_OBJECTS } from './definitions/electrical';
import { KITCHEN_OBJECTS } from './definitions/kitchen';
import { PLUMBING_OBJECTS } from './definitions/plumbing';
import { FURNITURE_OBJECTS } from './definitions/furniture';
import { HEATING_OBJECTS } from './definitions/heating';
import { BUILDING_LIBRARY } from './definitions/building';
import { CUSTOM_OBJECTS } from './definitions/custom';
import { CODE_FALLBACK, GrammarSvg, codeKey, elevationPrims, planPrims } from './grammar';
import { searchCategories } from './librarySearch';
import { isShelfCard, searchedModel, shelfName } from './modelFamilies';
import { sizeMetadata } from '../editor/objects/objectSize';
import { onShelves } from './furnitureShelves';
import { getUnifiedObjectById } from './catalog';
import { searchFormMetadata } from '../editor/objects/pillarForm';
import { MissingObjectRequest } from './MissingObjectRequest';
import { useEditorUiStore } from '../editor/state/uiStore';

// Category configuration
const CATEGORIES: Array<{
  id: ObjectCategory;
  nameKey: string;
  icon: React.ReactNode;
  objects: UnifiedObjectDefinition[];
}> = [
  {
    id: 'electrical',
    nameKey: 'objectLibrary.categories.electrical',
    icon: <Plug className="h-4 w-4" />,
    objects: ELECTRICAL_OBJECTS,
  },
  {
    id: 'kitchen',
    nameKey: 'objectLibrary.categories.kitchen',
    icon: <ChefHat className="h-4 w-4" />,
    objects: KITCHEN_OBJECTS,
  },
  {
    id: 'plumbing',
    nameKey: 'objectLibrary.categories.plumbing',
    icon: <Droplets className="h-4 w-4" />,
    objects: PLUMBING_OBJECTS,
  },
  {
    id: 'hvac',
    nameKey: 'objectLibrary.categories.hvac',
    icon: <Heater className="h-4 w-4" />,
    objects: HEATING_OBJECTS,
  },
  {
    id: 'structure',
    nameKey: 'objectLibrary.categories.structure',
    icon: <BrickWall className="h-4 w-4" />,
    objects: BUILDING_LIBRARY,
  },
  {
    id: 'furniture',
    nameKey: 'objectLibrary.categories.furniture',
    icon: <Sofa className="h-4 w-4" />,
    // The mirror is a bathroom's and a hall's: on both shelves, one card (Carl 17 dec).
    objects: [...FURNITURE_OBJECTS, ...PLUMBING_OBJECTS.filter((o) => o.grammar?.kind === 'mirror')],
  },
  {
    id: 'custom',
    nameKey: 'objectLibrary.categories.custom',
    icon: <PencilRuler className="h-4 w-4" />,
    objects: CUSTOM_OBJECTS,
  },
];

/**
 * Which shelf comes first depends on who is looking: a homeowner furnishing a
 * room should not wade through outlets and dimmers to find a sofa, while a
 * professional plans installations first. Unlisted categories keep their order.
 */
const CATEGORY_ORDER: Record<'homeowner' | 'professional', ObjectCategory[]> = {
  homeowner: ['furniture', 'kitchen', 'plumbing', 'electrical', 'hvac'],
  professional: ['electrical', 'plumbing', 'hvac', 'kitchen', 'furniture'],
};

function orderCategories(isProfessional: boolean) {
  const order = CATEGORY_ORDER[isProfessional ? 'professional' : 'homeowner'];
  const rank = (id: ObjectCategory) => {
    const i = order.indexOf(id);
    return i === -1 ? order.length : i;
  };
  return [...CATEGORIES].sort((a, b) => rank(a.id) - rank(b.id));
}

interface ObjectLibraryPanelProps {
  /** Callback when object is selected */
  onSelectObject: (definition: UnifiedObjectDefinition) => void;
  /** Currently selected object ID */
  selectedObjectId?: string;
  /** View mode for showing appropriate symbol */
  viewMode?: 'floorplan' | 'elevation';
  /** Optional className */
  className?: string;
  /** Focus the search field on open (desktop popovers; avoid on touch sheets). */
  autoFocusSearch?: boolean;
  /** The plan's palette: the search also finds functions (bänkskiva, glasvägg); called when one is picked. */
  onFeature?: () => void;
  /** A last shelf after the catalog's, given the search (the planner's Egna mallar). */
  lastShelf?: (query: string) => React.ReactNode;
  /**
   * Sök in the rail (BACKLOG toolbar-search-everything): the same index as the palette, asked "what do you want to
   * draw?". Functions (tools, openings, forms) stand above the objects, and an empty field offers words to try
   * instead of the shelves.
   */
  searchAll?: boolean;
}

const SEARCH_TRIES = ['element', 'skjutdörr', 'nisch', 'lådskåp'];

/**
 * Render SVG preview of object symbol
 */
export const ObjectPreview: React.FC<{
  definition: UnifiedObjectDefinition;
  viewMode: 'floorplan' | 'elevation';
  isSelected: boolean;
}> = ({ definition, viewMode, isSelected }) => {
  if (definition.grammar) {
    const { width, depth, height } = definition.dimensions;
    const ctx = { bottomMM: definition.wallBehavior.defaultElevationMM };
    const elevation = viewMode === 'elevation';
    // A thumbnail shows the object itself, so a wall cabinet is drawn solid
    // here even though the plan dashes it as overhead.
    const prims = elevation
      ? elevationPrims(definition.grammar, { w: width, d: height }, ctx)
      : planPrims(definition.grammar, { w: width, d: depth });
    return <GrammarSvg prims={prims} w={width} h={elevation ? height : depth} className="w-full h-full" />;
  }

  const symbol = viewMode === 'elevation'
    ? definition.elevationSymbol
    : definition.floorPlanSymbol;

  return (
    <svg
      viewBox={symbol.viewBox}
      className={cn(
        "w-full h-full",
        isSelected ? "text-blue-600" : "text-gray-700"
      )}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      {symbol.paths.map((path, index) => (
        <path
          key={index}
          d={path.d}
          fill={path.fill === '#374151' ? 'currentColor' : (path.fill || 'none')}
          stroke={path.stroke === '#374151' ? 'currentColor' : (path.stroke || 'currentColor')}
          strokeWidth={path.strokeWidth || 2}
        />
      ))}
    </svg>
  );
};

export const ObjectLibraryPanel: React.FC<ObjectLibraryPanelProps> = ({
  onSelectObject,
  selectedObjectId,
  viewMode = 'floorplan',
  className,
  autoFocusSearch,
  onFeature,
  lastShelf,
  searchAll,
}) => {
  const { t } = useTranslation();
  const { isProfessional } = useIsProfessional();
  const [searchQuery, setSearchQuery] = useState('');
  const orderedCategories = useMemo(() => orderCategories(isProfessional), [isProfessional]);
  // Until the person toggles a shelf, the first one for their role is open.
  const [toggledCategories, setToggledCategories] = useState<Set<string> | null>(null);
  const isSearching = searchQuery.trim().length > 0;
  // A word that names a form ("halvpelare") goes with the card to where it is put out (domen 8 dec § 5).
  const rememberSearchForm = (defId: string) => {
    const model = searchedModel(defId, searchQuery);
    const metadata = searchFormMetadata(defId, searchQuery) ?? (model ? { ...model.preset, ...(model.sizeMM ? sizeMetadata({ ...model.sizeMM, height: model.heightMM }) : {}) } : null);
    useEditorUiStore.getState().setPlaceMetadata(metadata ? { defId, metadata } : null);
  };
  const expandedCategories = toggledCategories ?? new Set([orderedCategories[0].id]);
  // A search shows every match, whichever shelves happen to be open.
  const isExpanded = (id: string) => isSearching || expandedCategories.has(id);

  // Filter objects based on search; a plan code (SK, TS) puts its object first.
  const filteredCategories = useMemo(() => {
    // Browsing shows a family (Spotlight, Stol) as one card; a search finds each model by its own words.
    if (!searchQuery.trim()) {
      return orderedCategories.map((c) => ({ ...c, objects: c.objects.filter(isShelfCard) }));
    }
    return searchCategories(orderedCategories, searchQuery, (obj) => {
      const code = obj.grammar && 'code' in obj.grammar ? obj.grammar.code : undefined;
      return { name: t(obj.nameKey, obj.name), code: code ? t(codeKey(code), CODE_FALLBACK[code]) : undefined };
    });
  }, [searchQuery, orderedCategories, t]);

  // Toggle category expansion
  const toggleCategory = (categoryId: string) => {
    setToggledCategories(() => {
      const next = new Set(expandedCategories);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const renderTile = (obj: UnifiedObjectDefinition) => {
    const isSelected = selectedObjectId === obj.id;
    const name = isSearching ? t(obj.nameKey, obj.name) : shelfName(obj, t);
    return (
      <button
        key={obj.id}
        onClick={() => {
          rememberSearchForm(obj.id);
          onSelectObject(obj);
        }}
        draggable
        onDragStart={(e) => {
          rememberSearchForm(obj.id);
          // v2 canvas accepts drops of this type (click-to-place still works)
          e.dataTransfer.setData('application/x-renofine-object', obj.id);
          e.dataTransfer.effectAllowed = 'copy';
          useEditorUiStore.getState().setPaletteDragging(true);
        }}
        onDragEnd={() => useEditorUiStore.getState().setPaletteDragging(false)}
        className={cn(
          "flex min-w-0 flex-col items-center px-0.5 py-2 rounded-lg border-2 transition-all hover:bg-muted/50",
          isSelected
            ? "border-blue-500 bg-blue-50"
            : "border-transparent hover:border-muted"
        )}
        title={name}
      >
        {/* Symbol preview */}
        <div className="w-10 h-10 mb-1">
          <ObjectPreview
            definition={obj}
            viewMode={viewMode}
            isSelected={isSelected}
          />
        </div>
        {/* Name */}
        <span className="text-[11px] text-center leading-tight line-clamp-2 w-full hyphens-auto [overflow-wrap:anywhere]">
          {name}
        </span>
      </button>
    );
  };

  return (
    <div className={cn("flex flex-col h-full bg-background", className)}>
      {/* Search */}
      <div className="p-3 border-b">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={searchAll ? t('objectLibrary.searchAll', 'Vad vill du rita?') : t('objectLibrary.search', 'Sök objekt...')}
            data-testid={searchAll ? 'search-all-input' : undefined}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            autoFocus={autoFocusSearch}
          />
        </div>
      </div>

      {/* Categories and objects */}
      <ScrollArea className="flex-1">
        <div className="p-2">
          {searchAll && !isSearching && (
            <div className="flex flex-wrap items-center gap-1.5 px-2 py-1" data-testid="search-all-tries">
              <span className="text-xs text-muted-foreground">{t('objectLibrary.searchTry', 'Prova:')}</span>
              {SEARCH_TRIES.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => setSearchQuery(word)}
                  className="h-6 rounded-full border px-2.5 text-xs hover:bg-muted/50"
                >
                  {word}
                </button>
              ))}
              <p className="w-full pt-2 text-xs text-muted-foreground">
                {t('objectLibrary.searchAllHint', 'Hittar verktyg, dörrar och fönster, saker att ställa ut och former. Klicka = gör det.')}
              </p>
            </div>
          )}

          {searchAll && onFeature && isSearching && <FeatureSearchResults query={searchQuery} onDone={onFeature} first limit={6} />}

          {(!searchAll || isSearching) && filteredCategories.map(category => (
            <div key={category.id} className="mb-2">
              {/* Category header */}
              <button
                onClick={() => toggleCategory(category.id)}
                className="flex items-center gap-2 w-full px-2 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-md transition-colors"
              >
                {isExpanded(category.id) ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                {category.icon}
                <span>{t(category.nameKey, category.id)}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {category.objects.length}
                </span>
              </button>

              {/* Objects grid */}
              {isExpanded(category.id) && (category.id === 'furniture' && !isSearching ? (
                // Möbler on shelves one knows by a picture (Sitta, Sova, Bord, Förvara, Inreda).
                <div className="mt-1 space-y-2 px-1">
                  {onShelves(category.objects).map(({ shelf, defs }) => (
                    <div key={shelf.id} data-testid={`library-shelf-${shelf.id}`}>
                      <p className="flex items-center gap-1.5 px-1 pt-1 text-[11px] font-medium text-muted-foreground">
                        {shelf.iconDefId && getUnifiedObjectById(shelf.iconDefId) && (
                          <span className="h-5 w-7 shrink-0">
                            <ObjectPreview definition={getUnifiedObjectById(shelf.iconDefId)!} viewMode="elevation" isSelected={false} />
                          </span>
                        )}
                        {t(shelf.nameKey, shelf.name)}
                      </p>
                      <div className="grid grid-cols-3 gap-2 mt-1">{defs.map(renderTile)}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 mt-2 px-1">
                  {category.objects.map(renderTile)}
                </div>
              ))}
            </div>
          ))}

          {lastShelf?.(searchQuery)}

          {/* Functions after the objects: an object that matches stays where the hand expects it. */}
          {!searchAll && onFeature && isSearching && <FeatureSearchResults query={searchQuery} onDone={onFeature} />}

          {isSearching && filteredCategories.length === 0 && !(onFeature && findFeatures(searchQuery).length) && (
            <div className="text-center py-8 text-muted-foreground" data-testid="search-no-results">
              <p>
                {searchAll
                  ? t('objectLibrary.searchAllNone', 'Inget heter så. Skriv vad saken är till för, till exempel "värme" eller "förvaring".')
                  : t('objectLibrary.noResults', 'Inga objekt hittades')}
              </p>
            </div>
          )}

          <div className="px-2 py-3 text-center">
            <MissingObjectRequest query={searchQuery} />
          </div>
        </div>
      </ScrollArea>

      {/* Footer with hint */}
      <div className="p-2 border-t text-xs text-muted-foreground text-center">
        {t('objectLibrary.hint', 'Klicka för att välja, dra för att placera')}
      </div>
    </div>
  );
};

export default ObjectLibraryPanel;
