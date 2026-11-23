import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { signPayloadUrls } from "../_shared/fileUrl.ts";
import { inWorldUnits } from "../_shared/shapeUnits.ts";
import { roomItemSourceHash, roomSourceHash, taskSourceHash } from "../_shared/translationSource.ts";
import {
  extractWallInstructions,
  extractWallSideFinishes,
  normalizeRoomPoints,
  resolveWallRooms,
} from "./wallRoomResolution.ts";


/**
 * The firm's own photos on an instruction (shape_data.instructionPhotos, storage paths) and which picture the
 * worker sees first (shape_data.instructionFirst): beslut-fable-2026-11-18-hantverkarens-sida § 27. `url` is
 * signed with the rest of the payload.
 */
function instructionPictures(sd: Record<string, unknown>): { instructionPhotos?: { url: string }[]; instructionFirst?: string } {
  const raw = Array.isArray(sd.instructionPhotos) ? sd.instructionPhotos : [];
  const photos = raw
    .map((p) => (p && typeof p === "object" && typeof (p as { path?: unknown }).path === "string" ? { url: (p as { path: string }).path } : null))
    .filter((p): p is { url: string } => !!p)
    .slice(0, 6);
  const first = typeof sd.instructionFirst === "string" ? sd.instructionFirst : undefined;
  return { ...(photos.length ? { instructionPhotos: photos } : {}), ...(first ? { instructionFirst: first } : {}) };
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:5002",
  "http://localhost:3000",
  "https://app.renofine.com",
  "https://renofine.com",
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get("origin") || "";
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

function jsonResponse(data: unknown, status: number, req: Request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
  });
}

/** Matches no row: a project preview has no token, so nothing is keyed to one. */
const NO_TOKEN_ID = "00000000-0000-0000-0000-000000000000";

/**
 * A stand-in invite for the owner's preview before anyone is invited: every
 * work in the project, the worker's default rights. Only for someone who owns
 * the project (or the public demo), checked AS THE CALLER, never service-role.
 */
async function projectPreviewRecord(
  sb: ReturnType<typeof createClient>,
  req: Request,
  projectId: string,
  previewLang: unknown
) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const caller = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const [{ data: owns }, { data: isDemo }] = await Promise.all([
    caller.rpc("user_owns_project", { project_id: projectId }),
    caller.rpc("is_public_demo_project", { p_project_id: projectId }),
  ]);
  if (owns !== true && isDemo !== true) return null;
  const { data: tasks } = await sb.from("tasks").select("id").eq("project_id", projectId).limit(200);
  return {
    id: NO_TOKEN_ID,
    project_id: projectId,
    assigned_task_ids: (tasks ?? []).map((t) => t.id),
    worker_name: "",
    worker_language: typeof previewLang === "string" && previewLang ? previewLang : "sv",
    welcome_message: null,
    acknowledged_at: null,
    can_upload_photos: true,
    can_toggle_checklist: true,
    can_create_purchases: true,
    can_log_receipts: false,
    expires_at: "9999-12-31T00:00:00Z",
  };
}

type ChecklistRow = { id: string; title?: string; items?: Array<{ id: string; title: string; completed?: boolean }> };

/**
 * The task's checklists with the translated words: the translation was saved with the ticks of
 * that moment, so a box the worker ticked afterwards came back unticked on the next load.
 */
