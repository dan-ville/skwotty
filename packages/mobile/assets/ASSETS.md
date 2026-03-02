# Required App Assets

Replace placeholder files with branded assets before store submission.

## App Icon
- `icon.png` — 1024x1024, no transparency, no rounded corners (iOS auto-rounds)
- `adaptive-icon.png` — 1024x1024, foreground image for Android adaptive icons

## Splash Screen
- `splash.png` — 1284x2778, centered logo on dark background (#09090b)

## Store Listings
- iOS screenshots: 6.7" (1290x2796), 6.5" (1242x2688), 5.5" (1242x2208)
- Android screenshots: Phone (1080x1920 min), 7" tablet, 10" tablet
- Feature graphic (Android): 1024x500

## After Adding Assets
Update `app.json`:
```json
{
  "icon": "./assets/icon.png",
  "splash": {
    "image": "./assets/splash.png",
    "resizeMode": "contain",
    "backgroundColor": "#09090b"
  },
  "android": {
    "adaptiveIcon": {
      "foregroundImage": "./assets/adaptive-icon.png",
      "backgroundColor": "#09090b"
    }
  }
}
```
