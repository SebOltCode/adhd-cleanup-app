import { LinearGradient } from "expo-linear-gradient";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { colors, gradients } from "../theme";
import { HealthBar } from "./HealthBar";
import { GrowingPlant } from "./GrowingPlant";

export type Celebration = {
  id: number;
  reward: number;
  levelUp: number | null;
  streak: number;
  goalReached: boolean;
  focusBonus: number;
  room: {
    name: string;
    emoji?: string | null;
    healthBefore: number;
    healthAfter: number;
  } | null;
  // Neu freigeschaltete Abzeichen, erreichte Belohnungen und Joker-Rettung (Phase 3).
  achievements: { emoji: string; title: string }[];
  rewardsReached: { emoji: string; title: string }[];
  savedByJoker: boolean;
  // Pflanze hat eine neue Stufe erreicht.
  plantGrew: { name: string; stage: number; stageName: string } | null;
};

type CelebrationOverlayProps = {
  celebration: Celebration | null;
};

const USE_NATIVE_DRIVER = Platform.OS !== "web";
const CONFETTI_COLORS = [
  colors.gold,
  colors.dopamine,
  colors.success,
  "#60a5fa",
  "#c084fc",
  "#ffffff",
];
const CONFETTI_COUNT = 42;
const CHEERS = [
  "Yeah! 🎉",
  "Stark! 💪",
  "Mega! 🚀",
  "Du rockst! 🤘",
  "Boom! 💥",
  "Wow! ✨",
  "Geschafft! 🙌",
];

type ConfettiPiece = {
  x: number;
  drift: number;
  size: number;
  color: string;
  delay: number;
  spin: number;
  round: boolean;
};

const createConfetti = (width: number): ConfettiPiece[] =>
  Array.from({ length: CONFETTI_COUNT }).map(() => ({
    x: Math.random() * width,
    drift: (Math.random() - 0.5) * 160,
    size: 6 + Math.random() * 8,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    delay: Math.random() * 350,
    spin: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540),
    round: Math.random() > 0.6,
  }));

const ConfettiBit = ({
  piece,
  height,
  progress,
}: {
  piece: ConfettiPiece;
  height: number;
  progress: Animated.Value;
}) => {
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-40, height + 40],
  });
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, piece.drift],
  });
  const rotate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", `${piece.spin}deg`],
  });

  return (
    <Animated.View
      style={[
        styles.confetti,
        {
          left: piece.x,
          width: piece.size,
          height: piece.round ? piece.size : piece.size * 1.8,
          borderRadius: piece.round ? piece.size / 2 : 2,
          backgroundColor: piece.color,
          transform: [{ translateX }, { translateY }, { rotate }],
        },
      ]}
    />
  );
};

