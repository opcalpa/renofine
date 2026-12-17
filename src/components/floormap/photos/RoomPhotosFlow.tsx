/**
 * Foton fyller rummet on the phone (canvas v36, Carl 26 nov): photograph the room you stand in, confirm
 * what was seen, answer what a photo cannot tell, and the room is drawn. One room at a time; every step
 * has a way back with the answers kept; every row can be changed, removed, or added to.
 */
import { RenaidaMark } from '@/components/renaida/RenaidaMark';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isHeicFile } from '@/lib/heic';
import { useTranslation } from 'react-i18next';
import { Camera, Check, ChevronLeft, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FURNITURE_OBJECTS, getUnifiedObjectById } from '../objectLibrary';
import type { FloorMapShape } from '../types';

const unifiedIdOf = (s: FloorMapShape) => (s.metadata as { unifiedObjectId?: string } | undefined)?.unifiedObjectId;
import { FLOOR_FINISH_CHOICES, WALL_PAINT_CHIPS, floorMaterialLabel } from '../utils/roomFinish';
import { writesToProject } from '../editor/sync/projectWrites';
import { useAutosave } from '../editor/sync/useAutosave';
import { showFinding } from '../editor/review/reviewActions';
import type { Finding } from '../editor/review/planReview';
import { WALL_BAND_MATERIALS } from '../editor/geometry/wallSides';
import { againstTheRoom, applyPhotoRows, doorsSeenOpen, drawnCounts, missingConnections, squareButSeenRound, planRoomsForPhotos, planRoomsForPrompt, previewPhotoRows, takeBackPhotoPreview, thingsToSetOut } from './applyPhotoProposal';
import { useFloorMapStore } from '../store';
import { usePhotoLook, usePhotoSession, waitingPhotos } from './photoSession';
import { useAddStore } from '../import/addStore';
import { useEditorUiStore } from '../editor/state/uiStore';
import { polygonAreaM2 } from '../utils/floorZones';
import analytics, { AnalyticsEvents } from '@/lib/analytics';
import { PhotoZoom } from './PhotoZoom';
import { corrections, itemsSeenIn, photoSeen, proposeRoom, rowsToApply, seenColors, type PhotoQuestion, type PhotoRow, type RoomProposal, type SeenConnection } from './photoProposal';
import { readRoomPhotos } from './readRoomPhoto';
import { AccountNeeded } from './accountNeeded';
import { READ_ALL_UP_TO, pickPhotos, type PickResult } from './pick/pickPhotos';
import { PickStep, PickingStep } from './pick/PickStep';
import { useQueryClient } from '@tanstack/react-query';
import { keepRoomPhotos, keepsPhotos } from './keepRoomPhotos';
import { furnishFromPhotos } from './furnishRoom';
import type { RoomPhotoAnswer } from '../../../../supabase/functions/_shared/roomPhotos';

type Step = 'camera' | 'picking' | 'pick' | 'reading' | 'room' | 'rows' | 'q' | 'done';
type Sheet = { type: 'change'; rowId: string } | { type: 'add' } | { type: 'other'; q: PhotoQuestion } | { type: 'room' } | null;

const FLOOR_CHOICES = FLOOR_FINISH_CHOICES.filter((c): c is typeof c & { value: string } => !!c.value).map((c) => ({ value: c.value, key: c.labelKey, fallback: c.fallback }));

const swatchStyle = (hex: string | null | undefined) => ({ background: hex ?? 'transparent' });

type PhotoGroup = { room: string | null; pairs: { file: File; answer: RoomPhotoAnswer }[] };

/**
 * Photos added in one go (a folder from Lägg in) are read together and then gone through room by room:
 * each photo goes to the room it was taken in, and a photo the reading is unsure of keeps its own question.
 */
function groupByRoom(pairs: PhotoGroup['pairs'], names: string[]): PhotoGroup[] {
  const groups = new Map<string, PhotoGroup>();
  for (const pair of pairs) {
    const room = names.includes(pair.answer.room?.planRoom) ? pair.answer.room.planRoom : null;
    const key = room ?? '\u0000';
    const g = groups.get(key) ?? { room, pairs: [] };
    g.pairs.push(pair);
    groups.set(key, g);
  }
  // The rooms in the plan's order, the unknown last.
  return [...groups.values()].sort((a, b) => (a.room === null ? 1 : b.room === null ? -1 : names.indexOf(a.room) - names.indexOf(b.room)));
}

