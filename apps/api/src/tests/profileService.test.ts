import { PayloadVault } from '../application/payloadVault';
import { ProfileService } from '../application/profileService';
import type { ProfileData } from '../contracts';
import { InvalidProfileError } from '../domain/errors';
import { AesGcmFieldCipher, FieldCipherError } from '../infrastructure/aesGcmFieldCipher';
import { InMemoryProfileRepository } from './support/inMemoryRepositories';

const USER = 'user-1';
const OTHER_USER = 'user-2';
const TODAY = '2026-10-31';

const profile: ProfileData = {
  fullName: 'Juan Patricio Doyle',
  birthYear: 1990,
  nationalities: ['AR', 'ES'],
  taxResidence: 'ES',
  householdAdults: 1,
  dependentChildren: 0,
  employmentStatus: 'EMPLOYEE',
};

function build() {
  const repository = new InMemoryProfileRepository();
  const service = new ProfileService({ repository, cipher: new AesGcmFieldCipher(Buffer.alloc(32, 5)) });
  return { service, repository };
}

describe('ProfileService', () => {
  it('shows an empty profile until something is saved', async () => {
    const { service } = build();

    expect(await service.getProfile(USER)).toEqual({
      fullName: null,
      birthYear: null,
      nationalities: [],
      taxResidence: null,
      householdAdults: 1,
      dependentChildren: 0,
      employmentStatus: null,
      homeOrder: null,
    });
  });

  it('saves and reads back the whole profile', async () => {
    const { service } = build();

    await service.saveProfile(USER, profile, TODAY);

    expect(await service.getProfile(USER)).toEqual({ ...profile, homeOrder: null });
  });

  it('replaces the previous profile on a second save', async () => {
    const { service } = build();
    await service.saveProfile(USER, profile, TODAY);

    await service.saveProfile(USER, { ...profile, dependentChildren: 2, employmentStatus: 'SELF_EMPLOYED' }, TODAY);

    expect(await service.getProfile(USER)).toMatchObject({ dependentChildren: 2, employmentStatus: 'SELF_EMPLOYED' });
  });

  it('keeps the order of Home through a save of the details, until it is forgotten', async () => {
    const { service } = build();
    await service.saveHomeOrder(USER, ['HISTORY', 'CHART']);
    await service.saveProfile(USER, profile, TODAY);

    expect(await service.getProfile(USER)).toEqual({ ...profile, homeOrder: ['HISTORY', 'CHART'] });

    await service.saveHomeOrder(USER, null);
    expect(await service.getProfile(USER)).toEqual({ ...profile, homeOrder: null });
  });

  it('keeps the goals and the second salary target when the order is saved', async () => {
    const { service } = build();
    await service.saveSecondSalaryTarget(USER, 70_000);

    await service.saveHomeOrder(USER, ['CASH', 'CHART']);

    expect(await service.getSecondSalaryTarget(USER)).toBe(70_000);
  });

  it('reads a profile saved before the order existed as never moved', async () => {
    const { service, repository } = build();
    const before = { ...profile, capitalMilestones: [], secondSalaryTargetMinor: null };
    await repository.save(USER, new PayloadVault(new AesGcmFieldCipher(Buffer.alloc(32, 5))).seal(before, { table: 'UserProfile', rowId: USER, userId: USER }));

    expect(await service.getProfile(USER)).toEqual({ ...profile, homeOrder: null });
  });

  it('stores nothing about the person in readable form', async () => {
    const { service, repository } = build();
    await service.saveProfile(USER, profile, TODAY);
    await service.saveHomeOrder(USER, ['HOLDINGS', 'CHART']);

    const stored = JSON.stringify(repository.dump());

    for (const secret of ['Juan', 'Doyle', 'Patricio', 'EMPLOYEE', 'nationalities', 'HOLDINGS', 'homeOrder']) {
      expect(stored).not.toContain(secret);
    }
  });

  it('keeps every person’s profile separate', async () => {
    const { service } = build();
    await service.saveProfile(USER, profile, TODAY);

    expect((await service.getProfile(OTHER_USER)).fullName).toBeNull();
  });

  it('rejects a birth year in the future, but accepts this year', async () => {
    const { service } = build();

    await expect(service.saveProfile(USER, { ...profile, birthYear: 2027 }, TODAY)).rejects.toBeInstanceOf(InvalidProfileError);
    await expect(service.saveProfile(USER, { ...profile, birthYear: 2026 }, TODAY)).resolves.toBeUndefined();
  });

  it('refuses to read a profile whose stored data was tampered with', async () => {
    const { service, repository } = build();
    await service.saveProfile(USER, profile, TODAY);
    await repository.save(USER, 'v1:AAAA:AAAA:AAAA');

    await expect(service.getProfile(USER)).rejects.toThrow(FieldCipherError);
  });
});
