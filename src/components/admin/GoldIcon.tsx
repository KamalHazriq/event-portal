import { Icon, type IconName } from '../icons';

const SIZES = {
  sm: ['size-11 rounded-xl', 'size-5'],
  lg: ['size-14 rounded-2xl', 'size-7'],
} as const;

/** The gold square icon on the secretariat's big buttons and page lists. */
export function GoldIcon({ name, size = 'sm' }: { name: IconName; size?: keyof typeof SIZES }) {
  const [box, icon] = SIZES[size];
  return (
    <span
      className={`grid shrink-0 place-items-center bg-gradient-to-b from-[#F7D57A] to-[#E2A93B] text-[#0B1F45] shadow-md transition-transform group-hover:scale-105 ${box}`}
    >
      <Icon name={name} className={icon} />
    </span>
  );
}
