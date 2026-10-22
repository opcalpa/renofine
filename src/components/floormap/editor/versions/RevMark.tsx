/** The revision letter in a small triangle, shared by the panel and the banner. */

/** As in the clouds and on Jossi's revision rows. */
export const RevMark = ({ rev }: { rev: string }) => (
  <svg viewBox="0 0 20 18" className="h-[18px] w-5 shrink-0" aria-hidden>
    <path d="M10 1 L19 17 L1 17 Z" fill="none" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
    <text x="10" y="14.5" textAnchor="middle" fontSize="8" fontWeight="600" fill="currentColor">
      {rev}
    </text>
  </svg>
);
