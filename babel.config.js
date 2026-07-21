module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Reanimated 4's plugin already loads react-native-worklets/plugin.
    // Do NOT also list worklets/plugin — double-apply breaks Metro (transformFile).
    plugins: ['react-native-reanimated/plugin'],
  };
};
