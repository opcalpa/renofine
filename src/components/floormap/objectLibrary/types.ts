/**
 * Unified Object Library Types
 *
 * Professional BIM-style object definitions that:
 * - Use SVG paths for crisp, scalable symbols
 * - Behave as single units (no separable sub-shapes)
 * - Work in both Floor Plan and Elevation views
 * - Follow IEC 60617 / SS-EN standards for electrical symbols
 */

import type { GrammarSpec } from './grammar/types';

export type ObjectCategory =
  | 'electrical'
  | 'plumbing'
  | 'kitchen'
  | 'appliances'
  | 'furniture'
  | 'doors'
  | 'windows'
  | 'hvac'
  | 'lighting'
  | 'structure'
  | 'custom';

export type WallAttachmentSide = 'interior' | 'exterior' | 'both' | 'none';

/**
 * SVG Symbol definition
 * Uses SVG path data for professional vector graphics
 */
export interface SVGSymbol {
  /** SVG viewBox (e.g., "0 0 100 100") */
  viewBox: string;
  /** SVG path data strings */
  paths: Array<{
    d: string;           // Path data
    fill?: string;       // Fill color (default: none)
    stroke?: string;     // Stroke color (default: currentColor)
    strokeWidth?: number; // Stroke width (default: 2)
  }>;
  /** Default fill color for the symbol */
  defaultFill?: string;
  /** Default stroke color for the symbol */
  defaultStroke?: string;
}

/**
 * What an electrical object is on the El & tak sheet, in the words of
 * SS-EN 60617 / SEK handbok 406: the electrician reads the symbol, not the
 * product. Lights and switches are what a switch→lamp link joins.
 */
export type ElectricalSymbolKind = 'outlet' | 'switch' | 'dimmer' | 'lamp' | 'wallLamp' | 'downlight' | 'spot' | 'track' | 'panel';

export interface ElectricalSpec {
  symbol: ElectricalSymbolKind;
  /** Sockets in one box: one stroke each on the outlet symbol. */
  outlets?: number;
  /** A short tag beside the outlet ("USB", "TV", "Data"). */
  label?: string;
}

/**
 * Wall attachment behavior
 */
export interface WallBehavior {
  /** Does this object attach to walls? */
  attachesToWall: boolean;
  /** Does it penetrate the wall? (doors, windows) */
  penetratesWall: boolean;
  /** Default height from floor in mm */
  defaultElevationMM: number;
  /**
   * Fixed to the ceiling (lamps, downlights, spot tracks): it has no height of
   * its own above the floor, it hangs down from the room's ceiling line —
   * a pendant by its `metadata.pendantMM`.
   */
  mount?: 'ceiling';
  /** Which side of wall it attaches to */
  side: WallAttachmentSide;
  /** Can be flipped/mirrored */
  canFlip: boolean;
  /** Can be rotated */
  canRotate: boolean;
  /** Set on a wall it takes the free stretch there and the wall's height (a built-in bookcase, wallFit.ts). */
  fillsWall?: boolean;
  /**
   * Its end grip pulled into a corner and on along the next wall (builtinCorner.ts, Carl 17 dec): `piece`, a second
   * one stands there from its front (a bookcase, a shelf, a bench); `form`, it takes its corner form (a sofa).
   */
  roundsCorner?: 'piece' | 'form';
}

/**
 * 3D Dimensions in millimeters
 */
export interface Dimensions3D {
  /** Width (X-axis) - horizontal extent */
  width: number;
  /** Height (Y-axis) - vertical extent (visible in elevation) */
  height: number;
  /** Depth (Z-axis) - how far it protrudes from wall */
  depth: number;
}

/**
 * Unified Object Definition
 *
 * A single definition that works for both floor plan and elevation views.
 * Objects are rendered as single units that cannot be broken apart.
 */
export interface UnifiedObjectDefinition {
  /** Unique identifier */
  id: string;
  /** Display name */
  name: string;
  /** i18n key for translation */
  nameKey: string;
  /** Category for organization */
  category: ObjectCategory;

  // === DIMENSIONS ===
  /** Physical dimensions in mm */
  dimensions: Dimensions3D;

  // === SYMBOLS ===
  /** Symbol for floor plan view (top-down) */
  floorPlanSymbol: SVGSymbol;
  /** Symbol for elevation/wall view (front-facing) */
  elevationSymbol: SVGSymbol;
  /**
   * Drawing-grammar description. When present, plan and wall view redraw the
   * object from it at its real size; the two symbols above are generated.
   */
  grammar?: GrammarSpec;
  /** Electrical objects: the standard symbol drawn in plan instead of `floorPlanSymbol`. */
  electrical?: ElectricalSpec;
  /**
   * A unit made for an appliance (a tall unit for a built-in oven, a wall
   * cabinet for a microwave): placing it, or turning a unit into it, puts that
   * appliance in, `bottomMM` above the unit's underside.
   */
  builtIn?: {
    definitionId: string;
    bottomMM: number;
    /** How many, spread evenly along the unit (two basins in a double vanity). Default one, centred. */
    count?: number;
    /** Set back this far from the unit's front, mm (a basin in a top). Default flush with the front. */
    frontSetbackMM?: number;
    /** At the wall behind the unit instead of at its front (the flush plate over a WC). */
    atWall?: boolean;
  };

  // === BEHAVIOR ===
  /** Wall attachment behavior */
  wallBehavior: WallBehavior;

  // === METADATA ===
  /** Search tags */
  tags: string[];
  /** Optional manufacturer */
  manufacturer?: string;
  /** Optional article number */
  articleNumber?: string;
  /** Description */
  description?: string;
}

/**
 * Placed object instance on canvas
 */
export interface PlacedObject {
  /** Unique instance ID */
  id: string;
  /** Reference to object definition */
  definitionId: string;
  /** Plan ID this object belongs to */
  planId: string;

  // === POSITION ===
  /** Position in floor plan (mm) */
  position: { x: number; y: number };
  /** Rotation in degrees */
  rotation: number;
  /** Scale factor (1 = 100%) */
  scale: number;
  /** Is horizontally flipped */
  flipped: boolean;

  // === WALL ATTACHMENT ===
  /** Attached wall ID (if wall-attached) */
  attachedWallId?: string;
  /** Position along wall (0-1) */
  positionOnWall?: number;
  /** Elevation from floor in mm */
  elevationMM?: number;

  // === METADATA ===
  /** Custom label */
  label?: string;
  /** Notes */
  notes?: string;
  /** Room this object belongs to */
  roomId?: string;
}

/**
 * Object library category with objects
 */
export interface ObjectLibraryCategory {
  id: ObjectCategory;
  nameKey: string;
  icon: string;
  objects: UnifiedObjectDefinition[];
}
