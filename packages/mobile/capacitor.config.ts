import type { CapacitorConfig } from "@capacitor/cli"

const config: CapacitorConfig = {
  appId: "com.skwotty.app",
  appName: "Skwotty",
  webDir: "../web/dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    Camera: {
      presentationStyle: "fullScreen",
    },
  },
}

export default config
