import { RenaidaAvatar } from './RenaidaAvatar';

/**
 * Renaida's signature on what the app proposes and you decide (beslut-fable-2026-11-26-renaida-vagen-in.md § 4):
 * Se över ritningen, the import's questions, the rows the photos gave. Only where there is a choice, never on a
 * measure or a sum. It means "the app's proposal, you decide", not "a model guessed".
 */
export function RenaidaMark({ size = 18 }: { size?: number }) {
  return <RenaidaAvatar size={size} state="idle" aria-hidden className="shrink-0" />;
}
