const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');
const config = getDefaultConfig(projectRoot);

const nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = nodeModulesPaths;
config.resolver.unstable_enablePackageExports = true;
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  react: path.resolve(projectRoot, 'node_modules/react'),
  'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
};

function resolveReactNativeSubpath(subpath) {
  const candidates = [
    path.resolve(projectRoot, 'node_modules/react-native', subpath),
    path.resolve(projectRoot, 'node_modules/react-native', `${subpath}.js`),
    path.resolve(monorepoRoot, 'node_modules/react-native', subpath),
    path.resolve(monorepoRoot, 'node_modules/react-native', `${subpath}.js`),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      // Return the real path so Metro resolves react-native's own dependencies
      // (e.g. `invariant`) from the pnpm store instead of the app's symlink.
      return fs.realpathSync(candidate);
    }
  }
  return null;
}

const appOrigin = path.resolve(projectRoot, 'src/app/_layout.tsx');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith('react-native/Libraries/')) {
    const subpath = moduleName.slice('react-native/'.length);
    const directFile = resolveReactNativeSubpath(subpath);
    if (directFile) {
      return {
        type: 'sourceFile',
        filePath: directFile,
      };
    }
  }

  if (
    moduleName === 'react' ||
    moduleName.startsWith('react/') ||
    moduleName === 'react-native' ||
    moduleName.startsWith('react-native/') ||
    moduleName === 'react-native-web' ||
    moduleName.startsWith('react-native-web/')
  ) {
    return context.resolveRequest(
      {
        ...context,
        nodeModulesPaths,
        originModulePath: appOrigin,
      },
      moduleName,
      platform,
    );
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