export const CelebrationOverlay = ({
  celebration,
}: CelebrationOverlayProps) => {
  const { width, height } = useWindowDimensions();
  const [active, setActive] = useState<Celebration | null>(null);
  const backdrop = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const xpRise = useRef(new Animated.Value(0)).current;
  const confettiProgress = useRef(
    Array.from({ length: CONFETTI_COUNT }).map(() => new Animated.Value(0)),
  ).current;

  const confetti = useMemo(() => createConfetti(width), [width, active?.id]);
  const cheer = useMemo(
    () => CHEERS[Math.floor(Math.random() * CHEERS.length)],
    [active?.id],
  );

  useEffect(() => {
    if (!celebration) {
      return;
    }
    setActive(celebration);
    backdrop.setValue(0);
    pop.setValue(0);
    xpRise.setValue(0);
    confettiProgress.forEach((value) => value.setValue(0));

    // Mehr zu feiern = etwas länger stehen lassen, damit man alles lesen kann.
    const extras =
      celebration.achievements.length +
      celebration.rewardsReached.length +
      (celebration.savedByJoker ? 1 : 0) +
      (celebration.plantGrew ? 1 : 0);
    const holdMs =
      (celebration.levelUp ? 2200 : 1500) + Math.min(3, extras) * 900;

    Animated.parallel([
      Animated.sequence([
        Animated.timing(backdrop, {
          toValue: 1,
          duration: 180,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.delay(holdMs),
        Animated.timing(backdrop, {
          toValue: 0,
          duration: 320,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.spring(pop, {
        toValue: 1,
        friction: 4,
        tension: 120,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.sequence([
        Animated.delay(250),
        Animated.timing(xpRise, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.stagger(
        12,
        confettiProgress.map((value) =>
          Animated.timing(value, {
            toValue: 1,
            duration: 1700 + Math.random() * 600,
            easing: Easing.in(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ),
      ),
    ]).start(({ finished }) => {
      if (finished) {
        setActive(null);
      }
    });
  }, [celebration, backdrop, pop, xpRise, confettiProgress]);

  if (!active) {
    return null;
  }

  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
  const xpTranslate = xpRise.interpolate({
    inputRange: [0, 1],
    outputRange: [30, -10],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.container, { opacity: backdrop }]}
    >
      <LinearGradient
        colors={gradients.celebration}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {confetti.map((piece, index) => (
        <ConfettiBit
          key={index}
          piece={piece}
          height={height}
          progress={confettiProgress[index]}
        />
      ))}

      <Animated.View style={[styles.content, { transform: [{ scale }] }]}>
        <Text style={styles.trophy}>{active.levelUp ? "🏆" : "🎉"}</Text>
        <Text style={styles.title}>{active.levelUp ? "LEVEL UP!" : cheer}</Text>
        {active.levelUp ? (
          <Text style={styles.subtitle}>
            Du bist jetzt Level {active.levelUp} 🚀
          </Text>
        ) : null}
        {!active.levelUp && active.goalReached ? (
          <Text style={styles.subtitle}>Tagesziel geschafft! 🏅</Text>
        ) : null}
        {!active.levelUp && !active.goalReached ? (
          <Text style={styles.subtitle}>
            Wieder ein Schritt geschafft. Dopamin-Power! ⚡
          </Text>
        ) : null}
      </Animated.View>

      <Animated.View
        style={[
          styles.xpBubble,
          { opacity: xpRise, transform: [{ translateY: xpTranslate }] },
        ]}
      >
        <Text style={styles.xpText}>+{active.reward} XP</Text>
        {active.focusBonus > 0 ? (
          <Text style={styles.bonusText}>
            inkl. {active.focusBonus} Fokus-Bonus 🎯
          </Text>
        ) : null}
      </Animated.View>

      {active.room && active.room.healthAfter > active.room.healthBefore ? (
        <Animated.View style={[styles.roomBox, { opacity: xpRise }]}>
          <Text style={styles.roomText}>
            {active.room.emoji ?? "🏠"} {active.room.name}:{" "}
            {active.room.healthBefore}% → {active.room.healthAfter}%
          </Text>
          <View style={styles.roomBar}>
            <HealthBar health={active.room.healthAfter} height={8} />
          </View>
        </Animated.View>
      ) : null}

      {active.plantGrew ? (
        <Animated.View style={[styles.plantBox, { opacity: xpRise }]}>
          <GrowingPlant
            stage={active.plantGrew.stage}
            growth={0}
            size={64}
            sway={false}
          />
          <View style={styles.plantTextBox}>
            <Text style={styles.extraLabel}>
              {active.plantGrew.name} ist gewachsen!
            </Text>
            <Text style={styles.extraText}>
              {active.plantGrew.stageName} 🌱
            </Text>
          </View>
        </Animated.View>
      ) : null}

      {active.achievements.slice(0, 2).map((achievement) => (
        <Animated.View
          key={achievement.title}
          style={[styles.extraBox, { opacity: xpRise }]}
        >
          <Text style={styles.extraLabel}>Neues Abzeichen!</Text>
          <Text style={styles.extraText}>
            {achievement.emoji} {achievement.title}
          </Text>
        </Animated.View>
      ))}

      {active.achievements.length > 2 ? (
        <Animated.Text style={[styles.moreText, { opacity: xpRise }]}>
          +{active.achievements.length - 2}{" "}
          {active.achievements.length - 2 === 1
            ? "weiteres Abzeichen"
            : "weitere Abzeichen"}{" "}
          im Erfolge-Tab 🏅
        </Animated.Text>
      ) : null}

      {active.rewardsReached.map((reward) => (
        <Animated.View
          key={reward.title}
          style={[styles.extraBox, styles.rewardBox, { opacity: xpRise }]}
        >
          <Text style={styles.extraLabel}>
            Belohnung erreicht – gönn sie dir!
          </Text>
          <Text style={styles.extraText}>
            {reward.emoji} {reward.title}
          </Text>
        </Animated.View>
      ))}

      {active.streak > 1 ? (
        <View style={styles.streakBox}>
          <Text style={styles.streakText}>
            🔥 {active.streak} Tage in Folge
            {active.savedByJoker ? " · 🃏 Joker hat deine Serie gerettet" : ""}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    overflow: "hidden",
    zIndex: 100,
  },
  confetti: {
    position: "absolute",
    top: 0,
  },
  content: {
    alignItems: "center",
  },
  trophy: {
    fontSize: 96,
    marginBottom: 12,
  },
  title: {
    color: colors.white,
    fontSize: 40,
    fontWeight: "900",
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.2)",
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 8,
  },
  subtitle: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 10,
  },
  xpBubble: {
    marginTop: 28,
    backgroundColor: colors.gold,
    borderRadius: 999,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  xpText: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: "900",
    textAlign: "center",
  },
  bonusText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  moreText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 8,
  },
  plantBox: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(134,239,172,0.92)",
    borderRadius: 16,
    paddingLeft: 6,
    paddingRight: 18,
    paddingVertical: 4,
  },
  plantTextBox: {
    marginLeft: 6,
  },
  extraBox: {
    marginTop: 12,
    backgroundColor: "rgba(251,191,36,0.9)",
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 8,
    alignItems: "center",
  },
  rewardBox: {
    backgroundColor: "rgba(255,144,232,0.92)",
  },
  extraLabel: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  extraText: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: "900",
  },
  roomBox: {
    marginTop: 16,
    backgroundColor: "rgba(11,18,48,0.3)",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minWidth: 220,
  },
  roomText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  roomBar: {
    marginTop: 8,
  },
  streakBox: {
    marginTop: 16,
    backgroundColor: "rgba(11,18,48,0.3)",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  streakText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "700",
  },
});
