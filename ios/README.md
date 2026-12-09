# Miraveil iOS

A SwiftUI `WKWebView` shell for Miraveil. It loads `MIRAVEIL_URL` or `https://miraveil.vercel.app`. It shows loading and offline states.

```bash
brew install xcodegen
cd ios
xcodegen generate
open Miraveil.xcodeproj
```

The GitHub workflow `.github/workflows/ios.yml` builds an **unsigned** IPA on a macOS runner and uploads it as an artifact.

**Signing is required to install on a real iPhone.** An unsigned IPA is not installable by itself. Use an Apple Developer certificate and a provisioning profile, then re-sign (for example with `zsign` or Xcode). There is no App Store distribution here and no certificate is included.

The app is a web wrapper, not an offline build. A native offline app would need the API and a local database embedded on the device.
