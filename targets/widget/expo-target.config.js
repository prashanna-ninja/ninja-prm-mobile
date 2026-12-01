/**
 * iOS widget extension: the Tasks widget (lock screen + home screen).
 * docs/features/FEAT-07-WIDGETS.md
 *
 * Generated into the Xcode project by @bacons/apple-targets at prebuild time
 * (EAS runs prebuild for us; there is no committed ios/ folder).
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: "widget",
  name: "widget",
  displayName: "Ninja PRM",
  // → com.adviceninja.ninjaprm.widget
  bundleIdentifier: ".widget",
  // Tap-to-complete uses interactive widgets (Button(intent:)), iOS 17+.
  deploymentTarget: "17.0",
  icon: "../../src/assets/images/icon.png",
  colors: {
    $accent: "#ff8900",
    $widgetBackground: { light: "#FFFFFF", dark: "#18181B" },
  },
  entitlements: {
    // Same App Group as the app: the widget's cache and the API base URL.
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
    // The shared keychain group the app mirrors the session cookie into
    // (src/lib/tasks-widget.ts). Must match Shared.keychainGroup in Shared.swift.
    "keychain-access-groups": [
      "$(AppIdentifierPrefix)com.adviceninja.ninjaprm.shared",
    ],
  },
});
