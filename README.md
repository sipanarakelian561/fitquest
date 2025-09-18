# FitQuest - React Native Fitness App

A React Native fitness application built with Expo, featuring health tracking, workout management, and fitness goals.

## 🚀 Quick Start

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn
- Expo CLI (`npm install -g @expo/cli`)
- iOS Simulator (for iOS development) or Android Studio (for Android development)

### First Time Installation

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd fitquest
   ```

2. **Install Prerequisites**
    Node.js (v18 or higher) - Download from nodejs.org
    npm (comes with Node.js)
    Expo CLI - Run npm install -g @expo/cli

3. **Install dependencies**
   ```bash
   npm install --legacy-peer-deps
   ```

4. **Start the development server**
   ```bash
   npm start
   # or
   npx expo start
   ```

## 📱 Running the App

### Development Mode with Expo Go (Recommended)

#### 1. Install Expo Go
- **Android**: Download from [Google Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent)
- **iOS**: Download from [App Store](https://apps.apple.com/app/expo-go/id982107779)

#### 2. Start Development Server
```bash
npm start
# or
npx expo start
```

#### 3. Run on Your Device
- **Scan QR Code**: Use your phone's camera or Expo Go app to scan the QR code
- **Automatic Loading**: The app will automatically load on your device
- **Live Reload**: Changes will appear instantly on your device

### Alternative: Development Builds
```bash
# For development builds (if needed)
npx expo start --dev-client
```

## 🏗️ Building the App

### Development Builds

#### Using EAS Build (Recommended)
```bash
# Install EAS CLI
npm install -g @expo/eas-cli

# Login to Expo
eas login

# Build for development
eas build --profile development --platform ios
eas build --profile development --platform android
```

#### Local Development Build
```bash
# iOS
npx expo run:ios

# Android
npx expo run:android
```

### Production Builds

#### EAS Build for Production
```bash
# Build for iOS App Store
eas build --profile production --platform ios

# Build for Google Play Store
eas build --profile production --platform android

# Build for both platforms
eas build --profile production --platform all
```

#### Build Configuration
The build configuration is defined in `eas.json`:

```json
{
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal"
    },
    "production": {
      "distribution": "store"
    }
  }
}
```

## 🔧 Troubleshooting

### Common Issues

#### Dependency Conflicts
If you encounter peer dependency conflicts:
```bash
npm install --legacy-peer-deps
```

#### Metro Cache Issues
Clear Metro bundler cache:
```bash
npx expo start --clear
```

#### Node Modules Issues
Clean install dependencies:
```bash
rm -rf node_modules package-lock.json
npm install --legacy-peer-deps

### Port Issues
If port 8081 is in use:
```bash
# Windows
netstat -ano | findstr :8081
taskkill /PID <PID_NUMBER> /F

# macOS/Linux
lsof -ti:8081 | xargs kill -9
```

### Expo Go Connection Issues
- **Make sure both devices are on the same WiFi network**
- **Try tunnel mode**: `npx expo start --tunnel`
- **Check firewall settings** on your computer
- **Restart Expo Go app** if connection fails

## 📦 Project Structure

```
fitquest/
├── App.tsx                 # Main app component
├── app.json               # Expo configuration
├── babel.config.js        # Babel configuration
├── metro.config.js        # Metro bundler configuration
├── eas.json              # EAS build configuration
├── package.json          # Dependencies and scripts
└── README.md             # This file
```

## 🛠️ Development Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Start Expo development server (scan QR with Expo Go) |
| `npx expo start --clear` | Start with cleared cache |
| `npx expo start --dev-client` | Start for development builds |
| `npx expo start --tunnel` | Start with tunnel (for remote testing) |

## 🔐 Environment Setup

### Prerequisites
- **Node.js** (v18 or higher)
- **npm** or **yarn**
- **Expo CLI**: `npm install -g @expo/cli`
- **Expo Go app** on your mobile device

### No Complex Setup Required! 🎉
With Expo Go, you don't need:
- ❌ Xcode (for iOS development)
- ❌ Android Studio (for Android development)
- ❌ iOS Simulator setup
- ❌ Android Emulator setup
- ❌ Complex SDK configurations

### Just Install Expo Go and Start Coding!

## 🔥 Firebase Setup

### Installation
```bash
# Install Firebase SDK
npm install firebase --legacy-peer-deps

# Or for Expo projects
npx expo install firebase
```

### Configuration
Your Firebase is already configured with separate iOS and Android apps:

**iOS App:**
- API Key: `AIzaSyDi0vsMA9ZjpldSLeNRxbGGi01_q8u9Y08`
- App ID: `1:259270877581:ios:9ff23c4cb8b00051685dc4`
- Bundle ID: `com.fitquest.app`

**Android App:**
- API Key: `AIzaSyD37ayqhG2QYqtQ8p9u0ARb0LAxnx1xu18`
- App ID: `1:259270877581:android:0c7e32eceee550bb685dc4`
- Package: `com.fitquest.app`

**Firebase services available:**
- Authentication (`auth`)
- Firestore Database (`db`)
- Storage (`storage`)

### Usage Example
```javascript
import { auth, db } from './firebase.config';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { collection, addDoc } from 'firebase/firestore';

// Sign in user
await signInWithEmailAndPassword(auth, email, password);

// Add data to Firestore
await addDoc(collection(db, 'workouts'), {
  name: 'Morning Run',
  duration: 30,
  date: new Date()
});
```

## 📱 App Features

- Health data integration (Google Fit, Apple Health)
- Workout tracking and management
- Fitness goal setting
- Progress visualization
- Firebase authentication and data storage
- Cross-platform support (iOS, Android)
- **Easy development with Expo Go** - Test on real devices instantly

## 🚀 Deployment

### App Store (iOS)
1. Build production version: `eas build --profile production --platform ios`
2. Submit to App Store Connect
3. Configure app metadata and screenshots
4. Submit for review

### Google Play Store (Android)
1. Build production version: `eas build --profile production --platform android`
2. Upload to Google Play Console
3. Configure store listing
4. Submit for review

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📞 Support

For support and questions:
- Create an issue in the repository
- Check the Expo documentation
- Review React Native documentation

---

**Happy coding! 🏃‍♂️💪**