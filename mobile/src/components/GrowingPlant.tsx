import { useEffect, useRef } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

type GrowingPlantProps = {
  // Stufe 0–7 (Samen … Blütenmeer) und Fortschritt innerhalb der Stufe (0–1).
  stage: number;
  growth: number;
  size?: number;
  // Sanftes Wiegen; in kleinen Vorschauen (Jubel-Animation) aus.
  sway?: boolean;
};

const WIDTH = 200;
const HEIGHT = 230;
const BASE_X = 100;
const SOIL_Y = 168;
const USE_NATIVE_DRIVER = Platform.OS !== "web";

const LEAF_GREEN = ["#4ade80", "#22c55e", "#16a34a"];
const PETAL_COLORS = ["#ff90e8", "#f472b6", "#c084fc", "#fbbf24", "#fb7185"];

type Point = { x: number; y: number };

// Punkt auf dem leicht geschwungenen Stiel (quadratische Bézierkurve), t = 0 unten … 1 oben.
const stemPoint = (t: number, height: number): Point => {
  const control = { x: BASE_X + 14, y: SOIL_Y - height * 0.5 };
  const end = { x: BASE_X - 4, y: SOIL_Y - height };
  const u = 1 - t;
  return {
    x: u * u * BASE_X + 2 * u * t * control.x + t * t * end.x,
    y: u * u * SOIL_Y + 2 * u * t * control.y + t * t * end.y,
  };
};

const Leaf = ({
  at,
  side,
  scale,
  shade,
}: {
  at: Point;
  side: 1 | -1;
  scale: number;
  shade: number;
}) => {
  // Blatt als Tropfenform, zeigt schräg nach oben zur Seite.
  const length = 30 * scale;
  const width = 13 * scale;
  return (
    <G
      transform={`translate(${at.x} ${at.y}) rotate(${side * -35}) scale(${side} 1)`}
    >
      <Path
        d={`M 0 0 C ${width} ${-width * 0.6}, ${length * 0.8} ${-width}, ${length} 0 C ${length * 0.8} ${width * 0.7}, ${width} ${width * 0.6}, 0 0 Z`}
        fill={LEAF_GREEN[shade % LEAF_GREEN.length]}
      />
      <Path
        d={`M 2 0 L ${length * 0.85} 0`}
        stroke="rgba(255,255,255,0.35)"
        strokeWidth={1.2}
      />
    </G>
  );
};

const Flower = ({
  at,
  radius,
  color,
}: {
  at: Point;
  radius: number;
  color: string;
}) => (
  <G transform={`translate(${at.x} ${at.y})`}>
    {[0, 72, 144, 216, 288].map((angle) => (
      <Ellipse
        key={angle}
        cx={0}
        cy={-radius * 0.75}
        rx={radius * 0.55}
        ry={radius * 0.8}
        fill={color}
        transform={`rotate(${angle})`}
      />
    ))}
    <Circle r={radius * 0.45} fill="#fde047" />
  </G>
);

const Bud = ({ at, radius }: { at: Point; radius: number }) => (
  <G transform={`translate(${at.x} ${at.y})`}>
    <Ellipse rx={radius * 0.7} ry={radius} fill="#f472b6" />
    <Path
      d={`M ${-radius * 0.7} 2 Q 0 ${radius * 1.4} ${radius * 0.7} 2 Z`}
      fill="#22c55e"
    />
  </G>
);

