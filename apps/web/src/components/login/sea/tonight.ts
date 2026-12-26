/** Tonight's moon as it is seen from where this computer is: the clock and the time zone are read here, at the edge. */
import { litSide, moonAt, southern } from '../../../lib/sea/moon';

export function tonight() {
  const moon = moonAt(new Date());
  return { ...moon, side: litSide(moon, southern(Intl.DateTimeFormat().resolvedOptions().timeZone)) };
}
