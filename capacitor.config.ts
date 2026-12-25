import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.f7developer.crustandcrumb',
  appName: 'Crust & Crumb: Artisan Bakery 3D',
  webDir: 'dist',
  backgroundColor: '#FBF3E4',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#FBF3E4',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 300,
      backgroundColor: '#FBF3E4',
      showSpinner: false,
    },
  },
};

export default config;
