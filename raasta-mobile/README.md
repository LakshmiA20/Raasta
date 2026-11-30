# Raasta Mobile

React Native prototype for iOS and Android. This app calls the existing Raasta API; it does not contain an AI provider key or duplicate task-generation logic.

Voice input uses the native iOS and Android speech recognizers through `expo-speech-recognition`. This native module is not included in Expo Go, so use a custom development build to run the app with voice input.

## Backend URL

For a physical phone, configure the laptop's LAN IPv4 address and port `3000`, for example `http://192.168.1.25:3000`. Do not use `localhost` or `127.0.0.1` on the phone.

Set `EXPO_PUBLIC_API_BASE_URL` in the environment before starting Expo, or enter the base URL in the Home screen. The mobile app uses only existing routes:

- `POST /api/tasks/generate`
- `POST /api/chat` with the existing task-discriminated context

The backend must be running and reachable over the same Wi-Fi/LAN. AI routes also require the provider to be configured server-side; never put `GROQ_API_KEY` in this app.

## Run on iOS and Android

From the repository root, start the existing backend in one terminal:

```powershell
npm run api
```

Find the laptop's LAN IPv4 address with `ipconfig`. In a second terminal, build and launch the app on Android:

```powershell
Set-Location .\raasta-mobile
$env:EXPO_PUBLIC_API_BASE_URL = "http://192.168.1.25:3000"
npx expo run:android
```

Replace `192.168.1.25` with the laptop's actual LAN IPv4 address. Android Studio and its Android SDK are required for the first native build. For iOS, run `npx expo run:ios` on macOS with Xcode installed.

For later sessions, start the development server with `npx expo start --dev-client` and open the installed development build. Expo Go cannot load this app's native speech-recognition module.

If needed, the Home screen also lets you enter or change the backend URL while the app is running.

## Prototype boundaries

- The Login screen is a demo entry point, not real authentication.
- Task history and checkpoint state are stored locally on each device using AsyncStorage; they are not sent to a history API or synced.
- AI-generated guidance is illustrative and should be checked against official sources.
- The operating system's speech recognizer may require network access or an installed language model; availability varies by device and language.
