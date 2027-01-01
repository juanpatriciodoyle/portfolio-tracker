import { translateEnglish, type Translate } from '../i18n/translate';

/** The greeting for an hour of the day (0 to 23). The caller reads the clock. */
export function greetingFor(hour: number, t: Translate = translateEnglish): string {
  if (hour >= 5 && hour < 12) return t('greeting.morning');
  if (hour >= 12 && hour < 18) return t('greeting.afternoon');
  return t('greeting.evening');
}

/** What to call the signed-in person: their first name, else the start of their address. The demo is Joe. */
export function getGreetingName(user: { name?: string | null; email?: string | null } | null): string {
  if (!user) return 'Joe';
  if (user.email === 'demo@portfolio.local' || user.name === 'Joe' || user.name?.toLowerCase().includes('demo')) {
    return 'Joe';
  }
  // Names that say nothing about the person.
  if (user.name && !['Passkey', 'Privacy User', 'User'].includes(user.name)) {
    return user.name.split(' ')[0];
  }
  if (user.email) {
    const raw = user.email.split('@')[0];
    if (raw.toLowerCase() === 'demo') {
      return 'Joe';
    }
    if (raw.toLowerCase() !== 'user' && raw.toLowerCase() !== 'passkey') {
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    }
  }
  return user.name || 'Joe';
}
