import {
  configure,
  getProvider,
  getWeatherAttribution,
  getWeatherQuery,
  type CurrentWeather,
  type DayWeather,
  type HourWeather,
  type MinuteWeather,
  type WeatherAttribution,
  type WeatherQueryResult,
} from 'expo-weather-kit';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CITIES, type City } from './cities';
import { WeatherIcon } from './WeatherIcon';

// Used on Android, web and in Expo Go. See server.mjs. The Android emulator reaches the computer
// through 10.0.2.2.
const localhost = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
configure({
  // Set EXPO_PUBLIC_WEATHER_PROVIDER=rest to try REST on iOS.
  provider: process.env.EXPO_PUBLIC_WEATHER_PROVIDER === 'rest' ? 'rest' : 'auto',
  rest: { baseUrl: process.env.EXPO_PUBLIC_WEATHER_PROXY_URL ?? `http://${localhost}:8787` },
});

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <WeatherScreen />
    </SafeAreaProvider>
  );
}

function WeatherScreen() {
  const insets = useSafeAreaInsets();
  const [city, setCity] = useState(CITIES[0]!);
  // The city is stored with its weather, so an old answer never shows under a new name.
  const [loaded, setLoaded] = useState<{ city: City; weather: WeatherQueryResult }>();
  const [error, setError] = useState<{ city: City; message: string }>();
  const [refreshing, setRefreshing] = useState(false);
  const [attribution, setAttribution] = useState<WeatherAttribution>();

  const load = useCallback(async (target: City, isCurrent: () => boolean = () => true) => {
    try {
      const { name, ...location } = target;
      const weather = await getWeatherQuery({
        ...location,
        current: true,
        hourly: true,
        daily: true,
        minute: true,
        alerts: true,
      });
      if (!isCurrent()) return;
      setLoaded({ city: target, weather });
      setError(undefined);
    } catch (reason) {
      if (isCurrent()) setError({ city: target, message: (reason as Error).message });
    }
  }, []);

  useEffect(() => {
    let active = true;
    load(city, () => active);
    return () => {
      active = false;
    };
  }, [city, load]);

  useEffect(() => {
    getWeatherAttribution().then(setAttribution, () => {});
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    await load(city);
    setRefreshing(false);
  };

  const weather = loaded?.city === city ? loaded.weather : undefined;
  const failure = error?.city === city ? error.message : undefined;

  return (
    <View style={[styles.screen, { backgroundImage: skyFor(weather?.current) }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 96 },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#FFFFFF" />
        }>
        {failure ? (
          <Card title="Couldn’t load the weather">
            <Text style={styles.body}>{failure}</Text>
            <Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}>
              <Text style={styles.strong}>Try again</Text>
            </Pressable>
          </Card>
        ) : weather ? (
          <Forecast city={city} weather={weather} />
        ) : (
          <ActivityIndicator color="#FFFFFF" size="large" style={styles.loading} />
        )}
        {attribution && <Attribution attribution={attribution} />}
      </ScrollView>

      <View style={[styles.tabs, { bottom: Math.max(insets.bottom, 16) }]}>
        {CITIES.map((item) => (
          <Pressable
            key={item.name}
            accessibilityRole="tab"
            accessibilityState={{ selected: item === city }}
            onPress={() => setCity(item)}
            style={[styles.tab, item === city && styles.tabSelected]}>
            <Text numberOfLines={1} style={[styles.tabText, item === city && styles.strong]}>
              {item.name}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Forecast({ city, weather }: { city: City; weather: WeatherQueryResult }) {
  const { current, hourly = [], daily = [], minute, alerts = [] } = weather;
  const today = daily[0];
  if (!current) return null;

  return (
    <>
      <View style={styles.header}>
        <Text style={styles.city}>{city.name}</Text>
        <Text style={styles.temperature}>{degrees(current.temperature)}</Text>
        <Text style={styles.condition}>{current.conditionDescription}</Text>
        {today && (
          <Text style={styles.highLow}>
            H:{degrees(today.high)} L:{degrees(today.low)}
          </Text>
        )}
      </View>

      {alerts.map((alert, index) => (
        <Card key={index} title={`${alert.severity} weather alert`}>
          <Text style={styles.strong}>{alert.summary}</Text>
          <Text style={styles.caption}>{[alert.region, alert.source].filter(Boolean).join(' · ')}</Text>
        </Card>
      ))}

      {minute && minute.some((item) => item.precipitationIntensity > 0) && (
        <NextHour minutes={minute} />
      )}
      {hourly.length > 0 && <Hourly hours={hourly.slice(0, 24)} timezone={city.timezone} />}
      {daily.length > 0 && (
        <Daily days={daily} timezone={city.timezone} current={current.temperature} />
      )}
      <Details current={current} today={today} timezone={city.timezone} />
    </>
  );
}

function NextHour({ minutes }: { minutes: MinuteWeather[] }) {
  const peak = Math.max(...minutes.map((item) => item.precipitationIntensity));
  return (
    <Card title="Next hour">
      <View style={styles.minutes}>
        {minutes.slice(0, 60).map((item) => (
          <View
            key={item.date}
            style={[
              styles.minute,
              { height: `${Math.max(4, (item.precipitationIntensity / peak) * 100)}%` },
            ]}
          />
        ))}
      </View>
      <View style={styles.between}>
        <Text style={styles.caption}>Now</Text>
        <Text style={styles.caption}>30 min</Text>
        <Text style={styles.caption}>60 min</Text>
      </View>
    </Card>
  );
}

function Hourly({ hours, timezone }: { hours: HourWeather[]; timezone: string }) {
  return (
    <Card title="Hourly forecast">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hours}>
        {hours.map((hour, index) => (
          <View key={hour.date} style={styles.hour}>
            <Text style={styles.strong}>
              {index === 0 ? 'Now' : format(hour.date, timezone, { hour: '2-digit', hourCycle: 'h23' })}
            </Text>
            <View style={styles.hourIcon}>
              <WeatherIcon condition={hour.condition} isDaylight={hour.isDaylight} />
              <Chance value={hour.precipitationChance} />
            </View>
            <Text style={styles.value}>{degrees(hour.temperature)}</Text>
          </View>
        ))}
      </ScrollView>
    </Card>
  );
}

function Daily({ days, timezone, current }: { days: DayWeather[]; timezone: string; current: number }) {
  const min = Math.min(...days.map((day) => day.low));
  const max = Math.max(...days.map((day) => day.high));
  const position = (value: number) =>
    Math.min(100, Math.max(0, ((value - min) / (max - min || 1)) * 100));

  return (
    <Card title={`${days.length}-day forecast`}>
      {days.map((day, index) => (
        <View key={day.date} style={[styles.day, index > 0 && styles.separator]}>
          <Text style={[styles.value, styles.dayName]}>
            {index === 0 ? 'Today' : format(day.date, timezone, { weekday: 'short' })}
          </Text>
          <View style={styles.dayIcon}>
            <WeatherIcon condition={day.condition} size={26} />
            <Chance value={day.precipitationChance} />
          </View>
          <Text style={[styles.value, styles.low]}>{degrees(day.low)}</Text>
          <View style={styles.track}>
            <View
              style={[
                styles.range,
                {
                  left: `${position(day.low)}%`,
                  right: `${100 - position(day.high)}%`,
                  backgroundImage: `linear-gradient(to right, ${heat(day.low)}, ${heat(day.high)})`,
                },
              ]}
            />
            {index === 0 && <View style={[styles.now, { left: `${position(current)}%` }]} />}
          </View>
          <Text style={[styles.value, styles.high]}>{degrees(day.high)}</Text>
        </View>
      ))}
    </Card>
  );
}

function Details({
  current,
  today,
  timezone,
}: {
  current: CurrentWeather;
  today?: DayWeather;
  timezone: string;
}) {
  const time = (seconds?: number) =>
    seconds ? format(seconds, timezone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '–';
  return (
    <View style={styles.grid}>
      <Tile title="UV index" value={`${current.uvIndex}`} note={words(current.uvIndexCategory)}>
        <View style={styles.uv}>
          <View style={[styles.now, { left: `${Math.min(current.uvIndex / 11, 1) * 100}%` }]} />
        </View>
      </Tile>
      <Tile title="Sunset" value={time(today?.sunset)} note={`Sunrise ${time(today?.sunrise)}`} />
      <Tile
        title="Wind"
        value={`${Math.round(current.windSpeed)} km/h`}
        note={current.windCompassDirection && `From ${words(current.windCompassDirection).toLowerCase()}`}>
        {current.windGust != null && (
          <Text style={styles.caption}>Gusts {Math.round(current.windGust)} km/h</Text>
        )}
      </Tile>
      <Tile
        title="Precipitation"
        value={`${(today?.precipitationAmount ?? 0).toFixed(1)} mm`}
        note={today && `${Math.round(today.precipitationChance * 100)}% chance today`}
      />
      <Tile
        title="Feels like"
        value={degrees(current.apparentTemperature)}
        note={`Actual ${degrees(current.temperature)}`}
      />
      <Tile
        title="Humidity"
        value={`${Math.round(current.humidity * 100)}%`}
        note={current.dewPoint == null ? undefined : `Dew point ${degrees(current.dewPoint)}`}
      />
      <Tile title="Visibility" value={`${Math.round(current.visibility / 1000)} km`} />
      <Tile
        title="Pressure"
        value={`${Math.round(current.pressure)}`}
        note={`mbar${current.pressureTrend ? `, ${current.pressureTrend}` : ''}`}
      />
    </View>
  );
}

function Attribution({ attribution }: { attribution: WeatherAttribution }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL(attribution.legalPageURL)}
      style={styles.attribution}>
      <Image
        source={{ uri: attribution.combinedMarkDarkURL }}
        accessibilityLabel={attribution.serviceName}
        resizeMode="contain"
        style={styles.mark}
      />
      <Text style={[styles.caption, styles.link]}>Other data sources</Text>
      <Text style={styles.caption}>
        {getProvider() === 'native' ? 'Native WeatherKit' : 'WeatherKit REST API'}
      </Text>
    </Pressable>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      {children}
    </View>
  );
}

function Tile(props: { title: string; value: string; note?: string; children?: ReactNode }) {
  return (
    <View style={[styles.card, styles.tile]}>
      <Text style={styles.title}>{props.title}</Text>
      <Text style={styles.tileValue}>{props.value}</Text>
      {props.children}
      {props.note && <Text style={[styles.body, styles.tileNote]}>{props.note}</Text>}
    </View>
  );
}

function Chance({ value }: { value: number }) {
  return value >= 0.1 ? <Text style={styles.chance}>{Math.round(value * 10) * 10}%</Text> : null;
}

const degrees = (value: number) => `${Math.round(value) || 0}°`;

const words = (code: string) =>
  code.charAt(0).toUpperCase() + code.slice(1).replace(/([A-Z])/g, (letter) => ` ${letter.toLowerCase()}`);

const format = (seconds: number, timeZone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, ...options }).format(seconds * 1000);

function heat(celsius: number): string {
  if (celsius < 0) return '#7CC4FF';
  if (celsius < 8) return '#6FE0E6';
  if (celsius < 15) return '#8FE388';
  if (celsius < 21) return '#F4DD52';
  if (celsius < 28) return '#FFB13D';
  return '#FF6B4A';
}

function skyFor(current?: CurrentWeather): string {
  const [top, bottom] = skyColors(current);
  return `linear-gradient(to bottom, ${top}, ${bottom})`;
}

function skyColors(current?: CurrentWeather): [string, string] {
  if (!current) return ['#2B5C93', '#4E86B8'];
  const { condition, isDaylight = true } = current;
  if (/snow|flurries|blizzard|sleet|wintry/i.test(condition)) {
    return isDaylight ? ['#4A6484', '#7D97B3'] : ['#1B2740', '#4A5E7E'];
  }
  if (/rain|drizzle|storm|hurricane|showers/i.test(condition)) {
    return isDaylight ? ['#37495F', '#5E7890'] : ['#131B2B', '#34455C'];
  }
  if (!isDaylight) return ['#0B1030', '#3B3F78'];
  if (/^cloudy$|mostlyCloudy|fog|haze|smok/i.test(condition)) return ['#4B6A8A', '#7893AC'];
  return ['#1F6FC0', '#5BA3DB'];
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#2B5C93' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, gap: 10 },
  loading: { marginTop: 160 },
  header: { alignItems: 'center', marginBottom: 28 },
  city: { color: '#FFFFFF', fontSize: 34 },
  temperature: { color: '#FFFFFF', fontSize: 100, lineHeight: 112, fontWeight: '200', paddingLeft: 24 },
  condition: { color: '#FFFFFF', fontSize: 20, fontWeight: '500', opacity: 0.85 },
  highLow: { color: '#FFFFFF', fontSize: 20, fontWeight: '500', marginTop: 2 },
  card: { backgroundColor: 'rgba(12, 32, 64, 0.26)', borderRadius: 18, padding: 14, gap: 8 },
  title: {
    color: '#FFFFFF',
    opacity: 0.7,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  body: { color: '#FFFFFF', fontSize: 14, lineHeight: 19 },
  strong: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  value: { color: '#FFFFFF', fontSize: 19, fontWeight: '500' },
  caption: { color: '#FFFFFF', opacity: 0.75, fontSize: 13 },
  chance: { color: '#A5E1FF', fontSize: 12, fontWeight: '700' },
  retry: { alignSelf: 'flex-start', paddingVertical: 12 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  minutes: { flexDirection: 'row', alignItems: 'flex-end', height: 56, gap: 2 },
  minute: { flex: 1, borderRadius: 2, backgroundColor: '#7CD0FF' },
  hours: { gap: 22, paddingTop: 4 },
  hour: { alignItems: 'center', minWidth: 34, gap: 8 },
  hourIcon: { height: 46, alignItems: 'center', justifyContent: 'center' },
  day: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  separator: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255, 255, 255, 0.3)' },
  dayName: { width: 62 },
  dayIcon: { width: 46, alignItems: 'center' },
  low: { width: 46, textAlign: 'right', opacity: 0.65 },
  high: { width: 40, textAlign: 'right' },
  track: { flex: 1, height: 5, borderRadius: 3, marginLeft: 10, backgroundColor: 'rgba(0, 0, 0, 0.2)' },
  range: { position: 'absolute', top: 0, bottom: 0, borderRadius: 3 },
  now: {
    position: 'absolute',
    top: -1.5,
    width: 8,
    height: 8,
    marginLeft: -4,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 2px rgba(20, 40, 70, 0.5)',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '46%', minHeight: 140 },
  tileValue: { color: '#FFFFFF', fontSize: 30 },
  tileNote: { marginTop: 'auto' },
  uv: {
    height: 5,
    borderRadius: 3,
    backgroundImage: 'linear-gradient(to right, #6BD66B, #F4DD52, #FF9A3D, #F2506A, #B565E0)',
  },
  attribution: { alignItems: 'center', gap: 6, paddingVertical: 20 },
  mark: { width: 110, height: 22 },
  link: { textDecorationLine: 'underline' },
  tabs: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    maxWidth: '94%',
    padding: 4,
    borderRadius: 26,
    backgroundColor: 'rgba(16, 30, 54, 0.86)',
  },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 22, flexShrink: 1 },
  tabSelected: { backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  tabText: { color: '#FFFFFF', fontSize: 14 },
});
