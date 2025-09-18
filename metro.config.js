const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Configure resolver for better ES module support
config.resolver.resolverMainFields = ['react-native', 'browser', 'main'];
config.resolver.platforms = ['ios', 'android', 'native', 'web'];
config.resolver.sourceExts = ['js', 'jsx', 'json', 'ts', 'tsx'];

// Add comprehensive Firebase ES modules aliases
config.resolver.alias = {
  ...config.resolver.alias,
  '@react-native-firebase/app/lib/common': '@react-native-firebase/app/lib/common/index.js',
  '@react-native-firebase/app/lib/utils': '@react-native-firebase/app/lib/utils/index.js',
  '@react-native-firebase/app/lib/version': '@react-native-firebase/app/lib/version/index.js',
  '@react-native-firebase/app/lib/constants': '@react-native-firebase/app/lib/constants/index.js',
  '@react-native-firebase/app/lib/types': '@react-native-firebase/app/lib/types/index.js',
  '@react-native-firebase/app/lib/internals': '@react-native-firebase/app/lib/internals/index.js',
};

// Enable package exports resolution
config.resolver.unstable_enablePackageExports = true;

// Add custom resolver function to handle directory imports
const originalResolver = config.resolver.resolverMainFields;
config.resolver.resolverMainFields = ['react-native', 'browser', 'main'];

module.exports = config;