export function RoomPhotosFlow({ onClose: leave, presetRoom: presetRoomProp, roomSoft, initialFiles }: { onClose: () => void; presetRoom?: string; roomSoft?: boolean; initialFiles?: File[] }) {
  const { t } = useTranslation();
  // Out of the card: what is not yet confirmed leaves the plan, and rooms whose photos are read but not gone
  // through wait, one tap from where you were (Carl 26 nov: a tap back too early lost the whole reading).
  const onClose = () => {
    takeBackPhotoPreview();
    const waiting = waitingPhotos();
    leave();
    // Closed while the photos are being chosen: nothing is read yet, and the folder is one tap away.
    if ((step === 'picking' || step === 'pick') && initialFiles?.length) {
      const left = initialFiles;
      toast.info(t('photos.pick.waiting', '{{count}} bilder väntar', { count: left.length }), {
        duration: 10000,
        action: { label: t('photos.resume', 'Fortsätt där du var'), onClick: () => useAddStore.getState().openPhotos(left, presetRoomProp) },
      });
      return;
    }
    if (!waiting) return;
    toast.info(t('photos.waiting', { count: waiting.rooms, defaultValue_one: 'Fotona är lästa, 1 rum väntar', defaultValue_other: 'Fotona är lästa, {{count}} rum väntar' }), {
      duration: 10000,
      action: { label: t('photos.resume', 'Fortsätt där du var'), onClick: () => useAddStore.getState().openPhotos(waiting.files, waiting.room) },
    });
  };
  // The demo saves nothing: without this its guest was told the plan could not be saved (found 16 dec).
  const autosave = useAutosave({ enabled: writesToProject(), onFailure: () => toast.error(t('floormap.saveFailed', 'Kunde inte spara planritningen')) });
  const save = () => (writesToProject() ? autosave() : Promise.resolve(true));
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('camera');
  const [files, setFiles] = useState<File[]>([]);
  const [readCount, setReadCount] = useState(0);
  // Each photo as it is read, newest first: its picture and what it was read as (Carl 11 dec: not a spinner).
  const [readSoFar, setReadSoFar] = useState<{ src: string; seen: ReturnType<typeof photoSeen> }[]>([]);
  const readUrls = useRef<string[]>([]);
  const forgetReadSoFar = () => {
    readUrls.current.forEach((u) => URL.revokeObjectURL(u));
    readUrls.current = [];
    setReadSoFar([]);
  };
  useEffect(() => () => readUrls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const [answers, setAnswers] = useState<RoomPhotoAnswer[]>([]);
  const [proposal, setProposal] = useState<RoomProposal | null>(null);
  const [roomName, setRoomName] = useState<string | null>(null);
  // Why the photos go to this room, said above the rows with Byt rum beside it (Carl 27 nov: he did not know it guessed).
  const [roomWhy, setRoomWhy] = useState<'marked' | 'placed' | 'photos' | 'chosen'>('photos');
  // The room the photos plainly show when another is marked: said in the question.
  const [seenElsewhere, setSeenElsewhere] = useState<string | null>(null);
  const [rows, setRowsState] = useState<PhotoRow[]>([]);
  // The rows as the last tap left them: the last answer and the drawing happen in the same tap.
  const rowsRef = useRef<PhotoRow[]>([]);
  const setRows = (next: PhotoRow[] | ((rs: PhotoRow[]) => PhotoRow[])) => {
    rowsRef.current = typeof next === 'function' ? next(rowsRef.current) : next;
    setRowsState(rowsRef.current);
  };
  const [connQs, setConnQs] = useState<SeenConnection[]>([]);
  const remindersRef = useRef<SeenConnection[]>([]);
  // Tables the photos call round and the plan has square: asked after the connections, a yes kept until Klart.
  const [roundQs, setRoundQs] = useState<{ shape: FloorMapShape; photo: number }[]>([]);
  const roundRef = useRef<string[]>([]);
  // The plan's door the photos show open (dom 14 dec § 10.3 C), and the ones answered "Gör till öppning".
  const [openQs, setOpenQs] = useState<ReturnType<typeof doorsSeenOpen>>([]);
  const openRef = useRef<string[]>([]);
  const [qi, setQi] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [search, setSearch] = useState('');
  const [drawnCount, setDrawnCount] = useState(0);
  const [listedCount, setListedCount] = useState(0);
  const [furnishedCount, setFurnishedCount] = useState(0);
  const [roomsDone, setRoomsDone] = useState(0);
  // The room's photos kept on it as Före at Klart, said on the done screen.
  const [keptCount, setKeptCount] = useState(0);

  // Read when the photos are, not when the flow opens: the drawing may still be loading then.
  const [planRooms, setPlanRooms] = useState<FloorMapShape[]>([]);
  const roomShape = (name: string | null): FloorMapShape | undefined => planRooms.find((r) => r.name?.trim() === name);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const colorQuestions = (proposal?.questions ?? []).filter((q) => q.kind === 'color');
  const roomQuestion = proposal?.questions.find((q) => q.kind === 'room') ?? null;

  /** Rows for a room once it is known: what the plan already holds there is not proposed again. */
  const startRows = (p: RoomProposal, name: string | null) => {
    setRoomName(name);
    // "Rum 4" says little: the room is framed and marked in the plan beside the card (Carl 26 nov).
    const room = name ? planRoomsForPhotos().find((r) => r.name?.trim() === name) : undefined;
    const held = againstTheRoom(p.rows, room);
    setRows(held);
    setProposal({ ...p, rows: held });
    if (room) showFinding({ id: 'photos-room', kind: 'photos', shapeIds: [room.id], text: { key: '', fallback: '' } } as Finding);
    setQi(0);
    setStep('rows');
  };

  const [queue, setQueue] = useState<PhotoGroup[]>([]);
  const allRead = useRef<RoomPhotoAnswer[]>([]);
  // A thumbnail clicked: the list it is in and which one, shown large (PhotoZoom).
  const [zoom, setZoom] = useState<{ srcs: string[]; index: number; captions?: string[] } | null>(null);
  const [doneRooms, setDoneRooms] = useState<string[]>([]);
  // The last reading gave nothing: the button says Försök igen, and the photos stay.
  const [readFailed, setReadFailed] = useState(false);

  /** One room's photos: what the plan already holds there is not proposed again. */
  // A marked room holds the photos of ONE room; photos that read as several rooms (a folder) go room by room instead.
  const markIgnored = useRef(false);
  // The room the flow was opened from holds the first photos only: after "Fota nästa rum" the photos decide again.
  const pastFirstRoom = useRef(false);
  const presetFor = () => (markIgnored.current || pastFirstRoom.current ? undefined : presetRoomProp);
  const openGroup = (group: PhotoGroup, rooms: FloorMapShape[]) => {
    const presetRoom = presetFor();
    const names = rooms.map((r) => r.name!.trim());
    const read = group.pairs.map((p) => p.answer);
    setFiles(group.pairs.map((p) => p.file));
    const seen = proposeRoom(read, {}, names);
    // Marked on the plan: that room, unless the photos agree on another; then both are offered, the marked one first.
    const disagrees = !!presetRoom && roomSoft && !!seen.planRoom && seen.planRoom !== presetRoom && !seen.questions.some((q) => q.kind === 'room');
    // Dropped on a room or opened from its panel, the room is known: the photos' guess is not asked.
    const roomName0 = presetRoom ?? group.room ?? seen.planRoom;
    const room = rooms.find((r) => r.name?.trim() === roomName0);
    const proposed = proposeRoom(read, room ? drawnCounts(room) : {}, names, roomName0 ? itemsSeenIn(allRead.current, roomName0) : []);
    const p = disagrees
      ? { ...proposed, planRoom: presetRoom!, questions: [{ id: 'room', kind: 'room' as const, options: [presetRoom!, seen.planRoom!].map((r) => ({ label: r, value: r })) }, ...proposed.questions.filter((q) => q.kind !== 'room')] }
      : presetRoom
        ? { ...proposed, planRoom: presetRoom, questions: proposed.questions.filter((q) => q.kind !== 'room') }
        : proposed;
    setAnswers(read);
    setProposal(p);
    setRoomWhy(presetRoom ? (roomSoft ? 'marked' : 'placed') : 'photos');
    setSeenElsewhere(disagrees ? seen.planRoom : null);
    if (p.questions.some((q) => q.kind === 'room')) {
      setRoomName(p.planRoom);
      setStep('room');
    } else startRows(p, p.planRoom);
  };

  // A folder of photos: the ones that show the most of each room are read, not two hundred (Carl 16 dec).
  const [picked, setPicked] = useState<PickResult | null>(null);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [looked, setLooked] = useState({ done: 0, of: 0 });
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  // No account: the photos wait beside the plan, with the way to one (the waiting card in Lägg in).
  const waitForAccount = (list: File[]) => (e: unknown) => {
    if (!(e instanceof AccountNeeded)) throw e;
    onClose();
    useAddStore.getState().waitForAccount(list);
    return null;
  };
  const pickThenRead = async (list: File[]) => {
    const rooms = planRoomsForPhotos();
    // Read already and left half-way (Fortsätt där du var): the choice is made.
    const left = new Set(waitingPhotos()?.files);
    if (list.length <= READ_ALL_UP_TO || !rooms.length || list.every((f) => left.has(f))) return read(list);
    setPlanRooms(rooms);
    setStep('picking');
    const result = await pickPhotos(list, planRoomsForPrompt(rooms), (done, of) => setLooked({ done, of }), roomSoft ? undefined : presetRoomProp).catch(waitForAccount(list));
    if (!result || gone.current) return;
    setPicked(result);
    setChosen(new Set(result.chosen));
    setStep('pick');
  };
  const zoomPicked = (indexes: number[], index: number) => {
    const srcs = indexes.map((i) => picked!.photos[i].small!);
    setZoom({ srcs, index });
  };

  const read = async (list: File[] = files) => {
    if (!list.length) return;
    // Kept before anything is checked: photos handed over are never lost to a plan still loading.
    setFiles(list);
    const rooms = planRoomsForPhotos();
    if (!rooms.length) {
      toast.info(t('photos.noRooms', 'Ritningen har inga rum med namn än. Rita eller importera rummen först, sedan fyller fotona i dem.'));
      return;
    }
    setFiles(list);
    setStep('reading');
    setReadCount(0);
    forgetReadSoFar();
    setPlanRooms(rooms);
    const names = rooms.map((r) => r.name!.trim());
    const reading = await readRoomPhotos(list, planRoomsForPrompt(rooms), setReadCount, ({ file, answer }) =>
      {
        const src = URL.createObjectURL(file);
        readUrls.current.push(src);
        setReadSoFar((rs) => [{ src, seen: photoSeen(answer, names) }, ...rs]);
      },
    ).catch(waitForAccount(list));
    if (!reading) return;
    const { pairs, failed, unopenable, limited } = reading;
    if (!pairs.length) {
      toast.error(
        unopenable === failed
          ? t('photos.unopenable', 'Fotona gick inte att öppna här. Prova JPEG, eller välj dem direkt från telefonen.')
          : limited
            ? t('photos.limited', 'Du har läst många foton den senaste timmen. Försök igen om en stund, senast om en timme går det.')
            : t('photos.readFailed', 'Fotona gick inte att läsa. Försök igen om en stund.'),
      );
      setReadFailed(true);
      setStep('camera');
      return;
    }
    setReadFailed(false);
    if (limited) toast.info(t('photos.someLimited', '{{count}} foton fick inte plats i timmens läsningar och är utelämnade. Lägg in dem igen om en stund.', { count: limited }));
    else if (failed) toast.info(t('photos.someFailed', '{{count}} foton gick inte att läsa och är utelämnade', { count: failed }));
    // Every photo read in one go: a room gets the things the others see standing in it (itemsSeenIn).
    allRead.current = pairs.map((p) => p.answer);
    const byRoom = groupByRoom(pairs, rooms.map((r) => r.name!.trim()));
    markIgnored.current = !!roomSoft && byRoom.filter((g) => g.room).length > 1;
    const presetRoom = presetFor();
    const groups = presetRoom ? [{ room: presetRoom, pairs }] : byRoom;
    usePhotoSession.getState().setWaiting({ groups: groups.map((g) => g.pairs.map((p) => p.file)), room: presetRoom });
    setQueue(groups.slice(1));
    openGroup(groups[0], rooms);
  };

  // Files handed over by Lägg in: read at once, no camera step.
  // No started-flag: the cleanup clears the wait, so a remount (StrictMode) starts it once more and reads once.
  useEffect(() => {
    if (!initialFiles?.length) return;
    setFiles(initialFiles);
    // The drawing may still be loading its rooms: wait for them (up to 10 s) before reading.
    let tries = 0;
    const tick = window.setInterval(() => {
      if (planRoomsForPhotos().length || ++tries >= 20) {
        window.clearInterval(tick);
        void pickThenRead(initialFiles);
      }
    }, 500);
    return () => window.clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickRoom = (name: string) => {
    if (!proposal) return;
    setRoomWhy('chosen');
    const room = roomShape(name);
    const p = proposeRoom(answers, room ? drawnCounts(room) : {}, planRooms.map((r) => r.name!.trim()), itemsSeenIn(allRead.current, name));
    setProposal(p);
    setSheet(null);
    startRows(p, name);
  };

  const finishRoom = () => {
    const room = roomShape(roomName);
    if (!room) {
      toast.error(t('photos.noRoom', 'Välj vilket rum fotona är från först'));
      return;
    }
    takeBackPhotoPreview();
    const n = applyPhotoRows(room, rowsRef.current, remindersRef.current, { fixtures: proposal?.forDesktop ?? [], round: roundRef.current, open: openRef.current });
    usePhotoSession.getState().roomDone(files);
    if (proposal) {
      analytics.capture(AnalyticsEvents.ROOM_PHOTOS_CONFIRMED, {
        photos: files.length,
        roomAsked: !!roomQuestion,
        reminders: remindersRef.current.length,
        ...corrections(proposal.rows, rowsRef.current),
      });
    }
    const listed = rowsToApply(rowsRef.current).filter((r) => r.kind === 'item').length;
    // The furniture the photos saw is stood out as a suggestion (beslut 11 dec § 6 punkt 2); what fits nowhere waits in the list.
    const furnished = furnishFromPhotos(room);
    // The room's photos stay on the room as its Före, after the save has given a new room its row (photos-kept-as-before).
    const roomPhotos = files;
    setKeptCount(keepsPhotos() ? roomPhotos.length : 0);
    void save().then(() => keepRoomPhotos(room, roomPhotos)).then((failed) => {
      // Översikt's band shows them at once, not a minute later.
      void queryClient.invalidateQueries({ queryKey: ['inspiration', useFloorMapStore.getState().currentProjectId] });
      if (failed) toast.error(t('photos.keepFailed', { count: failed, defaultValue_one: '1 foto kunde inte sparas i rummet. Lägg in det igen från rummets panel.', defaultValue_other: '{{count}} foton kunde inte sparas i rummet. Lägg in dem igen från rummets panel.' }));
    });
    const fresh = useFloorMapStore.getState().shapes.find((s) => s.id === room.id) ?? room;
    setListedCount(thingsToSetOut(fresh).length);
    setFurnishedCount(furnished);
    setDrawnCount(n - listed);
    setRoomsDone((d) => d + 1);
    setDoneRooms((r) => (roomName && !r.includes(roomName) ? [...r, roomName] : r));
    setSheet(null);
    setStep('done');
  };

  // What is being confirmed shows in the plan as it is confirmed: a row taken out leaves it, a floor changed
  // changes there. Before Klart it is a preview: back to the photos or out of the card, and the room is as it was.
  useEffect(() => {
    if (step === 'done') {
      usePhotoLook.getState().setLook(null);
      return;
    }
    const room = step === 'rows' || step === 'q' ? roomShape(roomName) : undefined;
    if (room) previewPhotoRows(room, rows);
    else takeBackPhotoPreview();
    // The walls show in the plan only in this moment: their finish is drawn in the wall view and 3D.
    const kept = rowsToApply(rows);
    const band = kept.find((r) => r.kind === 'tiles' && r.hex);
    const paint = kept.find((r) => r.kind === 'walls' && r.hex);
    usePhotoLook.getState().setLook(room && (band || paint) ? { roomId: room.id, walls: (band ?? paint)!.hex } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, step, roomName, planRooms]);
  useEffect(() => () => {
    takeBackPhotoPreview();
    usePhotoLook.getState().setLook(null);
  }, []);

  const questionCount = colorQuestions.length + connQs.length + roundQs.length + openQs.length;
  const nextQuestion = () => (qi + 1 < questionCount ? setQi(qi + 1) : finishRoom());
  const afterRows = () => {
    const room = roomShape(roomName);
    const missing = room && proposal ? missingConnections(room, proposal.connections) : [];
    setConnQs(missing);
    remindersRef.current = [];
    const round = room && proposal ? squareButSeenRound(room, proposal.roundSeen) : [];
    setRoundQs(round);
    roundRef.current = [];
    const open = room && proposal ? doorsSeenOpen(room, proposal.openSeen) : [];
    setOpenQs(open);
    openRef.current = [];
    if (colorQuestions.length + missing.length + round.length + open.length) {
      setQi(0);
      setStep('q');
    } else finishRoom();
  };
  const conn = qi >= colorQuestions.length ? connQs[qi - colorQuestions.length] : undefined;
  const roundQ = qi >= colorQuestions.length + connQs.length ? roundQs[qi - colorQuestions.length - connQs.length] : undefined;
  const openQ = qi >= colorQuestions.length + connQs.length + roundQs.length ? openQs[qi - colorQuestions.length - connQs.length - roundQs.length] : undefined;
  const connTitle = (c: SeenConnection) =>
    c.kind === 'glass_partition' ? t('photos.addGlass', 'Lägga till glaspartiet?') : t('photos.addBalconyDoor', 'Lägga till balkongdörren?');

  // Photos that are of no room (the facade, the park, a door handle) are let go: gone through, never waiting
  // again (Carl 11 dec: a listing always has some). The next room's photos open, or the card closes.
  const skipPhotos = (skipped: File[]) => {
    usePhotoSession.getState().roomDone(skipped);
    setSheet(null);
    const [next, ...rest] = queue;
    if (next) {
      setQueue(rest);
      openGroup(next, planRooms);
    } else onClose();
  };
  const onlyRoomless = queue.length === 1 && queue[0].room === null;
  // Klart on the last screen lets the roomless photos go: they are the queue's only group, so skipPhotos would open
  // them as the next room and ask which room the facade is (Gotlandsgatan 13 dec).
  const letRoomlessGo = () => {
    usePhotoSession.getState().roomDone(queue[0].pairs.map((p) => p.file));
    setQueue([]);
    setSheet(null);
    onClose();
  };
  // The end of a home's photos opens on the home, not on a drawing (beslut 11 dec § 6 punkt 1): 3D framed on the
  // largest room, where the furniture the photos saw now stands.
  const lookIn3D = (finish: () => void) => {
    // The plan on show, not another floor's attic: 3D frames a room it is looking at.
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const rooms = shapes.filter((s) => s.type === 'room' && !s.hidden && !s.metadata?.detached && (!currentPlanId || !s.planId || s.planId === currentPlanId));
    const area = (r: FloorMapShape) => polygonAreaM2((r.coordinates as { points?: { x: number; y: number }[] }).points ?? []);
    const largest = rooms.reduce<FloorMapShape | null>((a, r) => (!a || area(r) > area(a) ? r : a), null);
    finish();
    if (largest) {
      useEditorUiStore.getState().setWalkRoomId(null);
      useEditorUiStore.getState().setFocusRoomId(largest.id);
    }
    useFloorMapStore.getState().setViewMode('3d');
  };

  const nextRoom = () => {
    pastFirstRoom.current = true;
    setFiles([]);
    setAnswers([]);
    setProposal(null);
    setRows([]);
    setRoomName(null);
    setStep('camera');
  };

  const back = () => {
    if (sheet) return setSheet(null);
    // Handed over by Lägg in or the room panel: the first step's way back is out, to where you came from.
    if (step === 'camera' && (initialFiles?.length || presetRoomProp)) return onClose();
    if (step === 'room') return setStep('camera');
    if (step === 'rows') return setStep(roomQuestion ? 'room' : 'camera');
    if (step === 'q') {
      if (qi === 0) return setStep('rows');
      // Back to a connection question takes its answer back too.
      const prev = qi - 1 >= colorQuestions.length ? connQs[qi - 1 - colorQuestions.length] : undefined;
      if (prev) remindersRef.current = remindersRef.current.filter((r) => r !== prev);
      const prevRound = roundQs[qi - 1 - colorQuestions.length - connQs.length];
      if (prevRound) roundRef.current = roundRef.current.filter((id) => id !== prevRound.shape.id);
      const prevOpen = openQs[qi - 1 - colorQuestions.length - connQs.length - roundQs.length];
      if (prevOpen) openRef.current = openRef.current.filter((id) => id !== prevOpen.shape.id);
      return setQi(qi - 1);
    }
  };

  // Changing a row is wanting it: a row that was already there (unticked) is ticked by the change.
  const patchRow = (id: string, patch: Partial<PhotoRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch, changed: true, keep: true } : r)));
  const toggleRow = (id: string) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, keep: !r.keep } : r)));
  const removeRow = (id: string) => {
    setRows((rs) => rs.filter((r) => r.id !== id));
    setSheet(null);
  };
  // A surface the photos did not see is added by hand, then chosen in the same sheet as a change (Carl 27 nov).
  const addSurface = (row: PhotoRow) => {
    setRows((rs) => [...rs, row]);
    setSheet({ type: 'change', rowId: row.id });
  };
  const addThing = (libraryId: string) => {
    setRows((rs) => [...rs, { id: `added:${libraryId}:${rs.length}`, kind: 'item', label: libraryId, libraryId, count: 1, hex: null, colorName: null, keep: true, addedByUser: true }]);
    setSheet(null);
    setSearch('');
  };

  // ── Words for a row ───────────────────────────────────────────────────
  const thingName = (id: string | undefined) => {
    const def = id ? getUnifiedObjectById(id) : undefined;
    return def ? t(def.nameKey, def.name) : id ?? '';
  };
  const rowWhat = (r: PhotoRow) => {
    if (r.kind === 'floor') {
      const m = floorMaterialLabel(r.floorMaterial);
      const name = m ? t(m.key, m.fallback) : r.floorMaterial ?? '';
      const laid = r.herringbone ? t('photos.herringbone', '{{name}}, fiskben', { name }) : name;
      // The colour by its name, as the walls' row says it: the same mosaic reads the same on both.
      return [laid, (r.colorName ?? '').trim()].filter(Boolean).join(', ');
    }
    if (r.kind === 'tiles') {
      const m = WALL_BAND_MATERIALS.find((b) => b.value === r.bandMaterial);
      const name = (r.colorName ?? '').trim();
      return [m ? t(m.labelKey, m.fallback) : '', name].filter(Boolean).join(', ');
    }
    if (r.kind === 'item') return (r.count ?? 1) > 1 ? `${thingName(r.libraryId)} × ${r.count}` : thingName(r.libraryId);
    const name = r.colorName ?? r.hex ?? '';
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  const rowKind = (r: PhotoRow) => {
    const kind = {
      floor: t('photos.kind.floor', 'Golv'),
      walls: t('photos.kind.walls', 'Väggar'),
      tiles: r.bandFull ? t('photos.kind.tilesFull', 'Väggarna, hela höjden') : t('photos.kind.tilesHalf', 'Väggarna, nedre delen'),
      ceiling: t('photos.kind.ceiling', 'Tak'),
      worktop: t('photos.kind.worktop', 'Bänkskiva'),
      fronts: t('photos.kind.fronts', 'Skåpluckor'),
      item: r.addedByUser ? t('photos.kind.addedToList', 'Tillagd av dig · till rummets lista') : t('photos.kind.toList', 'Möbel · till rummets lista'),
    }[r.kind];
    if (r.changed && !r.addedByUser) return t('photos.changed', '{{kind}} · ändrad', { kind });
    if (r.same && !r.keep) return t('photos.sameRow', '{{kind}} · stämmer redan', { kind });
    if (r.before) return t('photos.today', '{{kind}} · i dag {{was}}', { kind, was: r.before.label ?? t('photos.anotherColor', 'en annan färg') });
    return kind;
  };
  const seenLine = (seen: ReturnType<typeof photoSeen>) => {
    const floor = seen.floor ? floorMaterialLabel(seen.floor) : null;
    const parts = [
      floor ? t(floor.key, floor.fallback).toLowerCase() : null,
      seen.wallTiles === 'mosaic' ? t('photos.seen.mosaic', 'mosaik på väggarna') : seen.wallTiles === 'tile' ? t('photos.seen.tiles', 'kakel på väggarna') : null,
      ...seen.things,
    ].filter(Boolean);
    return parts.length ? parts.join(', ') : t('photos.seen.nothing', 'inget att fylla i');
  };
  const listNames = (things: { libraryId: string }[]) => things.map((x) => thingName(x.libraryId).toLowerCase()).join(', ');

  const furniture = FURNITURE_OBJECTS.filter((d) => !search.trim() || t(d.nameKey, d.name).toLowerCase().includes(search.trim().toLowerCase()));
  const kept = rowsToApply(rows).length;
  const has = (k: PhotoRow['kind']) => rows.some((r) => r.kind === k);
  const blank = { label: '', hex: null, colorName: null, keep: false, addedByUser: true };
  const missingSurfaces: { kind: string; label: string; row: PhotoRow }[] = [];
  if (!has('floor')) missingSurfaces.push({ kind: 'floor', label: t('photos.kind.floor', 'Golv'), row: { ...blank, id: 'floor', kind: 'floor' } });
  if (!has('walls')) missingSurfaces.push({ kind: 'walls', label: t('photos.addPaint', 'Väggfärg'), row: { ...blank, id: 'walls', kind: 'walls' } });
  if (!has('tiles')) missingSurfaces.push({ kind: 'tiles', label: t('photos.addTiles', 'Kakel eller mosaik på väggarna'), row: { ...blank, id: 'tiles', kind: 'tiles', bandMaterial: 'tile', bandFull: true } });
  if (!has('ceiling')) missingSurfaces.push({ kind: 'ceiling', label: t('photos.kind.ceiling', 'Tak'), row: { ...blank, id: 'ceiling', kind: 'ceiling' } });
  const dots: Step[] = ['camera', 'rows', 'q', 'done'];
  const choosing = step === 'picking' || step === 'pick';
  const at = dots.indexOf(choosing || step === 'reading' || step === 'room' ? 'camera' : step);
  const firstStep = choosing || step === 'camera' || step === 'reading' || step === 'done';
  const backLeaves = !sheet && step === 'camera' && !!(initialFiles?.length || presetRoomProp);
  const shownRoom = roomName ?? t('photos.thisRoom', 'Rummet');
  const changing = sheet?.type === 'change' ? rows.find((r) => r.id === sheet.rowId) : undefined;
  // The row a colour sheet changes, also from a question's Annan färg: the title says what and where.
  const sheetRow = changing ?? (sheet?.type === 'other' ? rows.find((r) => r.id === sheet.q.rowId) : undefined);
  const sheetTitle = (r: PhotoRow) => {
    const room = shownRoom;
    if (r.kind === 'item') return t('photos.sheet.item', '{{thing}} i {{room}}', { thing: thingName(r.libraryId), room });
    return {
      floor: t('photos.sheet.floor', 'Golv i {{room}}', { room }),
      walls: t('photos.sheet.walls', 'Väggfärg i {{room}}', { room }),
      tiles: t('photos.sheet.tiles', 'Kakel i {{room}}', { room }),
      ceiling: t('photos.sheet.ceiling', 'Tak i {{room}}', { room }),
      worktop: t('photos.sheet.worktop', 'Bänkskiva i {{room}}', { room }),
      fronts: t('photos.sheet.fronts', 'Skåpluckor i {{room}}', { room }),
    }[r.kind];
  };
  const q = colorQuestions[qi];
  // The same tiles on floor and walls in one tap (Carl 27 nov: the bathroom's mosaic was read on the walls only).
  const TILE_FOR_FLOOR: Record<string, string> = { mosaic: 'mosaik', tile: 'klinker' };
  const BAND_FOR_FLOOR: Record<string, 'mosaic' | 'tile'> = { mosaik: 'mosaic', klinker: 'tile', kakel: 'tile' };
  const sameAs = (() => {
    if (!changing) return null;
    if (changing.kind === 'floor') {
      const band = rows.find((r) => r.kind === 'tiles' && r.bandMaterial && TILE_FOR_FLOOR[r.bandMaterial]);
      if (!band) return null;
      return {
        title: t('photos.sameAsWalls', 'Samma som väggarna'),
        what: rowWhat(band),
        hex: band.hex,
        patch: { floorMaterial: TILE_FOR_FLOOR[band.bandMaterial!], herringbone: false, hex: band.hex, colorName: band.colorName } as Partial<PhotoRow>,
      };
    }
    if (changing.kind === 'tiles') {
      const floor = rows.find((r) => r.kind === 'floor' && r.floorMaterial && BAND_FOR_FLOOR[r.floorMaterial]);
      if (!floor) return null;
      return {
        title: t('photos.sameAsFloor', 'Samma som golvet'),
        what: rowWhat(floor),
        hex: floor.hex,
        patch: { bandMaterial: BAND_FOR_FLOOR[floor.floorMaterial!], hex: floor.hex, colorName: floor.colorName } as Partial<PhotoRow>,
      };
    }
    return null;
  })();
  const qRow = q ? rows.find((r) => r.id === q.rowId) : undefined;

  // Over everything, the planner's top bar too: the flow has its own way back and out. On a desktop it is
  // a phone-sized card over the plan, the same steps.
  return createPortal(
    <>
    <PhotoZoom srcs={zoom?.srcs ?? []} index={zoom?.index ?? null} captions={zoom?.captions} onIndex={(index) => setZoom((z) => z && { ...z, index })} onClose={() => setZoom(null)} />
    <div className="fixed inset-0 z-[99] hidden bg-black/10 md:block" aria-hidden="true" />
    <div className="fixed inset-0 z-[100] flex flex-col bg-background md:inset-auto md:right-6 md:top-1/2 md:h-[min(760px,90vh)] md:w-[420px] md:-translate-y-1/2 md:overflow-hidden md:rounded-xl md:border md:shadow-xl" data-testid="room-photos-flow">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-2">
        <button type="button" onClick={back} aria-label={backLeaves ? t('photos.backLeaves', 'Stäng, tolkningen finns kvar') : t('photos.back', 'Tillbaka')} title={backLeaves ? t('photos.backLeaves', 'Stäng, tolkningen finns kvar') : undefined} className={cn('flex h-10 w-10 items-center justify-center', firstStep && !sheet && !(step === 'camera' && (initialFiles?.length || presetRoomProp)) && 'invisible')} data-testid="room-photos-back">
          <ChevronLeft className="h-6 w-6" />
        </button>
        <span className="flex-1 truncate text-center text-sm font-medium">{choosing || step === 'camera' || step === 'reading' ? t('photos.title', 'Foton fyller rummet') : shownRoom}</span>
        <div className="flex w-10 items-center justify-end gap-1" aria-hidden="true">
          {dots.map((d, i) => (
            <span key={d} className={cn('h-1.5 rounded-full', i === at ? 'w-4 bg-primary' : i < at ? 'w-1.5 bg-primary' : 'w-1.5 bg-muted')} />
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label={t('photos.close', 'Stäng, det du bekräftat finns kvar')} className="flex h-10 w-10 items-center justify-center text-muted-foreground" data-testid="room-photos-close">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4 pt-5">
        {step === 'camera' && (
          <>
            <h2 className="text-xl font-medium">
              {initialFiles?.length
                ? t('photos.yourPhotos', 'Dina foton')
                : roomsDone
                  ? t('photos.nextRoomTitle', 'Nästa rum')
                  : t('photos.cameraTitle', 'Fota rummet du står i')}
            </h2>
            {!initialFiles?.length && <p className="mt-1 text-sm text-muted-foreground">{t('photos.cameraHint', 'Två till fyra foton, gärna från dörren så golvet syns.')}</p>}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {previews.map((src, i) =>
                isHeicFile(files[i]) ? (
                  // HEIC cannot be drawn in Chrome before it is made a JPEG at reading: a quiet tile, never a broken image.
                  <span key={src} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md bg-muted text-xs text-muted-foreground">
                    <Camera className="h-5 w-5" />
                    {t('photos.photoN', 'Foto {{n}}', { n: i + 1 })}
                  </span>
                ) : (
                  <button key={src} type="button" onClick={() => setZoom({ srcs: previews.filter((_, j) => !isHeicFile(files[j])), index: previews.filter((_, j) => j < i && !isHeicFile(files[j])).length })} title={t('photos.zoom.open', 'Klicka för att se fotot större')} className="block">
                    <img src={src} alt={t('photos.photoN', 'Foto {{n}}', { n: i + 1 })} className="aspect-square w-full cursor-zoom-in rounded-md object-cover" />
                  </button>
                ),
              )}
              <button type="button" onClick={() => fileInput.current?.click()} className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed text-sm text-muted-foreground" data-testid="room-photos-take">
                <Camera className="h-6 w-6" />
                {files.length ? t('photos.takeMore', 'Ett till') : t('photos.take', 'Ta foto')}
              </button>
            </div>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              className="hidden"
              data-testid="room-photos-input"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                if (picked.length) setFiles((f) => [...f, ...picked].slice(0, 8));
                e.target.value = '';
              }}
            />
            <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto bg-background px-4 pb-5 pt-4">
              <p className="mb-2 text-center text-xs text-muted-foreground">{keepsPhotos()
                  ? t('photos.privacyKept', 'En AI läser fotona, och de sparas på rummet. Inget ritas förrän du bekräftat.')
                  : t('photos.privacy', 'Fotona läses av en AI och sparas inte. Inget ritas förrän du bekräftat.')}</p>
              <Button className="h-12 w-full" disabled={!files.length} onClick={() => void read()} data-testid="room-photos-read">
                {readFailed
                  ? t('photos.retry', 'Försök igen ({{count}} foton)', { count: files.length })
                  : t('photos.read', 'Läs {{count}} foton', { count: files.length })}
              </Button>
            </div>
          </>
        )}

        {step === 'picking' && <PickingStep {...looked} />}
        {step === 'pick' && picked && (
          <PickStep
            result={picked}
            roomNames={!roomSoft && presetRoomProp ? [presetRoomProp] : planRooms.map((r) => r.name!.trim())}
            chosen={chosen}
            onChosen={setChosen}
            onZoom={zoomPicked}
            onRead={() => void read([...chosen].sort((a, b) => a - b).map((i) => picked.photos[i].file))}
          />
        )}

        {step === 'reading' && (
          <div className="flex flex-col" data-testid="room-photos-reading">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
              {t('photos.reading', 'Läser fotona, {{done}} av {{count}}', { done: readCount, count: files.length })}
            </p>
            {readSoFar.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground" data-testid="room-photos-reading-rooms">
                {[...readSoFar.reduce((m, r) => m.set(r.seen.room, (m.get(r.seen.room) ?? 0) + 1), new Map<string | null, number>())]
                  .sort((a, b) => (a[0] === null ? 1 : b[0] === null ? -1 : b[1] - a[1]))
                  .map(([room, n]) => t('photos.seen.count', '{{room}} ({{count}})', { room: room ?? t('photos.seen.noRoom', 'Inget rum'), count: n }))
                  .join(' · ')}
              </p>
            )}
            <ul className="mt-3 flex flex-col gap-2">
              {readSoFar.map((r, i) => (
                <li key={r.src} className="flex items-center gap-3" data-testid="room-photos-read-row">
                  <button type="button" onClick={() => setZoom({ srcs: readSoFar.map((x) => x.src), index: i, captions: readSoFar.map((x) => [x.seen.room ?? t('photos.seen.noRoomLong', 'Inget rum i ritningen'), seenLine(x.seen)].filter(Boolean).join(' · ')) })} title={t('photos.zoom.open', 'Klicka för att se fotot större')} className="shrink-0">
                    <img src={r.src} alt="" className="h-12 w-12 cursor-zoom-in rounded-md object-cover" />
                  </button>
                  <span className="flex min-w-0 flex-col">
                    <span className={cn('truncate text-sm', !r.seen.room && 'text-muted-foreground')}>{r.seen.room ?? t('photos.seen.noRoomLong', 'Inget rum i ritningen')}</span>
                    <span className="truncate text-xs text-muted-foreground">{seenLine(r.seen)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 'room' && roomQuestion && (
          <>
            <h2 className="text-xl font-medium">{t('photos.whichRoom', 'Vilket rum är det här?')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {seenElsewhere
                ? t('photos.whichRoomMarked', 'Du markerade {{marked}}. Fotona ser ut som {{seen}}.', { marked: roomName, seen: seenElsewhere })
                : t('photos.whichRoomHint', 'Fotona passar flera rum i ritningen.')}
            </p>
            {previews[0] && <img src={previews[0]} alt="" className="mt-4 aspect-[4/3] w-full rounded-lg object-cover" />}
            <div className="mt-4 flex flex-col gap-2">
              {roomQuestion.options.map((o, i) => (
                <Button key={o.value} variant={i === 0 ? 'default' : 'outline'} className="h-12" onClick={() => pickRoom(o.value)} data-testid="room-photos-room-option">
                  {o.label}
                </Button>
              ))}
              <button type="button" className="h-10 text-sm font-medium text-primary" onClick={() => setSheet({ type: 'room' })}>
                {t('photos.otherRoom', 'Ett annat rum')}
              </button>
              <button type="button" className="h-10 text-sm text-muted-foreground" onClick={() => skipPhotos(files)} data-testid="room-photos-skip-group">
                {t('photos.skipGroup', { count: files.length, defaultValue_one: 'Hoppa över fotot, det hör inte till något rum', defaultValue_other: 'Hoppa över de {{count}} fotona, de hör inte till något rum' })}
              </button>
            </div>
          </>
        )}

        {step === 'rows' && (
          <>
            <h2 className="text-xl font-medium">{shownRoom}</h2>
            <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground" data-testid="room-photos-why">
              <span>
                {{
                  marked: t('photos.why.marked', 'Du markerade rummet'),
                  placed: t('photos.why.placed', 'Fotona hör till rummet du valde'),
                  photos: t('photos.why.photos', 'Så ser det ut på fotona'),
                  chosen: t('photos.why.chosen', 'Du valde rummet'),
                }[roomWhy]}
              </span>
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setSheet({ type: 'room' })} data-testid="room-photos-change-room">
                {t('photos.changeRoom', 'Byt rum')}
              </button>
            </p>
            <div className="-mx-4 mt-3 flex shrink-0 gap-2 overflow-x-auto px-4 pb-1" data-testid="room-photos-strip">
              {previews.map((src, i) => (
                <button key={src} type="button" onClick={() => setZoom({ srcs: previews, index: i })} title={t('photos.zoom.open', 'Klicka för att se fotot större')} className="shrink-0">
                  <img src={src} alt="" className="h-20 w-28 cursor-zoom-in rounded-md object-cover" />
                </button>
              ))}
            </div>
            <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              <RenaidaMark />
              {t('photos.rowsHint', 'Det här såg jag i fotona. Tryck på en rad för att ändra den.')}
            </p>
            <div className="mt-4 divide-y rounded-lg border">
              {rows.map((r) => (
                <div key={r.id} className={cn('flex items-center gap-3 px-3 py-2', r.same && !r.keep && 'opacity-70')} data-testid="room-photos-row" data-same={r.same && !r.keep ? 'true' : undefined}>
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setSheet({ type: 'change', rowId: r.id })}>
                    <span className="h-10 w-10 shrink-0 rounded-md border" style={swatchStyle(r.hex)} />
                    <span className="flex min-w-0 flex-col">
                      <span className={cn('truncate text-[15px]', !r.keep && 'text-muted-foreground', !r.keep && !r.same && 'line-through')}>{rowWhat(r)}</span>
                      <span className="truncate text-xs text-muted-foreground">{rowKind(r)}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={r.keep}
                    aria-label={t('photos.keep', 'Ta med')}
                    onClick={() => toggleRow(r.id)}
                    className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', r.keep ? 'bg-primary text-primary-foreground' : 'border-2 border-muted')}
                  >
                    {r.keep && <Check className="h-4 w-4" />}
                  </button>
                </div>
              ))}
              {!!proposal?.alreadyDrawn.length && (
                <p className="px-3 py-2 text-xs text-muted-foreground">{t('photos.alreadyDrawn', 'Finns redan i ritningen: {{names}}', { names: listNames(proposal.alreadyDrawn) })}</p>
              )}
              {!!proposal?.forDesktop.length && (
                <p className="px-3 py-2 text-xs text-muted-foreground">{t('photos.forDesktop', 'Sågs, ritas på datorn: {{names}}', { names: listNames(proposal.forDesktop) })}</p>
              )}
              <button type="button" className="flex w-full items-center gap-3 px-3 py-3 text-left text-[15px] text-primary" onClick={() => setSheet({ type: 'add' })} data-testid="room-photos-add">
                <Plus className="h-5 w-5" />
                {t('photos.addMissed', 'Lägg till något vi missade')}
              </button>
            </div>
            <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto bg-background px-4 pb-5 pt-4">
              <Button className="h-12 w-full" onClick={afterRows} data-testid="room-photos-keep">
                {kept ? t('photos.keepN', 'Ta med {{count}}', { count: kept }) : t('photos.nothingNew', 'Inget nytt, gå vidare')}
              </Button>
            </div>
          </>
        )}

        {step === 'q' && conn && (
          <>
            <h2 className="text-xl font-medium">{connTitle(conn)}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {[conn.toRoom ? t('photos.towards', 'Mot {{room}}', { room: conn.toRoom }) : null, conn.where].filter(Boolean).join(', ')}
            </p>
            {(previews[conn.photo ?? 0] ?? previews[0]) && <img src={previews[conn.photo ?? 0] ?? previews[0]} alt="" className="mt-4 aspect-[4/3] w-full rounded-lg object-cover" />}
            <p className="mt-3 text-xs text-muted-foreground">{t('photos.connHint', 'Det ritas in på datorn, där väggen och måtten finns. Rummet får en påminnelse.')}</p>
            <div className="mt-4 flex flex-col gap-2">
              <Button
                className="h-12"
                onClick={() => {
                  remindersRef.current = [...remindersRef.current, conn];
                  nextQuestion();
                }}
                data-testid="room-photos-conn-add"
              >
                {t('photos.addReminder', 'Lägg till, rita in på datorn')}
              </Button>
              <button type="button" className="h-10 text-sm text-muted-foreground" onClick={nextQuestion}>
                {t('photos.notThere', 'Finns inte, hoppa över')}
              </button>
            </div>
          </>
        )}

        {step === 'q' && roundQ && (() => {
          // A rug is "en", a table "ett": the line names the thing as the photo shows it.
          const rug = unifiedIdOf(roundQ.shape) === 'furniture_rug';
          const thing = thingName(unifiedIdOf(roundQ.shape)).toLowerCase();
          return (
            <>
              <h2 className="text-xl font-medium">
                {rug ? t('photos.seenRoundRug', 'Fotot visar en rund {{thing}}', { thing }) : t('photos.seenRound', 'Fotot visar ett runt {{thing}}', { thing })}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('photos.seenRoundWhy', 'Ritningen har den kantig. Storleken står kvar.')}</p>
              {(previews[roundQ.photo] ?? previews[0]) && <img src={previews[roundQ.photo] ?? previews[0]} alt="" className="mt-4 aspect-[4/3] w-full rounded-lg object-cover" />}
              <div className="mt-4 flex flex-col gap-2">
                <Button
                  className="h-12"
                  onClick={() => {
                    roundRef.current = [...roundRef.current, roundQ.shape.id];
                    nextQuestion();
                  }}
                  data-testid="room-photos-round-yes"
                >
                  {rug ? t('photos.makeRoundRug', 'Gör den rund') : t('photos.makeRound', 'Gör det runt')}
                </Button>
                <button type="button" className="h-10 text-sm text-muted-foreground" onClick={nextQuestion} data-testid="room-photos-round-skip">
                  {t('photos.keepSquare', 'Behåll kantig')}
                </button>
              </div>
            </>
          );
        })()}

        {step === 'q' && openQ && (
          <>
            <h2 className="text-xl font-medium">{t('photos.seenOpen', 'Fotot visar en öppning utan dörr mot {{room}}', { room: openQ.toRoom })}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('photos.seenOpenWhy', 'Ritningen har en dörr där. Måtten står kvar.')}</p>
            {(previews[openQ.photo] ?? previews[0]) && <img src={previews[openQ.photo] ?? previews[0]} alt="" className="mt-4 aspect-[4/3] w-full rounded-lg object-cover" />}
            {openQ.where && <p className="mt-2 text-xs text-muted-foreground">{openQ.where}</p>}
            <div className="mt-4 flex flex-col gap-2">
              <Button
                className="h-12"
                onClick={() => {
                  openRef.current = [...openRef.current, openQ.shape.id];
                  nextQuestion();
                }}
                data-testid="room-photos-open-yes"
              >
                {t('photos.makeOpening', 'Gör till öppning')}
              </Button>
              <button type="button" className="h-10 text-sm text-muted-foreground" onClick={nextQuestion} data-testid="room-photos-open-skip">
                {t('photos.keepDoor', 'Behåll dörren')}
              </button>
            </div>
          </>
        )}

        {step === 'q' && !conn && !roundQ && !openQ && q && qRow && (
          <>
            <h2 className="text-xl font-medium">{rowKind({ ...qRow, changed: false })}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('photos.whiteOrOff', 'Vit eller bruten vit? Det syns inte säkert på ett foto.')}</p>
            {(previews[q.photo ?? 0] ?? previews[0]) && <img src={previews[q.photo ?? 0] ?? previews[0]} alt="" className="mt-4 aspect-[4/3] w-full rounded-lg object-cover" />}
            <div className="mt-4 flex flex-col gap-2">
              {q.options.map((o, i) => (
                <Button
                  key={o.value}
                  variant={i === 0 ? 'default' : 'outline'}
                  className="h-12 gap-3"
                  onClick={() => {
                    patchRow(qRow.id, { hex: o.hex ?? o.value, colorName: t(`photos.color.${o.label}`, o.label === 'white' ? 'Vit' : 'Bruten vit') });
                    nextQuestion();
                  }}
                >
                  <span className="h-5 w-5 rounded-full border" style={swatchStyle(o.hex)} />
                  {t(`photos.color.${o.label}`, o.label === 'white' ? 'Vit' : 'Bruten vit')}
                </Button>
              ))}
              <div className="flex justify-between">
                <button type="button" className="h-10 text-sm font-medium text-primary" onClick={() => setSheet({ type: 'other', q })}>
                  {t('photos.otherColor', 'Annan färg')}
                </button>
                <button type="button" className="h-10 text-sm text-muted-foreground" onClick={nextQuestion}>
                  {t('photos.skip', 'Hoppa över')}
                </button>
              </div>
            </div>
          </>
        )}

        {step === 'done' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-xl font-medium">
              {initialFiles?.length && !queue.length && doneRooms.length > 1
                ? t('photos.allDone', { count: doneRooms.length, defaultValue_one: '1 rum ifyllt', defaultValue_other: '{{count}} rum ifyllda' })
                : t('photos.roomDone', '{{room}} är klart', { room: shownRoom })}
            </h2>
            {initialFiles?.length && !queue.length && doneRooms.length > 1 && (
              <p className="mt-1 text-sm text-muted-foreground">{doneRooms.join(', ')}</p>
            )}
            {furnishedCount > 0 && (
              <p className="mt-1 text-sm text-muted-foreground" data-testid="room-photos-furnished">
                {t('photos.furnished', { count: furnishedCount, defaultValue_one: '1 möbel utställd som förslag. Flytta den eller ta bort den i rummets panel.', defaultValue_other: '{{count}} möbler utställda som förslag. Flytta dem eller ta bort alla i rummets panel.' })}
              </p>
            )}
            <p className="mt-1 text-sm text-muted-foreground">
              {listedCount > 0
                ? t('photos.roomDoneListed', { count: listedCount, done: drawnCount, defaultValue_one: '{{done}} saker ifyllda. 1 möbel väntar i rummets lista: ställ ut den på datorn, där den står.', defaultValue_other: '{{done}} saker ifyllda. {{count}} möbler väntar i rummets lista: ställ ut dem på datorn, där de står.' })
                : t('photos.roomDoneFilled', '{{count}} saker ifyllda i ritningen.', { count: drawnCount })}
            </p>
            {keptCount > 0 && (
              <p className="mt-1 text-sm text-muted-foreground" data-testid="room-photos-kept">
                {t('photos.kept', { count: keptCount, room: shownRoom, defaultValue_one: 'Fotot sparas som före-bild i {{room}}.', defaultValue_other: 'De {{count}} fotona sparas som före-bilder i {{room}}.' })}
              </p>
            )}
            {onlyRoomless && (
              <p className="mt-4 text-sm text-muted-foreground" data-testid="room-photos-roomless">
                {t('photos.roomless', { count: queue[0].pairs.length, defaultValue_one: '1 foto hörde inte till något rum, till exempel fasaden eller en detalj. Det sparas inte.', defaultValue_other: '{{count}} foton hörde inte till något rum, till exempel fasaden eller en detalj. De sparas inte.' })}
              </p>
            )}
            <div className="mt-8 flex w-full flex-col gap-2">
              {onlyRoomless ? (
                <>
                  <Button className="h-12" onClick={() => lookIn3D(letRoomlessGo)} data-testid="room-photos-3d">
                    {t('photos.finish3d', 'Klart, titta i 3D')}
                  </Button>
                  <Button variant="ghost" className="h-12" onClick={letRoomlessGo} data-testid="room-photos-finish">
                    {t('photos.finishPlan', 'Visa ritningen')}
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-12"
                    onClick={() => {
                      const [next] = queue;
                      setQueue([]);
                      setSheet(null);
                      openGroup(next, planRooms);
                    }}
                    data-testid="room-photos-next-group"
                  >
                    {t('photos.pickRoomsForThem', 'Välj rum för dem')}
                  </Button>
                </>
              ) : queue.length > 0 ? (
                <Button
                  className="h-12"
                  onClick={() => {
                    const [next, ...rest] = queue;
                    setQueue(rest);
                    setSheet(null);
                    openGroup(next, planRooms);
                  }}
                  data-testid="room-photos-next-group"
                >
                  {queue[0].room
                    ? t('photos.nextGroup', 'Nästa: {{room}} ({{count}} foton)', { room: queue[0].room, count: queue[0].pairs.length })
                    : t('photos.nextUnknown', 'Nästa: {{count}} foton utan rum', { count: queue[0].pairs.length })}
                </Button>
              ) : initialFiles?.length ? (
                // Every photo handed over is gone through: the end, not an empty camera.
                <>
                  <Button className="h-12" onClick={() => lookIn3D(onClose)} data-testid="room-photos-3d">
                    {t('photos.finish3d', 'Klart, titta i 3D')}
                  </Button>
                  <Button variant="ghost" className="h-12" onClick={onClose} data-testid="room-photos-finish">
                    {t('photos.finishPlan', 'Visa ritningen')}
                  </Button>
                </>
              ) : (
                <Button className="h-12" onClick={nextRoom} data-testid="room-photos-next-room">
                  {t('photos.nextRoom', 'Fota nästa rum')}
                </Button>
              )}
              {!onlyRoomless && (queue.length > 0 || !initialFiles?.length) && (
                <Button variant="ghost" className="h-12" onClick={onClose}>
                  {t('photos.later', 'Resten senare')}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {sheet && (
        <>
          <div className="fixed inset-0 z-[101] bg-black/30" onClick={() => setSheet(null)} aria-hidden="true" />
          {/* Inside the card on a desktop (its transform makes it the sheet's frame): the title stays on top, the
              buttons at the bottom, only the choices scroll (Carl 11 dec: the title was cut off above the card). */}
          <div className="fixed inset-x-0 bottom-0 z-[102] flex max-h-[75dvh] flex-col rounded-t-2xl bg-background md:absolute md:max-h-[85%]" data-testid="room-photos-sheet">
            <div className="shrink-0 px-4 pb-3 pt-4">
              <h3 className="text-base font-medium" data-testid="room-photos-sheet-title">
                {sheet.type === 'add' ? t('photos.whatsMissing', 'Vad saknas?') : sheet.type === 'room' ? t('photos.whichRoom', 'Vilket rum är det här?') : sheetRow ? sheetTitle(sheetRow) : t('photos.insteadTitle', 'Vad är det i stället?')}
              </h3>
              {sheetRow && <p className="mt-0.5 text-sm text-muted-foreground">{t('photos.insteadTitle', 'Vad är det i stället?')}</p>}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4">

            {sheet.type === 'room' && (
              <div className="flex flex-col gap-1">
                {planRooms.map((r) => (
                  <button key={r.id} type="button" className="h-11 rounded-md px-3 text-left hover:bg-muted" onClick={() => pickRoom(r.name!.trim())}>
                    {r.name}
                  </button>
                ))}
              </div>
            )}

            {sameAs && (
              <button
                type="button"
                className="mb-3 flex h-14 w-full items-center gap-3 rounded-lg border px-3 text-left hover:bg-muted"
                onClick={() => {
                  patchRow(changing!.id, sameAs.patch);
                  setSheet(null);
                }}
                data-testid="room-photos-same-as"
              >
                <span className="h-9 w-9 shrink-0 rounded-md border" style={swatchStyle(sameAs.hex)} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] font-medium">{sameAs.title}</span>
                  <span className="truncate text-xs text-muted-foreground">{sameAs.what}</span>
                </span>
              </button>
            )}
            {changing?.kind === 'tiles' && (
              <div className="mb-4 flex flex-col gap-1">
                {WALL_BAND_MATERIALS.filter((m) => m.value === 'tile' || m.value === 'mosaic' || m.value === 'panel').map((m) => (
                  <button key={m.value} type="button" className={cn('h-11 rounded-md px-3 text-left hover:bg-muted', changing.bandMaterial === m.value && 'bg-muted font-medium')} onClick={() => patchRow(changing.id, { bandMaterial: m.value as PhotoRow['bandMaterial'] })}>
                    {t(m.labelKey, m.fallback)}
                  </button>
                ))}
              </div>
            )}
            {changing?.kind === 'floor' && (
              <div className="mb-4 flex flex-col gap-1">
                {FLOOR_CHOICES.map((c) => (
                  <button key={c.value} type="button" className={cn('h-11 rounded-md px-3 text-left hover:bg-muted', changing.floorMaterial === c.value && 'bg-muted font-medium')} onClick={() => patchRow(changing.id, { floorMaterial: c.value, herringbone: false })}>
                    {t(c.key, c.fallback)}
                  </button>
                ))}
              </div>
            )}
            {(sheet.type === 'other' || (changing && changing.kind !== 'item')) && (
              <>
                {changing?.kind === 'floor' && <p className="mb-2 text-xs font-medium text-muted-foreground">{t('photos.color.title', 'Färg')}</p>}
                <div className="grid grid-cols-4 gap-3" data-testid="room-photos-palette">
                  {[
                    // The colours read in these photos first: the same mosaic on floor and wall is one tap.
                    ...seenColors(answers, { room: roomName, kind: sheetRow?.kind }).map((c) => ({ hex: c.hex, name: c.name, seen: true })),
                    ...WALL_PAINT_CHIPS.map((c) => ({ hex: c.hex, name: t(c.labelKey, c.fallback), seen: false })),
                  ].map((c) => (
                    <button
                      key={`${c.seen}:${c.hex}:${c.name}`}
                      type="button"
                      className="flex flex-col items-center gap-1 text-center text-xs"
                      onClick={() => {
                        const id = sheet.type === 'other' ? sheet.q.rowId! : changing!.id;
                        patchRow(id, { hex: c.hex, colorName: c.name });
                        setSheet(null);
                        if (sheet.type === 'other') nextQuestion();
                      }}
                    >
                      <span className={cn('h-12 w-12 rounded-lg border', c.seen && 'ring-2 ring-primary/30')} style={swatchStyle(c.hex)} />
                      {c.name}
                    </button>
                  ))}
                </div>
              </>
            )}


            {sheet.type === 'add' && missingSurfaces.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2" data-testid="room-photos-add-surfaces">
                {missingSurfaces.map((m) => (
                  <Button key={m.kind} variant="outline" className="h-10" onClick={() => addSurface(m.row)} data-testid={`room-photos-add-${m.kind}`}>
                    {m.label}
                  </Button>
                ))}
              </div>
            )}
            {(sheet.type === 'add' || changing?.kind === 'item') && (
              <>
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('photos.searchLibrary', 'Sök i biblioteket')} className="mb-2" />
                <div className="flex flex-col gap-1 pb-2">
                  {furniture.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className="h-11 shrink-0 rounded-md px-3 text-left hover:bg-muted"
                      onClick={() => {
                        if (sheet.type === 'add') addThing(d.id);
                        else {
                          patchRow(changing!.id, { libraryId: d.id });
                          setSheet(null);
                          setSearch('');
                        }
                      }}
                    >
                      {t(d.nameKey, d.name)}
                    </button>
                  ))}
                </div>
              </>
            )}

            </div>
            <div className="shrink-0 border-t px-4 pb-4 pt-2">
              {changing && (
                <button type="button" className="h-11 w-full rounded-md text-sm text-destructive" onClick={() => removeRow(changing.id)}>
                  {t('photos.remove', 'Ta bort, finns inte här')}
                </button>
              )}
              <Button variant="ghost" className="h-11 w-full" onClick={() => setSheet(null)}>
                {changing?.kind === 'floor' ? t('common.done', 'Klar') : t('common.cancel', 'Avbryt')}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
    </>,
    document.body,
  );
}
