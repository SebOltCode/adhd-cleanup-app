import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "./src/providers/AuthProvider";
import { SetupScreen } from "./src/screens/SetupScreen";
import { TaskScreen } from "./src/screens/TaskScreen";
import { StatsScreen } from "./src/screens/StatsScreen";
import { colors } from "./src/theme";

const Stack = createNativeStackNavigator();
const TAB_ICONS = {
  Tasks: "sparkles-outline",
  Home: "home-outline",
  Stats: "trophy-outline",
} as const;

const Tab = createBottomTabNavigator();

const navigationTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
  },
};

const MainTabs = () => (
  <Tab.Navigator
    screenOptions={({ route }) => ({
      headerShown: false,
      tabBarStyle: {
        backgroundColor: colors.background,
        borderTopColor: colors.surface,
      },
      tabBarActiveTintColor: colors.dopamine,
      tabBarInactiveTintColor: colors.muted,
      tabBarIcon: ({ color, size }) => (
        <Ionicons
          name={
            TAB_ICONS[route.name as keyof typeof TAB_ICONS] ?? "ellipse-outline"
          }
          size={size}
          color={color}
        />
      ),
      tabBarLabelStyle: {
        fontSize: 12,
        fontWeight: "600",
      },
    })}
  >
    <Tab.Screen
      name="Tasks"
      component={TaskScreen}
      options={{ title: "Fokus" }}
    />
    <Tab.Screen
      name="Home"
      component={HomeScreen}
      options={{ title: "Zuhause" }}
    />
    <Tab.Screen
      name="Stats"
      component={StatsScreen}
      options={{ title: "Erfolge" }}
    />
  </Tab.Navigator>
);

const RootNavigator = () => {
  const { token, isReady } = useAuth();

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.white} />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {token ? (
        <Stack.Screen name="App" component={MainTabs} />
      ) : (
        <Stack.Screen
          name="Setup"
          component={SetupScreen}
          options={{ title: "Willkommen" }}
        />
      )}
    </Stack.Navigator>
  );
};

const AppProviders = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
};

export default function App() {
  return (
    <AppProviders>
      <NavigationContainer
        theme={navigationTheme}
        documentTitle={{
          formatter: (options, route) => {
            const screenTitle = options?.title ?? route?.name;
            return screenTitle && screenTitle !== "App"
              ? `${screenTitle} · ADHD Cleanup`
              : "ADHD Cleanup";
          },
        }}
      >
        <StatusBar style="light" />
        <RootNavigator />
      </NavigationContainer>
    </AppProviders>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
});
