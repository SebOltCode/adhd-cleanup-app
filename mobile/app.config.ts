import { ExpoConfig, ConfigContext } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "ADHD Cleanup",
  slug: "adhd-cleanup",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "adhdcleanup",
  userInterfaceStyle: "dark",
  splash: {
    resizeMode: "contain",
    backgroundColor: "#071333",
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.example.adhdcleanup",
  },
  android: {
    package: "com.example.adhdcleanup",
  },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL,
    eas: {
      projectId: process.env.EAS_PROJECT_ID ?? "00000000-0000-0000-0000-000000000000",
    },
  },
});
