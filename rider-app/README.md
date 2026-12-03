# Bites Theory Rider (Android app)

An Android app for delivery partners only. It opens the rider screen of the live
site (`https://www.bitestheory.com/rider`) full screen, with no browser bar, and
never shows the customer website. Any other page bounces back to `/rider`.

What the app adds over the browser:

- **GPS keeps running with the phone locked or Google Maps open.** The app runs a
  "sharing location" notification while a delivery is active, so the customer's
  map keeps moving. In a browser tab the GPS stops as soon as the screen locks.
- Location pings go through native HTTP, which Android doesn't slow down in the background.
- App icon, splash screen and a "No internet / Try again" screen.
- Call, Navigate and Google Maps links open the phone's dialer and Maps app.

Because the app loads the live site, **every fix to `/rider` reaches riders
immediately**, with no new APK. A new APK is needed only when something in this
folder changes.

## Building (GitHub Actions)

The app builds on GitHub, because Android build tools are too heavy for a laptop.
Each build makes:

- `BitesTheoryRider-v1.0.N.aab`: upload this to the **Google Play Console**
- `BitesTheoryRider.apk`: for installing directly, without Play

One-time setup: add two secrets under GitHub → this repo → **Settings → Secrets and
variables → Actions → New repository secret**:

| Name | Value |
|---|---|
| `RIDER_KEYSTORE_BASE64` | contents of `RIDER_KEYSTORE_BASE64.txt` |
| `RIDER_KEYSTORE_PASSWORD` | contents of `RIDER_KEYSTORE_PASSWORD.txt` |

Keep `bitestheory-rider.jks` and its password safe (Google Drive). Every version
must be signed with the same key. Losing the key means riders have to uninstall
and reinstall the app.

To build: **Actions → Rider app (APK) → Run workflow**. A build also starts
automatically when anything in `rider-app/` changes on `main`. It takes about 5
minutes. Download the files from **Releases**.

## Google Play

- Package name: `com.bitestheory.rider` (fixed forever once uploaded).
- Privacy policy URL: `https://www.bitestheory.com/rider/privacy`
- Use **Play App Signing** (the default). The key above is your *upload key*.
- The location disclosure screen in `/rider` (shown before Android's location
  prompt) is required by Google Play. Keep it.
- Foreground service declaration: type **location**, use case "Background
  location updates: user-initiated location sharing / navigation", with a
  screen-recording video of a delivery starting.

## Installing on a rider's phone (APK, without Play)

1. Send `BitesTheoryRider.apk` on WhatsApp, or download it on the phone.
2. Tap it and allow "Install unknown apps" for WhatsApp or Chrome when asked.
   If Play Protect warns, tap **More details → Install anyway**. That warning
   appears for any app not installed from the Play Store.
3. Open **Bites Theory Rider** and log in with the registered mobile and access code.
4. When the first delivery starts, allow **Location** and **Notifications**.
5. On Xiaomi, Redmi, Oppo, Vivo and Realme phones: long-press the app icon →
   **App info → Battery → No restrictions**. Otherwise the phone may kill GPS
   after a few minutes.

## Changing the app

- `capacitor.config.json`: site URL, app name, user agent (`BitesTheoryRider`).
- `android/app/src/main/res`: icon, splash, notification icon and texts.
- `npm run sync` after changing the config or plugins; GitHub Actions does it too.
