import { StyleSheet, View } from 'react-native';

type Props = { condition: string; isDaylight?: boolean; size?: number };

const has = (condition: string, pattern: RegExp) => pattern.test(condition);

/** Small icons drawn with views, so that they look the same on every platform. */
export function WeatherIcon({ condition, isDaylight = true, size = 28 }: Props) {
  const snow = has(condition, /snow|flurries|blizzard|wintry/i);
  const ice = has(condition, /sleet|hail|freezing/i);
  const storm = has(condition, /storm|hurricane/i);
  const rain = has(condition, /rain|drizzle|showers/i) || storm;
  const windy = has(condition, /wind|breezy|fog|haze|smok|dust/i);
  const clear = has(condition, /^(clear|mostlyClear|hot|frigid)$/);
  const partly = has(condition, /partly|mostlyCloudy|^sun|isolated|scattered/i);
  const falling = snow || ice || rain;
  const u = size / 28;

  if (windy) {
    return (
      <View style={[styles.box, { width: size, height: size, gap: 3 * u }]}>
        {[20, 24, 16].map((width, index) => (
          <View key={index} style={[styles.line, { width: width * u, height: 2.5 * u }]} />
        ))}
      </View>
    );
  }

  const orb = clear ? 18 : 13;
  return (
    <View style={{ width: size, height: size }}>
      {(clear || partly) && (
        <View
          style={{
            position: 'absolute',
            top: (clear ? 5 : 2) * u,
            left: (clear ? 5 : 13) * u,
            width: orb * u,
            height: orb * u,
            borderRadius: orb * u,
            backgroundColor: isDaylight ? '#FFD43B' : '#E8ECF8',
            boxShadow: isDaylight
              ? `0 0 ${6 * u}px rgba(255, 212, 59, 0.7)`
              : `inset ${-4 * u}px ${-2 * u}px 0 rgba(120, 132, 178, 0.75)`,
          }}
        />
      )}
      {!clear && (
        <View style={{ position: 'absolute', top: (falling ? 2 : 6) * u, left: 0 }}>
          <View style={[styles.cloud, circle(8, 5, 11, u)]} />
          <View style={[styles.cloud, circle(3, 9, 8, u)]} />
          <View
            style={[
              styles.cloud,
              { left: 2 * u, top: 10 * u, width: 22 * u, height: 7.5 * u, borderRadius: 4 * u },
            ]}
          />
        </View>
      )}
      {falling &&
        [6, 12, 18].map((left, index) => (
          <View
            key={left}
            style={{
              position: 'absolute',
              left: left * u,
              top: (index === 1 ? 23 : 21) * u,
              width: (snow ? 3 : 2) * u,
              height: (snow ? 3 : 5) * u,
              borderRadius: 2 * u,
              backgroundColor: storm && index === 1 ? '#FFD43B' : snow ? '#FFFFFF' : '#7CD0FF',
              transform: snow ? [] : [{ rotate: '18deg' }],
            }}
          />
        ))}
    </View>
  );
}

const circle = (left: number, top: number, diameter: number, u: number) => ({
  left: left * u,
  top: top * u,
  width: diameter * u,
  height: diameter * u,
  borderRadius: diameter * u,
});

const styles = StyleSheet.create({
  box: { justifyContent: 'center', alignItems: 'center' },
  line: { borderRadius: 2, backgroundColor: '#FFFFFF' },
  cloud: { position: 'absolute', backgroundColor: '#FFFFFF' },
});
