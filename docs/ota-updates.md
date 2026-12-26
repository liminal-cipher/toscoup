# Android updates

ToScoup uses Expo Update with the existing EAS project and the internal preview
channel. APK version code 4 is the first configured binary; earlier APKs cannot
receive these updates. The package and signing identity must remain unchanged.

- First create an internal preview APK with the existing signing credentials and
  preview Firebase environment. Install it over the previous build.
- For a later JavaScript or bundled asset change, run the regression tests, then
  publish with `eas update --channel preview --platform android --environment preview --message "<description>"`.
  Use the same environment and compatible native fingerprint as the installed
  build; do not publish an update until that binary is verified.
- The app checks on cold launch and can apply a downloaded update on a
  subsequent launch. It can still start from its embedded/cached bundle.
- Native dependencies, native permissions, launcher icons and SDK changes
  require another APK. Fingerprint runtime compatibility prevents delivery to
  incompatible binaries. Keep the preview channel isolated from any future
  production channel.

Before release, test an innocuous JS-only change on a compatible, installed
preview build and confirm a cold-launch update and rollback. This setup does not
publish an update or change production data.