function withTranslatedTitles(source: unknown, translated: unknown): unknown {
  if (!Array.isArray(source)) return source;
  if (!Array.isArray(translated)) return source;
  const tr = new Map((translated as ChecklistRow[]).map((cl) => [cl.id, cl]));
  return (source as ChecklistRow[]).map((cl) => {
    const t = tr.get(cl.id);
    if (!t) return cl;
    const itemTitle = new Map((t.items ?? []).map((i) => [i.id, i.title]));
    return { ...cl, title: t.title || cl.title, items: (cl.items ?? []).map((i) => ({ ...i, title: itemTitle.get(i.id) || i.title })) };
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }

  try {
    const { token, preview, previewLang, lang, projectId } = await req.json();
    // Owner preview before anyone is invited: the project instead of a token,
    // the caller's own session as the key (F809, Delning → Visa som → Hantverkare).
    const isProjectPreview = preview === true && !token && typeof projectId === "string";
    if (!isProjectPreview && (!token || typeof token !== "string")) {
      return jsonResponse({ error: "Token is required" }, 400, req);
    }
    // The worker's flag switch. Without this the flag only changed the UI
    // chrome while the tasks stayed baked in the invite language — half a page
    // in the wrong language, which is worse than all of it.
    const requestedLang =
      typeof lang === "string" && /^[a-z]{2}$/.test(lang) ? lang : null;
    // Owner preview ("Se exakt vad {namn} ser"): may render in a chosen
    // language (back-translation toggle) and must NOT touch last_accessed_at,
    // which is the worker's real read-receipt signal.
    const isPreview = preview === true;

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Validate token (or, for a project preview, the caller's right to the project)
    const tokenRecord = isProjectPreview
      ? await projectPreviewRecord(sb, req, projectId, previewLang)
      : (await sb
          .from("worker_access_tokens")
          .select("*")
          .eq("token", token)
          .is("revoked_at", null)
          .single()).data;

    if (!tokenRecord) {
      return jsonResponse({ error: isProjectPreview ? "forbidden" : "not_found" }, isProjectPreview ? 403 : 404, req);
    }

    if (new Date(tokenRecord.expires_at) < new Date()) {
      return jsonResponse({ error: "expired" }, 410, req);
    }

    // 2. Update last_accessed_at (best-effort, don't block response) — but
    // never for an owner preview, so the read-receipt reflects the worker only.
    if (!isPreview) {
      await sb.from("worker_access_tokens")
        .update({ last_accessed_at: new Date().toISOString() })
        .eq("id", tokenRecord.id);
    }

    // 3. Fetch project name
    const { data: project } = await sb
      .from("projects")
      .select("name")
      .eq("id", tokenRecord.project_id)
      .single();

    // 4. Fetch assigned tasks
    const taskIds: string[] = tokenRecord.assigned_task_ids || [];
    if (taskIds.length === 0) {
      return jsonResponse({
        projectName: project?.name || "",
        workerName: tokenRecord.worker_name,
        language: tokenRecord.worker_language,
        welcomeMessage: tokenRecord.welcome_message || null,
        // Opened is not read. This is the worker's own confirmation.
        acknowledgedAt: tokenRecord.acknowledged_at || null,
        canUploadPhotos: tokenRecord.can_upload_photos,
        canToggleChecklist: tokenRecord.can_toggle_checklist,
        canCreatePurchases: tokenRecord.can_create_purchases ?? true,
        canLogReceipts: tokenRecord.can_log_receipts ?? false,
        tasks: [],
      }, 200, req);
    }

    const { data: tasks } = await sb
      .from("tasks")
      .select("id, title, description, status, progress, checklists, room_id, requires_completion_photo, start_date, finish_date")
      .in("id", taskIds);

    // The order the work is done in: by start date, then the order the builder
    // put on the link. Without it the database's order decided, and Piotr read
    // the tiling first and the demolition last (nattprov 3 nov).
    const linkOrder = new Map(taskIds.map((id, i) => [id, i]));
    (tasks || []).sort((a, b) => {
      const as = a.start_date ?? "9999";
      const bs = b.start_date ?? "9999";
      if (as !== bs) return as < bs ? -1 : 1;
      return (linkOrder.get(a.id) ?? 0) - (linkOrder.get(b.id) ?? 0);
    });

    // 5. Fetch rooms for those tasks
    const roomIds = [...new Set((tasks || []).map((t) => t.room_id).filter(Boolean))];
    let roomsMap: Record<string, unknown> = {};
    if (roomIds.length > 0) {
      const { data: rooms } = await sb
        .from("rooms")
        .select("id, name, description, wall_spec, floor_spec, ceiling_spec, joinery_spec, dimensions, ceiling_height_mm")
        .in("id", roomIds);
      for (const room of rooms || []) {
        roomsMap[room.id] = room;
      }
    }

    // 5b. Fetch floor plan shapes for the project (rooms + images, for mini-map)
    const { data: floorShapes } = await sb
      .from("floor_map_shapes")
      .select("id, shape_type, shape_data, room_id, color, stroke_color, schema_version, plan_id")
      .eq("project_id", tokenRecord.project_id)
      .in("shape_type", ["room", "image"])
      .then(inWorldUnits);

    // Rows from before plans existed (plan_id null) hold another scale: beside a plan's rows they drew
    // a second, smaller home that the objects' markers landed on. Only when no plan exists are they the drawing.
    const onAPlan = (floorShapes || []).some((s) => s.shape_type === "room" && s.plan_id);
    // The other rooms' names too: a wall toward the corridor says "Vägg mot Korridor", not "utan rum
    // bakom" (Cowork 5 nov). Only the name; the worker sees those rooms on the plan anyway.
    const roomNames: Record<string, string> = {};
    for (const [id, r] of Object.entries(roomsMap)) roomNames[id] = String((r as Record<string, unknown>).name ?? "");
    const otherRoomIds = [...new Set((floorShapes || [])
      .filter((s) => s.shape_type === "room" && s.room_id && !roomsMap[s.room_id as string])
      .map((s) => s.room_id as string))];
    if (otherRoomIds.length > 0) {
      const { data: others } = await sb.from("rooms").select("id, name").eq("project_id", tokenRecord.project_id).in("id", otherRoomIds);
      for (const r of others || []) roomNames[r.id] = r.name;
    }
    const floorPlanShapes = (floorShapes || [])
      .filter((s) => s.shape_type === "room" && (!onAPlan || s.plan_id))
      .map((s) => ({
        id: s.id,
        roomId: s.room_id,
        // Room polygons are stored as {points: [...]} (PolygonCoordinates) —
        // normalize to a bare array or the minimap/wall-resolution sees nothing
        points: normalizeRoomPoints(s.shape_data as Record<string, unknown>),
        color: s.color || "rgba(59, 130, 246, 0.2)",
        strokeColor: s.stroke_color || "rgba(41, 91, 172, 0.8)",
        name: roomNames[s.room_id as string] || null,
      }));

    // A job without a room is the whole job (kilen 11 nov: "Renovering enligt ritningen" reached the worker
    // without the drawing): its worker gets every room on the plan, their instructions, and the plan itself.
    const wholeJob = (tasks || []).some((t) => !t.room_id);
    const drawingRoomIds: string[] = wholeJob
      ? [...new Set([...(roomIds as string[]), ...floorPlanShapes.map((r) => r.roomId as string | null).filter(Boolean) as string[]])]
      : (roomIds as string[]);

    // 5b2. The whole plan the worker's rooms are on, as the planner stores it (avskalningen kort 7, Carl
    // 5 nov: hela planen, hans rum markerade). The page draws it with the planner's own canvas, read-only.
    // Raw rows: the client converts units itself (rowToShape), so no inWorldUnits here.
    const workerPlanIds = [...new Set(
      (floorShapes || [])
        .filter((s) => s.shape_type === "room" && s.plan_id && drawingRoomIds.includes(s.room_id as string))
        .map((s) => s.plan_id as string),
    )];
    let planRows: unknown[] = [];
    if (workerPlanIds.length > 0) {
      const { data: rows } = await sb
        .from("floor_map_shapes")
        .select("id, shape_type, shape_data, room_id, color, stroke_color, schema_version, plan_id")
        .in("plan_id", workerPlanIds)
        .limit(5000);
      planRows = rows || [];
    }

    // Pick the first/largest image as background for minimap
    const imageShapes = (floorShapes || []).filter((s) => s.shape_type === "image");
    const backgroundImage = imageShapes.length > 0
      ? {
          url: (imageShapes[0].shape_data as Record<string, unknown>)?.imageUrl as string || null,
          x: ((imageShapes[0].shape_data as Record<string, unknown>)?.points as Record<string, number>)?.x
            ?? ((imageShapes[0].shape_data as Record<string, unknown>)?.coordinates as Record<string, number>)?.x
            ?? 0,
          y: ((imageShapes[0].shape_data as Record<string, unknown>)?.points as Record<string, number>)?.y
            ?? ((imageShapes[0].shape_data as Record<string, unknown>)?.coordinates as Record<string, number>)?.y
            ?? 0,
        }
      : null;

    // 5c. Fetch room photos (reference/instruction images + categorized worker photos)
    let roomPhotosMap: Record<string, unknown[]> = {};
    if (roomIds.length > 0) {
      const { data: roomPhotos } = await sb
        .from("photos")
        .select("id, url, caption, source, linked_to_id")
        .eq("linked_to_type", "room")
        .in("linked_to_id", roomIds);
      for (const p of roomPhotos || []) {
        if (!roomPhotosMap[p.linked_to_id]) roomPhotosMap[p.linked_to_id] = [];
        roomPhotosMap[p.linked_to_id].push({
          id: p.id, url: p.url, caption: p.caption, source: p.source || "upload",
        });
      }
    }

    // 5d. Fetch materials for assigned tasks and their rooms
    let materialsByRoom: Record<string, unknown[]> = {};
    {
      const { data: materials } = await sb
        .from("materials")
        .select("id, name, quantity, unit, vendor_name, room_id, task_id")
        .eq("project_id", tokenRecord.project_id)
        .or(
          roomIds.length > 0
            ? `task_id.in.(${taskIds.join(",")}),room_id.in.(${roomIds.join(",")})`
            : `task_id.in.(${taskIds.join(",")})`
        );
      for (const m of materials || []) {
        const key = m.room_id || "__task__";
        if (!materialsByRoom[key]) materialsByRoom[key] = [];
        materialsByRoom[key].push({
          id: m.id, name: m.name, quantity: m.quantity, unit: m.unit, vendorName: m.vendor_name,
        });
      }
    }

    // 5f. Fetch placed room-items (objects logged on the drawing) for the assigned
    //     rooms. These become tappable markers — turning the drawing into an
    //     instruction (which product, where, status). An item is placed EITHER on
    //     the floor plan (metadata.placementX/Y) OR on a wall in elevation
    //     (shape_data.wallRelative). We surface both as separate view layers.
    let floorPlanObjects: Array<{
      id: string;
      drawingObjectId: string;
      roomId: string | null;
      taskId: string | null;
      x: number;
      y: number;
      category: string;
      subtype: string | null;
      title: string;
      installStatus: string;
      productLink: string | null;
      quantity: number | null;
      notes: string | null;
    }> = [];
    // Wall (elevation) objects: positioned along a wall (distance + height in mm).
    let wallObjects: Array<{
      id: string;
      drawingObjectId: string;
      roomId: string | null;
      taskId: string | null;
      wallId: string;
      category: string;
      subtype: string | null;
      title: string;
      installStatus: string;
      productLink: string | null;
      quantity: number | null;
      notes: string | null;
      distanceFromWallStart: number;
      elevationBottom: number;
      width: number;
      height: number;
    }> = [];
    if (drawingRoomIds.length > 0) {
      const { data: items } = await sb
        .from("room_items")
        .select("id, room_id, task_id, category, subtype, title, install_status, detail, floor_map_shape_id")
        .eq("project_id", tokenRecord.project_id)
        .in("room_id", drawingRoomIds)
        .not("floor_map_shape_id", "is", null);

      const objShapeIds = [
        ...new Set((items || []).map((i) => i.floor_map_shape_id).filter(Boolean) as string[]),
      ];
      const shapePos: Record<string, { x: number; y: number }> = {};
      const shapeWall: Record<string, Record<string, unknown>> = {};
      const shapePictures: Record<string, ReturnType<typeof instructionPictures>> = {};
      // The instruction written on the drawing (Objektdetaljer → Instruktion): the worker reads it when the
      // room's list post has none of its own (the demo's kitchen and bath, 23 nov, showed none of theirs).
      const shapeNotes: Record<string, string> = {};
      if (objShapeIds.length > 0) {
        const { data: objShapes } = await sb
          .from("floor_map_shapes")
          .select("id, shape_data, schema_version")
          .in("id", objShapeIds)
          .then(inWorldUnits);
        for (const s of objShapes || []) {
          const sd = (s.shape_data as Record<string, unknown>) || {};
          const md = (sd.metadata || {}) as Record<string, unknown>;
          const x = typeof md.placementX === "number" ? md.placementX : null;
          const y = typeof md.placementY === "number" ? md.placementY : null;
          if (x !== null && y !== null) shapePos[s.id] = { x, y };
          const wr = sd.wallRelative as Record<string, unknown> | undefined;
          if (wr && typeof wr.wallId === "string") shapeWall[s.id] = wr;
          shapePictures[s.id] = instructionPictures(sd);
          if (typeof sd.notes === "string" && sd.notes.trim()) shapeNotes[s.id] = sd.notes;
        }
      }

      for (const it of items || []) {
        if (!it.floor_map_shape_id) continue;
        const detail = (it.detail || {}) as Record<string, unknown>;
        const base = {
          id: it.id,
          drawingObjectId: it.floor_map_shape_id as string,
          roomId: it.room_id,
          taskId: (it.task_id as string | null) ?? null,
          category: it.category,
          subtype: it.subtype,
          title: it.title,
          installStatus: it.install_status,
          productLink: typeof detail.product_link === "string" ? detail.product_link : null,
          quantity: typeof detail.quantity === "number" ? detail.quantity : null,
          notes: typeof detail.notes === "string" && detail.notes.trim()
            ? detail.notes
            : shapeNotes[it.floor_map_shape_id as string] ?? null,
          finish: typeof detail.finish === "string" ? detail.finish : null,
          imageUrl: typeof detail.image_url === "string" ? detail.image_url : null,
          ...(shapePictures[it.floor_map_shape_id as string] ?? {}),
        };
        const pos = shapePos[it.floor_map_shape_id];
        const wr = shapeWall[it.floor_map_shape_id];
        if (pos) {
          floorPlanObjects.push({ ...base, x: pos.x, y: pos.y });
        } else if (wr) {
          wallObjects.push({
            ...base,
            wallId: wr.wallId as string,
            distanceFromWallStart: typeof wr.distanceFromWallStart === "number" ? wr.distanceFromWallStart : 0,
            elevationBottom: typeof wr.elevationBottom === "number" ? wr.elevationBottom : 0,
            width: typeof wr.width === "number" ? wr.width : 100,
            height: typeof wr.height === "number" ? wr.height : 100,
          });
        }
      }

      // Objects on the plan without a post in the room's list (an import makes none): the
      // worker gets them too, with their written instruction and link, read from the drawing.
      const withPost = new Set(objShapeIds);
      const { data: drawn } = await sb
        .from("floor_map_shapes")
        .select("id, room_id, shape_data, schema_version")
        .eq("project_id", tokenRecord.project_id)
        .in("room_id", drawingRoomIds)
        .in("shape_type", ["freehand", "symbol"])
        .not("plan_id", "is", null)
        .then(inWorldUnits);
      for (const s of drawn || []) {
        if (withPost.has(s.id)) continue;
        const sd = (s.shape_data as Record<string, unknown>) || {};
        const md = (sd.metadata || {}) as Record<string, unknown>;
        if (md.isUnifiedObject !== true || typeof md.unifiedObjectId !== "string" || sd.hidden === true) continue;
        const x = typeof md.placementX === "number" ? md.placementX : null;
        const y = typeof md.placementY === "number" ? md.placementY : null;
        const wr = sd.wallRelative as Record<string, unknown> | undefined;
        const base = {
          id: s.id,
          drawingObjectId: s.id,
          roomId: s.room_id as string | null,
          taskId: null,
          category: typeof sd.objectCategory === "string" ? sd.objectCategory : md.unifiedObjectId.split("_")[0],
          subtype: md.unifiedObjectId,
          title: typeof sd.name === "string" && sd.name ? sd.name : md.unifiedObjectId,
          installStatus: md.installStatus === "installed" ? "installed" : "planned",
          productLink: typeof sd.productLink === "string" ? sd.productLink : null,
          quantity: null,
          notes: typeof sd.notes === "string" && sd.notes.trim() ? sd.notes : null,
          finish: null,
          imageUrl: null,
          ...instructionPictures(sd),
        };
        if (x !== null && y !== null) {
          floorPlanObjects.push({ ...base, x, y });
        } else if (wr && typeof wr.wallId === "string") {
          wallObjects.push({
            ...base,
            wallId: wr.wallId,
            distanceFromWallStart: typeof wr.distanceFromWallStart === "number" ? wr.distanceFromWallStart : 0,
            elevationBottom: typeof wr.elevationBottom === "number" ? wr.elevationBottom : 0,
            width: typeof wr.width === "number" ? wr.width : 100,
            height: typeof wr.height === "number" ? wr.height : 100,
          });
        }
      }
    }

    // The room's and its walls' written instructions from the drawing (Instruktion in the planner's panels).
    // wallId and roomId let the worker's card picture the note: the wall's elevation, the room's frame (beslut 18 nov § 26).
    type WallLine = { x1: number; y1: number; x2: number; y2: number };
    const planNotesByRoom: Record<string, ({ kind: "room" | "wall"; text: string; roomId: string; wallId?: string; wallLine?: WallLine; wallLengthMM?: number } & ReturnType<typeof instructionPictures>)[]> = {};
    for (const r of floorShapes || []) {
      const text = (r.shape_data as Record<string, unknown>)?.notes;
      if (r.shape_type === "room" && r.room_id && (!onAPlan || r.plan_id) && typeof text === "string" && text.trim()) {
        (planNotesByRoom[r.room_id as string] ??= []).unshift({
          kind: "room",
          text: text.trim(),
          roomId: r.room_id as string,
          ...instructionPictures((r.shape_data as Record<string, unknown>) || {}),
        });
      }
    }

    // 5g. Wall finishes + wall notes (wall-view annotations): the per-wall work
    //     instruction (material / treatment / color code) and wall-anchored
    //     text notes placed in the elevation view. Each wall is resolved to
    //     its room by probing the wall midpoint's both sides against the room
    //     polygons, so the worker only sees walls in their assigned rooms.
    let wallSurfaces: ReturnType<typeof extractWallInstructions>["wallSurfaces"] = [];
    let wallNotes: ReturnType<typeof extractWallInstructions>["wallNotes"] = [];
    // Each wall face's band and paint, as a line in the room's instructions ("Vägg mot Kök: kakel till 2 050 mm").
    let wallFinishes: ReturnType<typeof extractWallSideFinishes> = [];
    if (drawingRoomIds.length > 0) {
      const { data: extraShapes } = await sb
        .from("floor_map_shapes")
        .select("id, shape_type, shape_data, schema_version")
        .eq("project_id", tokenRecord.project_id)
        .in("shape_type", ["wall", "text"])
        .then(inWorldUnits);

      const wallRoom = resolveWallRooms(extraShapes || [], floorPlanShapes, drawingRoomIds);
      ({ wallSurfaces, wallNotes } = extractWallInstructions(extraShapes || [], wallRoom));
      wallFinishes = extractWallSideFinishes(
        extraShapes || [],
        floorPlanShapes.map((r) => ({ ...r, name: typeof r.name === "string" ? r.name : null })),
        drawingRoomIds
      );
      // A wall's written instruction (Väggdetaljer → Instruktion), in the room it faces.
      for (const w of extraShapes || []) {
        const text = (w.shape_data as Record<string, unknown>)?.notes;
        const roomId = wallRoom[w.id];
        if (w.shape_type === "wall" && roomId && typeof text === "string" && text.trim()) {
          // Where the wall is and how long: the picture lights it in the room and draws it in true length,
          // also when it has no finish (beslut 19 nov: the picture always answers "which wall").
          const c = ((w.shape_data as Record<string, unknown>)?.coordinates || {}) as Record<string, number>;
          const line = typeof c.x1 === "number" && typeof c.y2 === "number" ? { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2 } : undefined;
          (planNotesByRoom[roomId] ??= []).push({
            kind: "wall",
            text: text.trim(),
            roomId,
            wallId: w.id,
            ...(line ? { wallLine: line, wallLengthMM: Math.round(Math.hypot(line.x2 - line.x1, line.y2 - line.y1) * 10) } : {}),
            ...instructionPictures((w.shape_data as Record<string, unknown>) || {}),
          });
        }
      }
    }

    // 5e. Fetch translations for the worker's language — or, in an owner
    // preview, the chosen language (so the toggle can show the Swedish source
    // "sv" = originals, or the worker's language = exactly what they see).
    const workerLang = isPreview && typeof previewLang === "string" && previewLang
      ? previewLang
      : requestedLang || tokenRecord.worker_language;
    let translationsMap: Record<string, { title: string; description: string | null; checklists: unknown }> = {};
    let roomTranslationsMap: Record<string, { name: string; description: string | null }> = {};
    if (workerLang && workerLang !== "sv") {
      // A translation counts only when it was made from the words that stand now
      // (source_hash): an edited task or room is translated again, never shown stale.
      const taskHash = new Map(await Promise.all((tasks || []).map(async (t) => [t.id as string, await taskSourceHash(t)] as const)));
      const roomHash = new Map(await Promise.all(roomIds.map(async (id) => {
        const r = roomsMap[id] as { name: string; description: string | null } | undefined;
        return [id, r ? await roomSourceHash(r) : ""] as const;
      })));
      const readTaskTranslations = async () => {
        const { data } = await sb
          .from("task_translations")
          .select("task_id, title, description, checklists, source_hash")
          .in("task_id", taskIds)
          .eq("language", workerLang);
        translationsMap = {};
        for (const tr of data || []) {
          if (tr.source_hash !== taskHash.get(tr.task_id)) continue;
          translationsMap[tr.task_id] = { title: tr.title, description: tr.description, checklists: tr.checklists };
        }
      };
      const readRoomTranslations = async () => {
        roomTranslationsMap = {};
        if (roomIds.length === 0) return;
        const { data: roomTrs } = await sb
          .from("room_translations")
          .select("room_id, name, description, source_hash")
          .in("room_id", roomIds)
          .eq("language", workerLang);
        for (const rtr of roomTrs || []) {
          if (rtr.source_hash !== roomHash.get(rtr.room_id)) continue;
          roomTranslationsMap[rtr.room_id] = { name: rtr.name, description: rtr.description };
        }
      };
      await Promise.all([readTaskTranslations(), readRoomTranslations()]);

      // Translations used to be produced ONCE, at invite time, for the invite
      // language only. Switching the flag to any other language therefore left
      // the tasks, descriptions and checklists in Swedish — in the one feature
      // that exists because people do not read Swedish.
      //
      // So: fill the gap on demand. `translate-task-content` skips whatever is
      // already cached, which makes this free on every later load, and the
      // switch pays the cost once per project and language.
      const stale = Object.keys(translationsMap).length < (tasks || []).length
        || Object.keys(roomTranslationsMap).length < Object.keys(roomsMap).length;
      if (taskIds.length > 0 && stale) {
        try {
          const res = await fetch(`${SUPABASE_URL}/functions/v1/translate-task-content`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
              apikey: SUPABASE_SERVICE_ROLE_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ taskIds, targetLanguage: workerLang }),
          });
          if (res.ok) await Promise.all([readTaskTranslations(), readRoomTranslations()]);
          else console.error("On-demand translation failed:", res.status);
        } catch (err) {
          // A failed translation must never cost the worker their job list.
          console.error("On-demand translation error:", err);
        }
      }

      // Apply room-name translations to floor-plan shapes built earlier so
      // the minimap labels also render in the worker's language.
      for (const shape of floorPlanShapes) {
        if (shape.roomId && roomTranslationsMap[shape.roomId]?.name) {
          shape.name = roomTranslationsMap[shape.roomId].name;
        }
      }

      // Apply room-item custom-title translations to the floor + wall objects
      // built in 5f. Electrical enum titles still resolve via i18n on the client.
      // The notes are an instruction and are translated on the client from the
      // text that stands now (workerContentTranslation): the cache is per item,
      // so a note changed after the invite would show its old translation.
      const allObjIds = [
        ...floorPlanObjects.map((o) => o.id),
        ...wallObjects.map((o) => o.id),
      ];
      if (allObjIds.length > 0) {
        const { data: itemTrs } = await sb
          .from("room_item_translations")
          .select("room_item_id, title, source_hash")
          .in("room_item_id", allObjIds)
          .eq("language", workerLang);
        const objById = new Map([...floorPlanObjects, ...wallObjects].map((o) => [o.id, o]));
        const itemTrMap: Record<string, { title: string | null }> = {};
        for (const tr of itemTrs || []) {
          const obj = objById.get(tr.room_item_id);
          if (!obj || tr.source_hash !== await roomItemSourceHash({ title: obj.title, notes: obj.notes })) continue;
          itemTrMap[tr.room_item_id] = { title: tr.title };
        }
        for (const obj of [...floorPlanObjects, ...wallObjects]) {
          const tr = itemTrMap[obj.id];
          if (tr?.title) obj.title = tr.title;
        }
      }
    }

    // 6. Fetch photos for tasks
    const { data: photos } = await sb
      .from("photos")
      .select("id, url, caption, source, linked_to_id, created_at")
      .eq("linked_to_type", "task")
      .in("linked_to_id", taskIds)
      .order("created_at", { ascending: false });

    const photosByTask: Record<string, unknown[]> = {};
    for (const photo of photos || []) {
      const tid = photo.linked_to_id;
      if (!photosByTask[tid]) photosByTask[tid] = [];
      photosByTask[tid].push({ id: photo.id, url: photo.url, caption: photo.caption, source: photo.source || "upload" });
    }

    // 6b. The assigned tasks' threads: one address, task_id; everything about the job except the
    // firm's internal lines (beslut-fable-2026-11-06-trad § 2). Reading entity_id missed every line the
    // builder wrote on the job card.
    const { data: comments } = await sb
      .from("comments")
      .select("id, content, created_at, author_display_name, created_by_user_id, task_id, images")
      .in("task_id", taskIds)
      .eq("internal", false)
      .is("parent_comment_id", null)
      .order("created_at", { ascending: true })
      .limit(200);

    // Fetch author names for non-worker messages
    const authorIds = [...new Set((comments || []).map(c => c.created_by_user_id).filter(Boolean))];
    let authorNames: Record<string, string> = {};
    if (authorIds.length > 0) {
      const { data: authors } = await sb
        .from("profiles")
        .select("id, name")
        .in("id", authorIds);
      for (const a of authors || []) {
        authorNames[a.id] = a.name || "";
      }
    }

    // 6b2. The worker's own thread: what THIS link sent (with or without a
    // task) and the builder's answers to it. A report sent without a task is
    // a project comment and an answer is a reply, so the task filter above
    // dropped both: Piotr asked, reloaded, and his question and Marek's answer
    // were gone (nattprov 3 nov). Scoped through field_reports.worker_token_id,
    // never another worker's reports.
    const { data: ownReports } = await sb
      .from("field_reports")
      .select("id")
      .eq("worker_token_id", tokenRecord.id)
      .is("retracted_at", null)
      .order("created_at", { ascending: false })
      .limit(40);
    const ownReportIds = (ownReports || []).map((r) => r.id);

    const { data: ownComments } = ownReportIds.length > 0
      ? await sb
        .from("comments")
        .select("id, content, created_at, images, intent, is_resolved, task_id")
        .in("report_id", ownReportIds)
        .is("parent_comment_id", null)
        .order("created_at", { ascending: false })
      : { data: [] };

    // Answers to the worker's thread and to every task message they can read.
    const parentIds = [
      ...(ownComments || []).map((c) => c.id),
      ...(comments || []).map((c) => c.id),
    ];
    const { data: replies } = parentIds.length > 0
      ? await sb
        .from("comments")
        .select("id, content, created_at, author_display_name, created_by_user_id, parent_comment_id, images")
        .in("parent_comment_id", [...new Set(parentIds)])
        .eq("internal", false)
        .order("created_at", { ascending: true })
      : { data: [] };

    const replyAuthorIds = (replies || [])
      .map((r) => r.created_by_user_id)
      .filter((id): id is string => !!id && !(id in authorNames));
    if (replyAuthorIds.length > 0) {
      const { data: replyAuthors } = await sb
        .from("profiles")
        .select("id, name")
        .in("id", [...new Set(replyAuthorIds)]);
      for (const a of replyAuthors || []) authorNames[a.id] = a.name || "";
    }

    const toMessage = (c: {
      id: string;
      content: string;
      created_at: string;
      author_display_name: string | null;
      created_by_user_id: string | null;
      images: unknown;
    }) => ({
      id: c.id,
      content: c.content,
      createdAt: c.created_at,
      authorName: c.author_display_name || (c.created_by_user_id ? authorNames[c.created_by_user_id] : "") || "",
      isWorker: !!(c.author_display_name && c.author_display_name.includes("(worker)")),
      images: c.images || [],
    });

    const repliesByParent: Record<string, ReturnType<typeof toMessage>[]> = {};
    for (const r of replies || []) {
      const pid = r.parent_comment_id as string;
      (repliesByParent[pid] ||= []).push(toMessage(r));
    }

    // 6c. Fetch instruction overrides for this worker token
    const { data: overrides } = await sb
      .from("worker_instruction_overrides")
      .select("task_id, description_override, checklist_override, photo_override")
      .eq("worker_token_id", tokenRecord.id);

    const overridesByTask: Record<string, { description: string | null; checklists: unknown; photoOverride: string[] | null }> = {};
    for (const o of overrides || []) {
      overridesByTask[o.task_id] = {
        description: o.description_override,
        checklists: o.checklist_override,
        photoOverride: o.photo_override as string[] | null,
      };
    }

    // 6c2. Fetch instruction images for this worker token, grouped by task
    const { data: instructionImagesRaw } = await sb
      .from("worker_invite_instruction_images")
      .select("id, task_id, photo_id, uploaded_url, description, sort_order, pins")
      .eq("worker_token_id", tokenRecord.id)
      .order("sort_order", { ascending: true });

    const referencedPhotoIds = Array.from(
      new Set(
        (instructionImagesRaw || [])
          .map((i) => i.photo_id)
          .filter((id): id is string => !!id),
      ),
    );

    const referencedPhotosById: Record<string, { url: string; caption: string | null }> = {};
    if (referencedPhotoIds.length > 0) {
      const { data: refPhotos } = await sb
        .from("photos")
        .select("id, url, caption")
        .in("id", referencedPhotoIds);
      for (const p of refPhotos || []) {
        referencedPhotosById[p.id] = { url: p.url, caption: p.caption };
      }
    }

    const instructionImagesByTask: Record<string, Array<{ id: string; url: string; description: string; pins: Array<{ x: number; y: number }> }>> = {};
    for (const row of instructionImagesRaw || []) {
      const url = row.photo_id
        ? referencedPhotosById[row.photo_id]?.url
        : row.uploaded_url;
      if (!url) continue;
      if (!instructionImagesByTask[row.task_id]) instructionImagesByTask[row.task_id] = [];
      instructionImagesByTask[row.task_id].push({
        id: row.id,
        url,
        description: row.description,
        pins: Array.isArray(row.pins) ? row.pins : [],
      });
    }

    // 6d. Resolve before-photos per task (task-linked + room fallback)
    // Task-linked before-photos
    const { data: taskBeforePhotos } = await sb
      .from("photos")
      .select("id, url, caption, linked_to_id")
      .eq("linked_to_type", "task")
      .eq("source", "before")
      .in("linked_to_id", taskIds);

    const taskBeforeMap: Record<string, Array<{ id: string; url: string; caption: string | null }>> = {};
    for (const p of taskBeforePhotos || []) {
      if (!taskBeforeMap[p.linked_to_id]) taskBeforeMap[p.linked_to_id] = [];
      taskBeforeMap[p.linked_to_id].push({ id: p.id, url: p.url, caption: p.caption });
    }

    // Room-linked before-photos
    let roomBeforeMap: Record<string, Array<{ id: string; url: string; caption: string | null }>> = {};
    if (roomIds.length > 0) {
      const { data: roomBeforePhotos } = await sb
        .from("photos")
        .select("id, url, caption, linked_to_id")
        .eq("linked_to_type", "room")
        .eq("source", "before")
        .in("linked_to_id", roomIds);

      for (const p of roomBeforePhotos || []) {
        if (!roomBeforeMap[p.linked_to_id]) roomBeforeMap[p.linked_to_id] = [];
        roomBeforeMap[p.linked_to_id].push({ id: p.id, url: p.url, caption: p.caption });
      }
    }

    // The whole job's instructions from the drawing: every room's and wall's, each named by its room.
    const wholePlanNotes = wholeJob
      ? drawingRoomIds.flatMap((id) =>
          (planNotesByRoom[id] || []).map((n) => ({ ...n, place: roomTranslationsMap[id]?.name || roomNames[id] || null })))
      : [];
    const wholePlanRoom = wholeJob && floorPlanShapes.length > 0
      ? {
          name: "",
          description: null,
          wallColor: null,
          ceilingColor: null,
          trimColor: null,
          wallSpec: null,
          floorSpec: null,
          ceilingSpec: null,
          joinerySpec: null,
          dimensions: null,
          ceilingHeightMm: null,
          photos: [],
          materials: [],
          planNotes: wholePlanNotes,
          wholePlan: true,
        }
      : null;

    // 7. Assemble response (use translations when available)
    const workerTasks = (tasks || []).map((task) => {
      const room = task.room_id ? roomsMap[task.room_id] as Record<string, unknown> | undefined : null;
      const tr = translationsMap[task.id];
      const taskOverride = overridesByTask[task.id];

      // Resolve before-photos: task-linked first, then room-linked (deduplicated)
      const seenPhotoIds = new Set<string>();
      const resolvedBeforePhotos: Array<{ id: string; url: string; caption: string | null }> = [];

      for (const p of taskBeforeMap[task.id] || []) {
        resolvedBeforePhotos.push(p);
        seenPhotoIds.add(p.id);
      }
      if (task.room_id) {
        for (const p of roomBeforeMap[task.room_id] || []) {
          if (!seenPhotoIds.has(p.id)) {
            resolvedBeforePhotos.push(p);
          }
        }
      }

      // Apply photo override if set
      const photoOverride = taskOverride?.photoOverride;
      const filteredBeforePhotos = photoOverride
        ? resolvedBeforePhotos.filter((p) => photoOverride.includes(p.id))
        : resolvedBeforePhotos;

      return {
        id: task.id,
        title: tr?.title || task.title,
        description: taskOverride?.description ?? tr?.description ?? task.description,
        status: task.status,
        progress: task.progress || 0,
        checklists: taskOverride?.checklists || withTranslatedTitles(task.checklists, tr?.checklists) || [],
        photos: photosByTask[task.id] || [],
        beforePhotos: filteredBeforePhotos,
        instructionImages: instructionImagesByTask[task.id] || [],
        roomId: task.room_id || null,
        requiresCompletionPhoto: !!task.requires_completion_photo,
        startDate: task.start_date || null,
        finishDate: task.finish_date || null,
        room: room
          ? {
              name: (task.room_id && roomTranslationsMap[task.room_id]?.name) || room.name,
              description: (task.room_id && roomTranslationsMap[task.room_id]?.description) || room.description || null,
              wallColor: (room.wall_spec as { main_color?: string } | null)?.main_color || null,
              ceilingColor: (room.ceiling_spec as { color?: string } | null)?.color || null,
              trimColor: (room.joinery_spec as { frame_color?: string } | null)?.frame_color || null,
              wallSpec: room.wall_spec || null,
              floorSpec: room.floor_spec || null,
              ceilingSpec: room.ceiling_spec || null,
              joinerySpec: room.joinery_spec || null,
              dimensions: room.dimensions || null,
              ceilingHeightMm: room.ceiling_height_mm || null,
              photos: roomPhotosMap[room.id] || [],
              materials: materialsByRoom[room.id] || [],
              planNotes: planNotesByRoom[room.id] || [],
            }
          : task.room_id ? null : wholePlanRoom,
      };
    });

    /**
     * The worker's own hours, last 14 days.
     *
     * Hours used to be write-only from the field: reported, then invisible.
     * Nobody trusts a timesheet they cannot read, and "did my Tuesday go
     * through?" is a phone call to the builder — the exact call this whole
     * feature exists to remove.
     */
    // Titles as the worker reads them — translated, same as everywhere else.
    const taskTitleById: Record<string, string> = {};
    for (const wt of workerTasks as Array<{ id: string; title: string }>) {
      taskTitleById[wt.id] = wt.title;
    }

    // Everything said about the job, in one list under the worker's composer, newest first
    // (beslut-fable-2026-11-08-hantverkaren-hor § 1): what this link sent with the builder's answer under
    // it, and what the builder wrote on the job card. Other links' reports stay theirs.
    const ownIds = new Set((ownComments || []).map((c) => c.id));
    const mine = (ownComments || []).map((c) => ({
      id: c.id,
      content: c.content,
      createdAt: c.created_at,
      images: c.images || [],
      taskTitle: c.task_id ? (taskTitleById[c.task_id] ?? null) : null,
      isQuestion: c.intent === "fraga",
      answered: !!c.is_resolved,
      replies: repliesByParent[c.id] || [],
      isMine: true,
      authorName: tokenRecord.worker_name || "",
    }));
    const fromBuilder = (comments || [])
      .filter((c) => !ownIds.has(c.id) && !(c.author_display_name || "").includes("(worker)"))
      .map((c) => ({
        id: c.id,
        content: c.content,
        createdAt: c.created_at,
        images: c.images || [],
        taskTitle: taskTitleById[c.task_id] ?? null,
        isQuestion: false,
        answered: false,
        replies: repliesByParent[c.id] || [],
        isMine: false,
        authorName: c.author_display_name || (c.created_by_user_id ? authorNames[c.created_by_user_id] : "") || "",
      }));
    const thread = [...mine, ...fromBuilder].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { data: myHoursRows } = await sb
      .from("time_entries")
      .select("id, date, hours, approved, declined_at, task_id")
      .eq("worker_token_id", tokenRecord.id)
      .gte("date", since)
      .order("date", { ascending: false });

    const myHours = (myHoursRows ?? []).map((h) => ({
      id: h.id,
      date: h.date,
      hours: Number(h.hours),
      // Three states, not a boolean: waiting is not the same as refused, and a
      // worker who cannot tell them apart re-reports the same day.
      status: h.declined_at ? "declined" : h.approved ? "approved" : "pending",
      taskTitle: h.task_id ? (taskTitleById[h.task_id] ?? null) : null,
    }));

    // Every file the worker sees is signed here, in one round. The worker has
    // no session of their own — the invite token is what we validated above.
    const payload = {
      projectName: project?.name || "",
      workerName: tokenRecord.worker_name,
      // Effective language (worker's, or the preview override) so the client
      // knows whether to run the runtime translation pass.
      language: workerLang,
      workerLanguage: tokenRecord.worker_language,
      welcomeMessage: tokenRecord.welcome_message || null,
      // Opened is not read. This is the worker's own confirmation.
      acknowledgedAt: tokenRecord.acknowledged_at || null,
      canUploadPhotos: tokenRecord.can_upload_photos,
      canToggleChecklist: tokenRecord.can_toggle_checklist,
      canCreatePurchases: tokenRecord.can_create_purchases ?? true,
      canLogReceipts: tokenRecord.can_log_receipts ?? false,
      tasks: workerTasks,
      floorPlan: floorPlanShapes.length > 0 ? floorPlanShapes : null,
      floorPlanImage: backgroundImage,
      planRows: planRows.length > 0 ? planRows : null,
      floorPlanObjects,
      wallObjects,
      wallSurfaces,
      wallNotes,
      wallFinishes,
      myHours,
      thread,
      // When this link was opened before this load: lines after it are "ny" (§ 2). Not a read receipt.
      previousVisitAt: tokenRecord.last_accessed_at || null,
    };

    return jsonResponse(await signPayloadUrls(sb, payload), 200, req);
  } catch (error) {
    console.error("get-worker-data error:", error);
    return jsonResponse({ error: error.message }, 500, req);
  }
});
