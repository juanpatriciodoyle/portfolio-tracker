import type { DemoProfileServices } from '../../application/guestSeeder';

const nothing = async () => undefined;

/** For tests about the demo's portfolio and history: profile services that accept everything and keep nothing. */
export const noProfile = {
  profiles: { saveProfile: nothing, saveCapitalMilestones: nothing, saveSecondSalaryTarget: nothing },
  phases: { createPhase: async () => ({ id: 'phase' }) },
  bills: { createRecord: nothing },
} as unknown as DemoProfileServices;
