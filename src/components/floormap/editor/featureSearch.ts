/**
 * The palette's search finds what is not an object too (stability sprint pass
 * 7, C-F16 / CW-F16 / F217): "bänkskiva" gave nothing because the worktop
 * comes by itself over the base units; "glasvägg" is a kind of wall, the
 * dimension chain shows on a selected wall, a door is a tool. Each entry says
 * where the thing lives and a click takes the person there.
 */

export type FeatureId =
  | 'worktop' | 'plinth' | 'glassWall' | 'dimensionChain' | 'cabinetChain' | 'measure'
  | 'door' | 'window' | 'sliding' | 'passage' | 'niche'
  | 'wall' | 'room' | 'text' | 'wallView' | 'view3d' | 'shortcuts' | 'calibrate' | 'floor' | 'takeoff'
  | 'line' | 'rectangle' | 'circle' | 'import';

export interface FeatureEntry {
  id: FeatureId;
  /** Search words, Swedish and English, lower case. */
  words: string[];
  labelKey: string;
  label: string;
  hintKey: string;
  hint: string;
}

export const FEATURES: FeatureEntry[] = [
  { id: 'worktop', words: ['bänkskiva', 'bänk', 'arbetsskiva', 'stänkskydd', 'worktop', 'countertop', 'splashback'], labelKey: 'featureSearch.worktop', label: 'Bänkskiva', hintKey: 'featureSearch.worktopHint', hint: 'Läggs av sig själv över en rad underskåp. Klicka = öppna bänkskivans detaljer.' },
  { id: 'plinth', words: ['sockel', 'sockelhöjd', 'plinth', 'kickboard', 'toe kick'], labelKey: 'featureSearch.plinth', label: 'Sockel under skåpen', hintKey: 'featureSearch.plinthHint', hint: 'Finns som rad på skåpen. Klicka = markera skåpen och öppna deras detaljer.' },
  { id: 'glassWall', words: ['glasvägg', 'glas', 'duschvägg', 'glass wall', 'glass'], labelKey: 'featureSearch.glassWall', label: 'Glasvägg', hintKey: 'featureSearch.glassWallHint', hint: 'En vägg vars sort är glas. Klicka = Väggdetaljer för markerad vägg, annars rita väggen först.' },
  { id: 'dimensionChain', words: ['måttkedja', 'måttlinje', 'mått', 'kedja', 'dimension', 'dimension chain'], labelKey: 'featureSearch.dimensionChain', label: 'Måttkedja', hintKey: 'featureSearch.dimensionChainHint', hint: 'Syns när en vägg är markerad: hörn, dörrar och fönster. Klicka = markera den längsta väggen.' },
  { id: 'cabinetChain', words: ['måttkedja', 'skåpmått', 'mått över skåpen', 'skåpens mått', 'skåpbredder', 'cabinet dimensions', 'cabinet chain'], labelKey: 'featureSearch.cabinetChain', label: 'Måttkedja över skåpen', hintKey: 'featureSearch.cabinetChainHint', hint: 'I väggvyn: varje skåps bredd och glappen till hörnen. Klicka = öppna väggvyn där flest skåp står.' },
  { id: 'measure', words: ['mät', 'måttband', 'avstånd', 'measure', 'tape', 'distance'], labelKey: 'featureSearch.measure', label: 'Mät en sträcka (T)', hintKey: 'featureSearch.measureHint', hint: 'Klicka två punkter så visas avståndet.' },
  { id: 'door', words: ['dörr', 'door', 'innerdörr', 'ytterdörr'], labelKey: 'featureSearch.door', label: 'Dörr (D)', hintKey: 'featureSearch.openingHint', hint: 'Klicka sedan på en vägg.' },
  { id: 'window', words: ['fönster', 'window', 'innerfönster', 'glasparti', 'interior window'], labelKey: 'featureSearch.window', label: 'Fönster', hintKey: 'featureSearch.openingHint', hint: 'Klicka sedan på en vägg.' },
  { id: 'sliding', words: ['skjutdörr', 'sliding', 'sliding door'], labelKey: 'featureSearch.sliding', label: 'Skjutdörr', hintKey: 'featureSearch.openingHint', hint: 'Klicka sedan på en vägg.' },
  { id: 'passage', words: ['passage', 'öppning', 'valv', 'opening', 'doorway'], labelKey: 'featureSearch.passage', label: 'Öppning', hintKey: 'featureSearch.openingHint', hint: 'Klicka sedan på en vägg.' },
  { id: 'niche', words: ['nisch', 'niche', 'hylla i vägg'], labelKey: 'featureSearch.niche', label: 'Nisch', hintKey: 'featureSearch.openingHint', hint: 'Klicka sedan på en vägg.' },
  { id: 'wall', words: ['vägg', 'väggar', 'wall', 'walls', 'mellanvägg'], labelKey: 'featureSearch.wall', label: 'Rita väggar (W)', hintKey: 'featureSearch.wallHint', hint: 'Klicka punkt för punkt.' },
  { id: 'room', words: ['rum', 'room', 'rektangel'], labelKey: 'featureSearch.room', label: 'Rita ett rum (R)', hintKey: 'featureSearch.roomHint', hint: 'Dra upp det, eller skriv måtten: de blir rummets insida.' },
  { id: 'text', words: ['text', 'etikett', 'anteckning', 'label', 'note'], labelKey: 'featureSearch.text', label: 'Text', hintKey: 'featureSearch.textHint', hint: 'Klicka där texten ska stå.' },
  { id: 'wallView', words: ['väggvy', 'vy', 'elevation', 'uppstickare', 'fasad'], labelKey: 'featureSearch.wallView', label: 'Väggvy', hintKey: 'featureSearch.wallViewHint', hint: 'En vägg rakt framifrån med skåp och mått. Klicka = öppna för markerad vägg eller rum.' },
  { id: 'view3d', words: ['3d', 'tre d', 'perspektiv'], labelKey: 'featureSearch.view3d', label: '3D', hintKey: 'featureSearch.view3dHint', hint: 'Se planen i 3D.' },
  { id: 'shortcuts', words: ['kortkommando', 'kortkommandon', 'tangent', 'snabbtangent', 'shortcut', 'keys'], labelKey: 'featureSearch.shortcuts', label: 'Kortkommandon (?)', hintKey: 'featureSearch.shortcutsHint', hint: 'Alla tangenter planeraren lyssnar på.' },
  { id: 'calibrate', words: ['kalibrera', 'skala', 'skala om', 'fel skala', 'för litet', 'för stort', 'scale', 'rescale', 'wrong scale', 'calibrate'], labelKey: 'featureSearch.calibrate', label: 'Sätt skalan (K)', hintKey: 'featureSearch.calibrateHint', hint: 'Klicka två punkter (på en ritning eller två hörn du ritat) och skriv det riktiga måttet. Även när hela planen blev ritad i fel skala.' },
  { id: 'takeoff', words: ['mängder', 'mängd', 'mängdning', 'mängdavtagning', 'kvadratmeter', 'löpmeter', 'antal', 'offert', 'materiallista', 'takeoff', 'quantities', 'bill of quantities'], labelKey: 'featureSearch.takeoff', label: 'Mängder för hela planen', hintKey: 'featureSearch.takeoffHint', hint: 'Golv, vägg, list och antal per sort i alla rum. Klicka = öppna, med en knapp som kopierar allt.' },
  { id: 'line', words: ['linje', 'streck', 'hjälplinje', 'line'], labelKey: 'featureSearch.line', label: 'Linje', hintKey: 'featureSearch.shapeHint', hint: 'En egen skiss som inte är en vägg. Klicka start och slut.' },
  { id: 'rectangle', words: ['rektangel', 'ruta', 'fyrkant', 'kvadrat', 'rectangle', 'box'], labelKey: 'featureSearch.rectangle', label: 'Rektangel', hintKey: 'featureSearch.shapeHint', hint: 'En egen skiss som inte är en vägg. Klicka start och slut.' },
  { id: 'circle', words: ['cirkel', 'ring', 'rund form', 'circle'], labelKey: 'featureSearch.circle', label: 'Cirkel', hintKey: 'featureSearch.shapeHint', hint: 'En egen skiss som inte är en vägg. Klicka start och slut.' },
  { id: 'import', words: ['lägg in', 'importera', 'ritning', 'planritning', 'pdf', 'bild', 'foto', 'kvitto', 'import', 'upload', 'drawing'], labelKey: 'featureSearch.import', label: 'Lägg in en ritning eller ett foto', hintKey: 'featureSearch.importHint', hint: 'Ritningar, foton av rum, kvitton. Du ser vad som händer innan något läggs in.' },
  { id: 'floor', words: ['golv', 'golvlist', 'parkett', 'klinker', 'floor', 'skirting'], labelKey: 'featureSearch.floor', label: 'Golv och golvlist', hintKey: 'featureSearch.floorHint', hint: 'Per rum. Klicka = Golvdetaljer för markerat rum.' },
];

/** The entries a query finds: a word that starts with it, or (three letters on) contains it. At most `limit`. */
export function findFeatures(query: string, limit = 4): FeatureEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const score = (f: FeatureEntry) => {
    let best = 0;
    for (const w of f.words) {
      if (w === q) best = Math.max(best, 3);
      else if (w.startsWith(q)) best = Math.max(best, 2);
      else if (q.length >= 3 && (w.includes(q) || q.includes(w))) best = Math.max(best, 1);
    }
    return best;
  };
  return FEATURES.map((f) => ({ f, s: score(f) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.f);
}
