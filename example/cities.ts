export type City = {
  name: string;
  latitude: number;
  longitude: number;
  countryCode: string;
  timezone: string;
};

export const CITIES: City[] = [
  { name: 'Kraków', latitude: 50.06, longitude: 19.94, countryCode: 'PL', timezone: 'Europe/Warsaw' },
  { name: 'San Francisco', latitude: 37.77, longitude: -122.42, countryCode: 'US', timezone: 'America/Los_Angeles' },
  { name: 'Tokyo', latitude: 35.68, longitude: 139.69, countryCode: 'JP', timezone: 'Asia/Tokyo' },
  { name: 'London', latitude: 51.51, longitude: -0.13, countryCode: 'GB', timezone: 'Europe/London' },
];