export const GrowingPlant = ({
  stage,
  growth,
  size = 180,
  sway = true,
}: GrowingPlantProps) => {
  const swayValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!sway) {
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swayValue, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(swayValue, {
          toValue: 0,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sway, swayValue]);

  // Durchgehender Wachstumswert: wächst auch zwischen den Stufen sichtbar.
  const level = Math.min(
    7,
    stage + Math.max(0, Math.min(1, growth)) * (stage < 7 ? 1 : 0),
  );
  const stemHeight = stage === 0 ? 0 : 14 + level * 17;
  const leafPairs = stage === 0 ? 0 : Math.min(5, Math.floor(level * 0.75));
  const leafScale = 0.55 + level * 0.07;
  const top = stemPoint(1, stemHeight);

  const leaves: { at: Point; side: 1 | -1; scale: number; shade: number }[] =
    [];
  for (let index = 0; index < leafPairs; index += 1) {
    const t = 0.25 + (index / Math.max(1, leafPairs)) * 0.6;
    const at = stemPoint(t, stemHeight);
    const pairScale = leafScale * (1 - index * 0.06);
    leaves.push({ at, side: 1, scale: pairScale, shade: index });
    leaves.push({ at, side: -1, scale: pairScale, shade: index + 1 });
  }
  // Keimling: zwei kleine Keimblätter oben.
  if (stage >= 1 && leafPairs === 0) {
    leaves.push({ at: top, side: 1, scale: 0.45 + growth * 0.15, shade: 0 });
    leaves.push({ at: top, side: -1, scale: 0.45 + growth * 0.15, shade: 1 });
  }

  // Blüten an Blattspitzen ab Stufe „Blütenmeer“.
  const sideFlowers =
    stage >= 7
      ? leaves
          .filter((_, index) => index % 2 === 0 && index >= 2)
          .map((leaf, index) => ({
            at: {
              x: leaf.at.x + (index % 2 === 0 ? 26 : -26) * leaf.scale,
              y: leaf.at.y - 16 * leaf.scale,
            },
            color: PETAL_COLORS[(index + 1) % PETAL_COLORS.length],
          }))
      : [];

  const rotate = swayValue.interpolate({
    inputRange: [0, 1],
    outputRange: ["-2.5deg", "2.5deg"],
  });
  const scale = size / WIDTH;

  return (
    <View style={{ width: size, height: HEIGHT * scale }}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [{ rotate }],
            transformOrigin: `${50}% ${(SOIL_Y / HEIGHT) * 100}%`,
          },
        ]}
      >
        <Svg
          width={size}
          height={HEIGHT * scale}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        >
          {stemHeight > 0 ? (
            <Path
              d={`M ${BASE_X} ${SOIL_Y} Q ${BASE_X + 14} ${SOIL_Y - stemHeight * 0.5} ${top.x} ${top.y}`}
              stroke="#16a34a"
              strokeWidth={3 + level * 0.6}
              strokeLinecap="round"
              fill="none"
            />
          ) : null}
          {leaves.map((leaf, index) => (
            <Leaf key={index} {...leaf} />
          ))}
          {stage === 5 ? <Bud at={top} radius={8 + growth * 3} /> : null}
          {stage === 5 && leaves[2] ? (
            <Bud
              at={{ x: leaves[2].at.x + 22, y: leaves[2].at.y - 14 }}
              radius={6}
            />
          ) : null}
          {sideFlowers.map((flower, index) => (
            <Flower
              key={index}
              at={flower.at}
              radius={9}
              color={flower.color}
            />
          ))}
          {stage >= 6 ? (
            <Flower
              at={top}
              radius={13 + (stage === 6 ? growth * 3 : 3)}
              color={PETAL_COLORS[0]}
            />
          ) : null}
        </Svg>
      </Animated.View>

      <Svg
        width={size}
        height={HEIGHT * scale}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id="pot" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#c2410c" />
            <Stop offset="0.5" stopColor="#ea580c" />
            <Stop offset="1" stopColor="#c2410c" />
          </LinearGradient>
        </Defs>
        <Path
          d={`M ${BASE_X - 46} ${SOIL_Y + 6} L ${BASE_X + 46} ${SOIL_Y + 6} L ${BASE_X + 36} ${HEIGHT - 6} Q ${BASE_X} ${HEIGHT} ${BASE_X - 36} ${HEIGHT - 6} Z`}
          fill="url(#pot)"
        />
        <Rect
          x={BASE_X - 50}
          y={SOIL_Y + 1}
          width={100}
          height={14}
          rx={6}
          fill="#f97316"
        />
        {/* Erde liegt oben im Topf und verdeckt das Stielende. */}
        <Ellipse cx={BASE_X} cy={SOIL_Y + 3} rx={44} ry={6} fill="#57351c" />
        {stage === 0 ? (
          <Ellipse cx={BASE_X} cy={SOIL_Y} rx={7} ry={5} fill="#a16207" />
        ) : null}
      </Svg>
    </View>
  );
};
