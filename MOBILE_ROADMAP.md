# MOMENTUM: Mobile, Desktop and Extension Roadmap

Research date: **2026-12-03**. This plan is honest about what each platform allows. Every claim about a capability is linked to official documentation where possible. Platform rules change, so re-check before each phase.

---

## Phase 0: Web app and PWA (current, F:\momentum\frontend)

**What it can do**
- Focus timer, habits (build and reduce), goals hierarchy, manual time tracking and audit, skill roadmaps, weekly review, AI coach, and pods all work in the browser.
- It works offline through a service worker and IndexedDB, and syncs when back online.
- It can be installed to the home screen or desktop.
- Web Push works on desktop browsers and Android Chrome. On iOS and iPadOS it requires **16.4+** and the PWA **added to the Home Screen**, with a `display: standalone` manifest and a permission prompt triggered by a user gesture ([WebKit: Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
- The Badging API is available on iOS 16.4+ for installed PWAs ([same WebKit post](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).

**What it cannot do (honest limitations)**
- It **cannot block or monitor other apps or sites**. The browser sandbox does not allow this.
- **Background timers are throttled.** Chrome limits hidden-tab timers to once per second. After 5 minutes hidden, with chained timers and a silent page, the limit becomes **once per minute** ([Chrome: Heavy throttling of chained JS timers](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)). iOS suspends backgrounded PWAs.
  - **Mitigation:** compute remaining time from the stored `startedAt`/`plannedEnd` timestamps. Schedule the "session complete" push **from the server**.
- **iOS notifications** don't work until the user installs the PWA to the Home Screen. MOMENTUM needs an install-guide screen and must degrade gracefully.
- No widgets, no lock-screen timer, and no app-usage data.

---

## Phase 1: Chrome / Edge extension (Manifest V3)

**Purpose:** site blocking during focus sessions, distraction capture, and optional tab-time tracking.

- **API:** `chrome.declarativeNetRequest`. It can block, redirect or upgrade requests using rules ([Chrome docs: declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)).
  - Permission: `declarativeNetRequest`, which shows an install warning, or `declarativeNetRequestWithHostAccess` plus host permissions.
  - Limits: **30,000 dynamic "safe" rules** (Chrome 121+), **5,000 session rules** (Chrome 120+), **at least 30,000 static rules** guaranteed, and **1,000 regex rules** per type ([same page](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)). This is ample for user blocklists.
  - Blocking `webRequest` is **not available** to normal MV3 extensions. Only policy-installed extensions keep `webRequestBlocking` ([Chrome: Replace blocking web request listeners](https://developer.chrome.com/docs/extensions/develop/migrate/blocking-web-requests)).
- **Design:** when a focus session starts, the PWA sends a message to the extension (`externally_connectable`). The extension adds session rules that redirect blocked domains to `momentum/app/intercept?from=<domain>`. That page asks "what pulled you here?", logs a distraction and offers "back to focus". Rules are removed when the session ends.
- **Other permissions:** `alarms` (a reliable session-end alarm), `notifications`, `storage`, and optionally `tabs` for tab-time tracking, which is **opt-in** with a clear privacy notice.
- **Limitations:** the user can disable the extension, use another browser, or use Incognito unless they allow the extension there. Be honest about this: MOMENTUM adds friction, not a prison.
- Firefox and Safari ports are later. Safari web extensions need Xcode packaging (not researched in depth: **not verified** for limits).

---

## Phase 2: Android app (native Kotlin, or a Capacitor shell plus native plugins)

**Features unlocked:** reliable session timer, app-usage time audit, gentle app interception, widgets, and Quick Settings tile.

| Need | API / permission | Notes |
|---|---|---|
| Read per-app usage time | `UsageStatsManager` + `android.permission.PACKAGE_USAGE_STATS` | The user **must grant it manually** in Settings (`Settings.ACTION_USAGE_ACCESS_SETTINGS`). Raw events are kept "only for a few days", so sync summaries daily ([Android reference: UsageStatsManager](https://developer.android.com/reference/android/app/usage/UsageStatsManager)). |
| Running focus timer while backgrounded | Foreground service with an ongoing notification (Android 14+ requires a declared foreground-service type) | See [Foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types). Prefer a precise `AlarmManager` end alarm plus a notification over a long-running service where possible. |
| Notifications | `POST_NOTIFICATIONS` runtime permission (Android 13+) | [Notification runtime permission](https://developer.android.com/develop/ui/views/notifications/notification-permission) |
| Detect a "distracting app opened" during focus | Option A: poll `UsageStatsManager.queryEvents` from the foreground service and show a MOMENTUM screen. Option B: AccessibilityService. | **Option B is policy-risky.** Google Play requires an accessibility declaration and prominent disclosure, and misuse can lead to suspension ([Play Console Help: AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491)). **Prefer Option A**, and present it as a gentle "pause" screen (one sec style), not a hard block. |
| Draw over other apps (intercept screen) | `SYSTEM_ALERT_WINDOW` (special "Display over other apps" permission) | It is user-granted in Settings, and Play reviewers scrutinise it. Alternative: launch a MOMENTUM activity instead of an overlay. |
| Digital Wellbeing integration | **No public API for app timers was found** | Android 15 exposes `ZenDeviceEffects` for bedtime-style effects such as grayscale ([SamMobile](https://www.sammobile.com/news/android-15-digital-wellbeing-third-party-app-integration/), [Android Authority](https://www.androidauthority.com/android-15-bedtime-mode-apis-3440779)). Link to the system Digital Wellbeing settings instead of trying to replace them ([Google Help: Digital Wellbeing](https://support.google.com/android/answer/9346420)). |
| DND during focus (optional) | `ACCESS_NOTIFICATION_POLICY` (user grants Do Not Disturb access) | Ask only when the user enables "silence notifications during focus". |

**Honest limitations:** OEM battery optimisers (Xiaomi, Samsung, Oppo and others) kill background services, so an onboarding step should explain how to exempt MOMENTUM. Any blocking can be bypassed by revoking permissions or uninstalling.

---

## Phase 3: iOS app (native Swift / SwiftUI)

**Features unlocked:** real app and website shielding during focus, usage reports, Live Activities timer, and widgets.

| Need | Framework | Requirement |
|---|---|---|
| Ask the user's permission to manage their own device | **FamilyControls**, `AuthorizationCenter.shared.requestAuthorization(for: .individual)` | Individual (self) authorization is supported for self-control apps ([FamilyControls docs](https://developer.apple.com/documentation/familycontrols)). The exact minimum iOS version for `.individual` is believed to be iOS 16 but **not verified** from the page text. |
| Let the user pick apps and sites to restrict | `FamilyActivityPicker` | Returns **opaque tokens**. MOMENTUM never sees which apps were chosen. This is privacy-preserving but limits analytics. |
| Apply shields during focus | **ManagedSettings** (`ManagedSettingsStore.shield.applications`, web domains) + a ShieldConfiguration extension for a custom shield UI | [ManagedSettings docs](https://developer.apple.com/documentation/managedsettings) |
| Schedule shields and monitor thresholds | **DeviceActivity** (`DeviceActivityCenter`, `DeviceActivityMonitor` extension) | [DeviceActivity docs](https://developer.apple.com/documentation/deviceactivity) |
| Show usage reports in-app | `DeviceActivityReport` extension | The data is rendered inside a sandboxed extension and **cannot be exported** to the MOMENTUM server. |
| Timer on the lock screen | ActivityKit Live Activities | [ActivityKit docs](https://developer.apple.com/documentation/activitykit) |

**Entitlement (blocking gate):**
- `com.apple.developer.family-controls`. Xcode adds it for development. **Distribution through TestFlight or the App Store requires a separate request to Apple**, and each app extension that uses Screen Time APIs needs it too ([Configuring Family Controls](https://developer.apple.com/documentation/xcode/configuring-family-controls), [request form](https://developer.apple.com/contact/request/family-controls-distribution)).
- Developers report **weeks-long waits with no status visibility**, and provisioning-profile mismatches after approval ([Apple Developer Forums 829398](https://developer.apple.com/forums/thread/829398), [826592](https://developer.apple.com/forums/thread/826592), [829311](https://developer.apple.com/forums/thread/829311)). **Apply early** (during design of Phase 3, not at launch).
- It requires a paid Apple Developer Program membership and a Mac with Xcode. The current Windows dev environment cannot build iOS. Use a Mac or a cloud Mac CI.

**Honest limitations:** the user can revoke authorization in Settings at any time. Usage data stays on the device inside extensions. Without the entitlement, the iOS app (or the PWA) can only offer timers, notifications and an honour system.

---

## Phase 4: Desktop (Windows / macOS / Linux)

- **Short term:** the PWA installed via Chrome or Edge plus the browser extension covers most needs.
- **Optional native companion (Tauri preferred for small size, or Electron):** a tray timer, global hotkey for distraction capture, active-window time tracking (opt-in), and optional app-launch interception through OS process lists. Site blocking via the hosts file needs admin rights and is fragile, so **prefer the extension**.
- macOS Screen Time APIs (FamilyControls on macOS) carry the same entitlement considerations as iOS. Their support on macOS is **not verified** in this research.
- Code signing is needed (Windows Authenticode and Apple notarisation) to avoid security warnings.

---

## Sequencing and decision summary

| Phase | Deliverable | Unlocks | Main risk |
|---|---|---|---|
| 0 | PWA (now) | Full growth OS loop, offline, push (non-iOS + installed iOS) | Background timers: solved by timestamps + server push |
| 1 | Chrome/Edge MV3 extension | Site blocking + intercept → distraction capture | Easy to bypass; Web Store review |
| 2 | Android app | Usage audit, gentle app interception, widgets | Play policy (accessibility / overlay), OEM battery killers |
| 3 | iOS app | Real shielding via Screen Time API, Live Activities | **Family Controls distribution entitlement approval delay**; needs Mac |
| 4 | Desktop companion | Tray timer, active-window audit | Signing; OS fragmentation |

**Principle across all platforms:** MOMENTUM adds *friction plus reflection*, not punishment. Every permission is requested only when the user turns on the feature that needs it. A plain-language explanation is shown first, and the app keeps working if the user says no.
