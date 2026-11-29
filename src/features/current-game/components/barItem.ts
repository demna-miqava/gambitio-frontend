/**
 * A button of the live game's bottom bar on phones: its icon over its name,
 * each taking an equal share of the bar. Added to a ghost Button; nothing
 * here applies from 768px, where the same buttons sit in the side rail.
 * `game-bar-item` lets index.css make the bar shorter on short screens.
 */
export const BAR_ITEM =
  "game-bar-item max-md:h-[52px] max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:gap-[3px] max-md:rounded-md max-md:px-0 max-md:has-[>svg]:px-0 max-md:text-[11px] max-md:leading-none max-md:font-semibold max-md:[&_svg]:size-[22px]! max-md:disabled:opacity-40";
