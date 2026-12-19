import type { CapacitorConfig } from "@capacitor/cli";

// Student bundle only. Set VITE_API_BASE_URL before npm run build:student.
 // Android and iOS share this bundle. Staff portals stay in the web build.
const config: CapacitorConfig = {
  appId: "com.flymasters.app",
  appName: "Fly Masters",
  webDir: "dist-student",
  // Android 15+ edge-to-edge: inset the whole WebView once, including fixed chat headers.
  android: { adjustMarginsForEdgeToEdge: "auto" },
  ios: { contentInset: "always" },
  plugins: { StatusBar: { overlaysWebView: false } },
  server: {
    // The app is served from the bundle; only a live-reload run points at a dev server.
    androidScheme: "https",
  },
};

export default config;
