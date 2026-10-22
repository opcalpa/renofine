/** The revision letter as a small label ("Rev A") in the list; the triangle is the plan's own mark. */
export const RevMark = ({ rev }: { rev: string }) => (
  <span className="mt-px shrink-0 rounded-sm border border-gray-400 px-1 text-[10px] font-semibold leading-4 text-gray-700">{`Rev ${rev}`}</span>
);
