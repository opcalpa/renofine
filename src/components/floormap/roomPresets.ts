import { Home, UtensilsCrossed, BedDouble, Bath, DoorOpen, WashingMachine, Toilet, Box, Trees } from "lucide-react";
import type { RoomType } from "./utils/roomType";
import type { LucideIcon } from "lucide-react";

export interface RoomPreset {
  value: string;
  labelKey: string;
  defaultName: string;
  color: string;
  icon: LucideIcon;
  /** Picking the chip chooses this type (roomRules), not only the name. */
  roomType: RoomType;
}

export const ROOM_PRESETS: RoomPreset[] = [
  { value: "kitchen", labelKey: "roomPresets.kitchen", defaultName: "Kök", color: "#FDE68A", icon: UtensilsCrossed, roomType: "kitchen" },
  { value: "bedroom", labelKey: "roomPresets.bedroom", defaultName: "Sovrum", color: "#BAE6FD", icon: BedDouble, roomType: "bedroom" },
  { value: "livingRoom", labelKey: "roomPresets.livingRoom", defaultName: "Vardagsrum", color: "#D9F99D", icon: Home, roomType: "living" },
  { value: "bathroom", labelKey: "roomPresets.bathroom", defaultName: "Badrum", color: "#C4B5FD", icon: Bath, roomType: "bathroom" },
  { value: "wc", labelKey: "roomPresets.wc", defaultName: "WC", color: "#DDD6FE", icon: Toilet, roomType: "wc" },
  { value: "hallway", labelKey: "roomPresets.hallway", defaultName: "Hall", color: "#FED7AA", icon: DoorOpen, roomType: "hall" },
  { value: "laundry", labelKey: "roomPresets.laundry", defaultName: "Tvättstuga", color: "#A5F3FC", icon: WashingMachine, roomType: "laundry" },
  { value: "storage", labelKey: "roomPresets.storage", defaultName: "Förråd", color: "#E7E5E4", icon: Box, roomType: "storage" },
  { value: "balcony", labelKey: "roomPresets.balcony", defaultName: "Balkong", color: "#F3F4F6", icon: Trees, roomType: "balcony" },
];

/**
 * A project room that can be drawn onto the plan. Mirrors the `rooms` table —
 * these are the rooms the user already created for the project (Rumshantering).
 */
export interface ProjectRoomOption {
  id: string;
  name: string;
  color?: string;
}

/**
 * Best-effort color for a room name by matching a known preset (case-insensitive).
 * Lets project rooms inherit a sensible fill even though the rooms table has no color.
 */
export function presetColorForName(name: string): string | undefined {
  const n = name.trim().toLowerCase();
  return ROOM_PRESETS.find(p => p.defaultName.toLowerCase() === n)?.color;
}

/** Best-effort icon for a room name by matching a known preset (case-insensitive). */
export function presetIconForName(name: string): LucideIcon {
  const n = name.trim().toLowerCase();
  return ROOM_PRESETS.find(p => p.defaultName.toLowerCase() === n)?.icon ?? Home;
}
