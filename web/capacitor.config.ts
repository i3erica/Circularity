import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.i3erica.circularity',
  appName: 'Circularity',
  webDir: 'dist',
  ios: {
    contentInset: 'always',
    allowsLinkPreview: false,
    scrollEnabled: false,
    backgroundColor: '#050811',
  },
  server: {
    // Keep everything strictly local/offline inside the Capacitor WebView
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
};

export default config;
