# Circularity 2026 — App Store Launch Checklist

## 1. App Store Connect Products (StoreKit 2)

Create these exact product identifiers in **App Store Connect → Monetization → Subscriptions / In-App Purchases** (they match `web/ios/App/App/StoreKitPlugin.swift` and `web/src/platform/storekit.ts`):

| Product ID | Type | Suggested Price | Description |
| :--- | :--- | :--- | :--- |
| `com.i3erica.circularity.supporter.monthly` | Auto-Renewable Subscription | **$0.99 / month** | Unlocks all themes, trails, and procedural audio packs. |
| `com.i3erica.circularity.supporter.yearly` | Auto-Renewable Subscription | **$7.99 / year** | Save ~33% — unlocks all themes, trails, and audio packs. |
| `com.i3erica.circularity.supporter.lifetime` | Non-Consumable | **$4.99 one-time** | Permanent Supporter unlock with zero recurring billing. |

- Put `monthly` and `yearly` inside a single Subscription Group (e.g. **Circularity Supporter**).
- Upload a **Review Screenshot** (Supporter drawer showing plans & Restore Purchases) for each product.
- Ensure **Paid Apps Agreement**, tax forms, and banking details are active in App Store Connect.
- Confirm the App ID `com.i3erica.circularity` has the **In-App Purchase** capability enabled.

## 2. Build & TestFlight (Codemagic)

1. Point Codemagic at `i3erica/Circularity` (`master`), which auto-detects `codemagic.yaml`.
2. Add an App Store Connect API key integration named `app_store_connect`.
3. Trigger the `ios-testflight` workflow — it runs `typecheck`, `test`, `audit:privacy`, `vite build`, `npx cap sync ios`, signs `web/ios/App/App.xcodeproj`, increments the build number, and uploads to TestFlight.

## 3. On-Device TestFlight QA

- [ ] Custom 1024×1024 app icon & seamless dark splash render crisply.
- [ ] Taptic Engine feedback fires cleanly on `PERFECT`, `GREAT`, `GOOD`, `MISS`, `OVERDRIVE`, and `levelComplete` (and stops when Haptics toggle or Reduced Motion is on).
- [ ] Audio respects the hardware silent switch / volume and resumes smoothly after backgrounding or phone calls.
- [ ] Safe-area insets look balanced around the Dynamic Island and home indicator in both portrait and landscape.
- [ ] In the Supporter drawer on iOS, the external web checkout link and offline license key input are **hidden**, while StoreKit products, **Restore Purchases**, auto-renewal disclosures, **Terms (EULA)**, and **Privacy Policy** are visible.
- [ ] Sandbox purchase works for Monthly, Yearly, and Lifetime; deleting/reinstalling + tapping **Restore Purchases** restores access.

## 4. App Store Listing Metadata

- **Privacy Policy URL:** `https://github.com/i3erica/Circularity/blob/master/PRIVACY_POLICY.md`
- **Support URL:** `https://github.com/i3erica/Circularity/issues`
- **Terms of Use:** Apple Standard EULA (`https://www.apple.com/legal/internet-services/itunes/dev/stdeula/`)
- **App Privacy Label:** **Data Not Collected**
- **Age Rating:** `4+`
- **Screenshots:** Capture iPhone 6.9" / 6.5" (and iPad if enabled) showcasing Classic orbit, Overdrive glow, Surge double-pulse, and the Supporter drawer.
- **No iAd / Ad SDKs:** Apple retired iAd in 2016; optional user acquisition later can use **Apple Search Ads** without adding any tracking SDK to the binary.
