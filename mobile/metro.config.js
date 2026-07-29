const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// lucide-react-native's ESM build (dist/esm/lucide-react-native.mjs, which
// Metro prefers via the "react-native"/"module" package.json fields) has
// its barrel re-export every icon via a relative `./icons/x.mjs` import.
// Metro's resolver fails to resolve those specifiers on this project/OS
// combination (confirmed with `mjs` added to resolver.sourceExts, with
// unstable_enablePackageExports disabled, and with a fully cleared cache —
// none of it helped, so this isn't a config-tweak-away issue upstream).
// The CJS build (dist/cjs/lucide-react-native.js) re-exports the exact
// same icons via plain `./icons/x.js` requires, which Metro resolves
// natively without any issue — so route `lucide-react-native` there
// instead of trying to fix ESM resolution.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'lucide-react-native') {
    return context.resolveRequest(
      context,
      'lucide-react-native/dist/cjs/lucide-react-native.js',
      platform,
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './global.css' });
