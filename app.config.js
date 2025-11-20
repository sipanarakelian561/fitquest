// Dynamic Expo config so HealthKit is only enabled for EAS builds
// (where EAS sets EAS_BUILD / EAS_BUILD_PROFILE), but NOT for local
// `expo run:ios` builds.

/* eslint-disable @typescript-eslint/no-var-requires */
const appJson = require('./app.json');

/** @type {import('@expo/config').ExpoConfig} */
module.exports = ({ config }) => {
  const base = appJson.expo || {};

  // EAS sets these env vars during cloud builds and EAS dev builds
  const isEasBuild =
    process.env.EAS_BUILD === 'true' || !!process.env.EAS_BUILD_PROFILE;

  const basePlugins = Array.isArray(base.plugins) ? base.plugins : [];

  // Remove any HealthKit plugin from base, we'll add it conditionally
  const withoutHealthKit = basePlugins.filter(
    (p) => !(Array.isArray(p) && p[0] === '@kingstinct/react-native-healthkit')
  );

  const plugins = [
    ...withoutHealthKit,
    ...(isEasBuild
      ? [
          [
            '@kingstinct/react-native-healthkit',
            {
              NSHealthShareUsageDescription:
                'FitQuest reads your steps, heart rate, and active energy to track progress.',
              NSHealthUpdateUsageDescription:
                'FitQuest may write workouts you choose to save.',
            },
          ],
        ]
      : []),
  ];

  return {
    ...base,
    ...config,
    plugins,
  };
};


