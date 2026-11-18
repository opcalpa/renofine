/**
 * One wall face as the worker sees it standing in front of it (beslut 18 nov § 26): the wall's true length and
 * the room's height, the band (tiles to 2 050 mm) and the paint code written on it. Drawn from the wall's own
 * numbers, so it shows a wall with nothing on it too, which the object elevation cannot.
 */
import { useTranslation } from "react-i18next";
import type { WallFinish } from "./roomObjectShared";

interface Props {
  finish: WallFinish;
  heightMm: number;
  maxHeight?: number;
}

export function WallFace({ finish, heightMm, maxHeight = 200 }: Props) {
  const { t, i18n } = useTranslation();
  const L = Math.max(500, finish.lengthMM);
  const H = Math.max(1800, heightMm);
  const pad = Math.max(L, H) * 0.08;
  const n = new Intl.NumberFormat(i18n.language || "sv", { maximumFractionDigits: 0 });
  const font = Math.max(L, H) * 0.045;
  const bandH = finish.band ? Math.min(H, finish.band.heightMM) : 0;
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-2" data-testid="worker-wall-face">
      <svg viewBox={`${-pad} ${-pad} ${L + pad * 2} ${H + pad * 2.6}`} style={{ width: "100%", maxHeight }} role="img" aria-label={finish.otherRoomName ? t("workerWalls.toward", "Vägg mot {{room}}", { room: finish.otherRoomName }) : t("worker.planNoteWall", "Vägg")}>
        <rect x={0} y={0} width={L} height={H} fill={finish.paint ? "#f3efe4" : "#ffffff"} stroke="#1f2328" strokeWidth={font * 0.12} />
        {bandH > 0 && (
          <>
            <defs>
              <pattern id={`tile-${finish.wallId}`} width={font * 2} height={font * 2} patternUnits="userSpaceOnUse">
                <path d={`M0 0H${font * 2}V${font * 2}`} fill="none" stroke="#9aa0a8" strokeWidth={font * 0.05} />
              </pattern>
            </defs>
            <rect x={0} y={H - bandH} width={L} height={bandH} fill={`url(#tile-${finish.wallId})`} stroke="#1f2328" strokeWidth={font * 0.08} />
            <text x={L - font * 0.4} y={H - bandH - font * 0.4} textAnchor="end" fontSize={font} fontFamily="JetBrains Mono, monospace" fill="#2c2f37">
              {n.format(finish.band!.heightMM)}
            </text>
          </>
        )}
        {finish.paint && (
          <text x={font * 0.6} y={font * 1.6} fontSize={font * 1.1} fontFamily="JetBrains Mono, monospace" fill="#2c2f37">
            {finish.paint}
          </text>
        )}
        <line x1={0} y1={H + pad * 0.9} x2={L} y2={H + pad * 0.9} stroke="#6b6e75" strokeWidth={font * 0.05} />
        <text x={L / 2} y={H + pad * 0.9 + font * 1.3} textAnchor="middle" fontSize={font} fontFamily="JetBrains Mono, monospace" fill="#4a4d55">
          {n.format(finish.lengthMM)}
        </text>
      </svg>
    </div>
  );
}
