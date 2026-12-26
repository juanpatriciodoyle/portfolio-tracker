/**
 * The moon as it is tonight: how much of it is lit and whether that is growing, worked out from the date (Meeus,
 * "Astronomical Algorithms", chapter 48), and which side of the world is looking, since south of the equator it is seen
 * the other way up. Pure: the date and the time zone are given.
 */
export interface Moon {
  /** The share of its face that is lit, from 0 (new) to 1 (full). */
  lit: number;
  /** Growing towards full. */
  waxing: boolean;
}

export function moonAt(date: Date): Moon {
  const rad = Math.PI / 180;
  // Julian centuries since noon, 1 January 2000.
  const t = (date.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
  const elongation = 297.8501921 + 445267.1114034 * t - 0.0018819 * t * t;
  const sun = 357.5291092 + 35999.0502909 * t;
  const moon = 134.9633964 + 477198.8675055 * t + 0.0087414 * t * t;
  const d = elongation * rad;
  const m = sun * rad;
  const mm = moon * rad;
  const phase = 180 - elongation - 6.289 * Math.sin(mm) + 2.1 * Math.sin(m) - 1.274 * Math.sin(2 * d - mm) - 0.658 * Math.sin(2 * d) - 0.214 * Math.sin(2 * mm) - 0.11 * Math.sin(d);
  return { lit: (1 + Math.cos(phase * rad)) / 2, waxing: (((180 - phase) % 360) + 360) % 360 < 180 };
}

/** Time zones south of the equator. Near the equator the moon lies on its back, and either side will do. */
const SOUTH = [
  'America/Argentina/',
  'America/Buenos_Aires',
  'America/Cordoba',
  'America/Catamarca',
  'America/Jujuy',
  'America/Mendoza',
  'America/Montevideo',
  'America/Santiago',
  'America/Punta_Arenas',
  'America/Asuncion',
  'America/La_Paz',
  'America/Lima',
  'America/Sao_Paulo',
  'America/Bahia',
  'America/Belem',
  'America/Fortaleza',
  'America/Recife',
  'America/Maceio',
  'America/Araguaina',
  'America/Campo_Grande',
  'America/Cuiaba',
  'America/Porto_Velho',
  'America/Rio_Branco',
  'Atlantic/Stanley',
  'Australia/',
  'Pacific/Auckland',
  'Pacific/Chatham',
  'Pacific/Fiji',
  'Pacific/Noumea',
  'Pacific/Tongatapu',
  'Pacific/Tahiti',
  'Africa/Johannesburg',
  'Africa/Maputo',
  'Africa/Harare',
  'Africa/Windhoek',
  'Africa/Gaborone',
  'Africa/Lusaka',
  'Africa/Blantyre',
  'Africa/Luanda',
  'Africa/Maseru',
  'Africa/Mbabane',
  'Africa/Dar_es_Salaam',
  'Indian/Antananarivo',
  'Indian/Mauritius',
  'Indian/Reunion',
  'Antarctica/',
];

export const southern = (timeZone: string): boolean => SOUTH.some((zone) => (zone.endsWith('/') ? timeZone.startsWith(zone) : timeZone === zone));

/**
 * The lit part of a moon of `radius` about (0, 0) as an SVG path, lit on the right: the outer half circle, and back
 * along the line between day and night, which is half an ellipse.
 */
export function litPath(lit: number, radius: number): string {
  const bulge = Math.round(Math.abs(1 - 2 * lit) * radius * 100) / 100;
  return `M 0 ${-radius} A ${radius} ${radius} 0 0 1 0 ${radius} A ${bulge} ${radius} 0 0 ${lit > 0.5 ? 1 : 0} 0 ${-radius} Z`;
}

/** The side of the moon that is lit, as seen: 1 the right, -1 the left. */
export const litSide = (moon: Moon, south: boolean): 1 | -1 => (moon.waxing !== south ? 1 : -1);
