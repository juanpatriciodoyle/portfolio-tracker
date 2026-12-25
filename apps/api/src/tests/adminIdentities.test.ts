import { AdminIdentities, parseEmailList } from '../application/adminIdentities';

const hash = (raw: string) => `hash:${raw}`;

describe('parseEmailList', () => {
  it('is empty when nothing is set', () => {
    expect(parseEmailList(undefined)).toEqual([]);
    expect(parseEmailList('')).toEqual([]);
    expect(parseEmailList('  , ,')).toEqual([]);
  });

  it('reads a comma separated list, trimming spaces and skipping blanks', () => {
    expect(parseEmailList(' boss@example.test , ,second@example.test ')).toEqual(['boss@example.test', 'second@example.test']);
  });
});

describe('AdminIdentities', () => {
  it('knows an administrator by the hash of their email, never by the email', () => {
    const admins = new AdminIdentities(['boss@example.test'], hash);
    expect(admins.isAdmin('hash:boss@example.test')).toBe(true);
    expect(admins.isAdmin('hash:someone@example.test')).toBe(false);
  });

  it('has no administrator at all when none is configured', () => {
    const admins = new AdminIdentities([], hash);
    expect(admins.isAdmin('hash:boss@example.test')).toBe(false);
    expect(admins.isAdmin('')).toBe(false);
  });
});
