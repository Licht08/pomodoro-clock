module.exports = {
  buildIdentifier: require('./package.json').version,
  packagerConfig: {
    asar: true,
    icon: 'assets/tomato.ico',
    ...(process.env.ELECTRON_ZIP_DIR ? { electronZipDir: process.env.ELECTRON_ZIP_DIR } : {}),
    ignore: [/^\/out($|\/)/, /^\/test($|\/)/, /^\/scripts($|\/)/, /^\/design($|\/)/],
  },
  makers: [{ name: '@electron-forge/maker-zip', platforms: ['win32'] }],
};
