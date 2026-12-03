# MOMENTUM: Research Findings and Synthesis

Research date: **2026-12-03**. See COMPETITOR_ANALYSIS.md for the per-product details and pricing sources. See MOBILE_ROADMAP.md for the platform plan.

---

## 1. The five problems MOMENTUM addresses

| # | Problem | What users actually experience | Who partly solves it today | Gap |
|---|---|---|---|---|
| 1 | **Attention** | Phone and web distractions; can't keep deep work going; blockers are easy to bypass or feel punitive | Forest, Freedom, Opal, one sec | Blocking without reflection; no link to *what the focus was for* |
| 2 | **Habits** | Building good habits is fragile; bad habits are rarely tracked; one missed day breaks motivation | Streaks, TickTick, Habitica, Fabulous | Shame-based streaks; few products track reducing bad habits with triggers and urges |
| 3 | **Purpose** | Tasks feel disconnected from long-term goals; "busy but not progressing" | Todoist (projects), Sunsama (weekly objectives) | No goal → milestone → daily action chain tied to habits and focus |
| 4 | **Time** | No honest picture of where time goes; planned vs actual rarely compared | RescueTime (auto), Sunsama (timeboxing) | Tracking feels like surveillance, or is too manual; data isn't turned into decisions |
| 5 | **Growth** | Learning goals (skills, careers) have no visible path; progress is invisible | Duolingo (languages only), Headspace (courses) | No general skill-roadmap tool linked to daily practice time |

---

## 2. What users complain about across products

### 2.1 Shame streaks and punitive mechanics
- Duolingo's streak and guilt-tripping notifications are widely described as anxiety-inducing and a "dark pattern" ([Business Insider](https://businessinsider.nl/duolingo-is-mean-whiny-and-annoying-gen-z-loves-it/), [TU/e Cursor](https://cursor.tue.nl/en/opinion/alain-starke/guilt-tripped-by-an-owl), [ScreenWise](https://screenwiseapp.com/guides/duolingo-streaks-and-anxiety-in-kids)).
- Forest kills the tree when you leave the app, even for a legitimate call. One user lost a 40-day forest ([ClickUp review](https://clickup.com/learn/topic/productivity/tools/forest/)).
- Habitica's HP loss for missed dailies creates spirals where a bad day leads to quitting.
- Duolingo's Energy system drains even on correct answers for free users ([Android Authority](https://www.androidauthority.com/quitting-duolingo-energy-system-3599842/)).

### 2.2 Notification spam
- Duolingo's re-engagement pushes ("these reminders don't seem to be working") are a cultural meme, and people resent them ([thesun.my](https://thesun.my/going-viral/netizens-say-duolingo-notifications-feel-like-toxic-ex-texts)).
- Habit and focus apps tend to add more reminders over time. Users then turn off *all* notifications, which kills the useful ones too.

### 2.3 Paywalls and billing traps
- Fabulous: trial-to-annual auto-charges and confusing plans ([Apple Community](https://discussions.apple.com/thread/256002729), [Fabulous terms](https://help.thefabulous.co/en/support/solutions/articles/101000586285-subscription-terms)).
- Opal users call subscription prices "very expensive" ([community.opal.so](https://community.opal.so/t/subscription-prices-are-very-expensive/1989)).
- "Expensive" and unclear billing are recurring themes for RescueTime ([timingapp](https://timingapp.com/blog/rescuetime-alternatives/)).
- Price rises: TickTick went from $35.99 to $49.99/yr ([ticktick.com/upgrade](https://ticktick.com/upgrade)). Forest moved from a one-time purchase to a subscription ([forestapp.cc/llms.txt](https://forestapp.cc/llms.txt)).

### 2.4 Complexity and feature sprawl
- All-in-one apps (TickTick) get busy. Habitica's RPG layer can become the goal itself.
- Long onboarding quizzes (Fabulous) delay the first moment of value.

### 2.5 Fragmented tools
- A typical stack is Todoist + Forest + Streaks + RescueTime + Notion, with five subscriptions and no shared data. Nothing answers "did my focus time go to my top goal this week?"

### 2.6 Community and trust fragility
- Habitica removed its Tavern and all Guilds on 2023-08-08 after moderators left. Organisers moved to Discord ([Habitica wiki](https://habitica.fandom.com/wiki/Tavern_and_Guild_Shutdown_FAQ)). Large open communities are a moderation liability.

### 2.7 Privacy
- Automatic tracking (RescueTime) raises privacy concerns ([Trustpilot](https://fr.trustpilot.com/review/www.rescuetime.com)). An AI coach makes this worse if data handling is unclear.

---

## 3. Platform capability matrix

Legend: ✅ supported · ⚠️ partial or with conditions · ❌ not possible

| Capability | Web / PWA | Chrome extension (MV3) | Android native | iOS native | Desktop (Electron/Tauri) |
|---|---|---|---|---|---|
| Focus timer (foreground) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Accurate timer while backgrounded | ⚠️ timers throttled; must compute from timestamps | ✅ (alarms API) | ✅ foreground service | ⚠️ Live Activity / local notification at end time | ✅ |
| Block websites | ❌ | ✅ declarativeNetRequest | ⚠️ VPN/DNS or accessibility approach (policy-sensitive) | ✅ ManagedSettings web-domain shields (with entitlement) | ⚠️ hosts file/proxy (admin rights) or companion extension |
| Block other apps | ❌ | ❌ | ⚠️ usage-stats polling + overlay, or accessibility (Play policy declaration) | ✅ ManagedSettings shields (Family Controls entitlement) | ⚠️ process monitoring, OS-specific |
| Read app usage time | ❌ | ⚠️ browser tabs only | ✅ UsageStatsManager + user-granted PACKAGE_USAGE_STATS | ⚠️ DeviceActivity reports only; opaque tokens, no raw data export | ⚠️ active-window polling |
| Push notifications | ✅ desktop/Android; ⚠️ iOS only if installed to Home Screen (16.4+) | ✅ chrome.notifications | ✅ (POST_NOTIFICATIONS runtime permission on 13+) | ✅ | ✅ |
| Home-screen badge | ⚠️ Badging API (iOS 16.4+ installed PWA) | ✅ action badge | ✅ | ✅ | ✅ |
| Offline | ✅ service worker + IndexedDB | ✅ | ✅ | ✅ | ✅ |
| Widgets / lock screen | ❌ | ❌ | ✅ | ✅ WidgetKit / Live Activities | ⚠️ tray/menubar |
| Store review / entitlement gate | None | Chrome Web Store review | Play policy declarations | Apple entitlement approval + App Review | Code signing |

**Key sources**
- Chrome MV3 blocking: `declarativeNetRequest` supports block, redirect and upgrade. It guarantees at least 30,000 static rules, up to 30,000 dynamic "safe" rules (Chrome 121+), and 5,000 session rules ([Chrome docs](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)). Blocking `webRequest` is only available to policy-installed extensions in MV3 ([Chrome migration guide](https://developer.chrome.com/docs/extensions/develop/migrate/blocking-web-requests)).
- Background timers: Chrome throttles hidden-tab timers to once per second. Pages hidden over 5 minutes, with chained timers, and silent for 30 s are throttled to **once per minute** ([Chrome blog](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)).
- iOS web push: needs iOS/iPadOS **16.4+**, the PWA **added to the Home Screen**, a manifest with `display: standalone`, and a permission request triggered by a user gesture ([WebKit blog](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).
- Android usage: `UsageStatsManager` needs `PACKAGE_USAGE_STATS`, which the user must grant in Settings via `ACTION_USAGE_ACCESS_SETTINGS`. Events are kept "only for a few days" ([Android reference](https://developer.android.com/reference/android/app/usage/UsageStatsManager)).
- Android Digital Wellbeing: no public developer API for app timers was found. Android 15 adds `ZenDeviceEffects` for bedtime-style screen effects ([SamMobile](https://www.sammobile.com/news/android-15-digital-wellbeing-third-party-app-integration/), [Android Authority](https://www.androidauthority.com/android-15-bedtime-mode-apis-3440779)).
- Android AccessibilityService: Play requires an accessibility declaration and prominent disclosure. Misuse can lead to suspension ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/10964491)).
- iOS Screen Time: FamilyControls + ManagedSettings + DeviceActivity. A **distribution entitlement** must be requested from Apple, including for each extension ([Configuring Family Controls](https://developer.apple.com/documentation/xcode/configuring-family-controls), [request form](https://developer.apple.com/contact/request/family-controls-distribution)). Developers report waits of weeks ([Apple Developer Forums](https://developer.apple.com/forums/thread/829398)).

---

## 4. Product implications for MOMENTUM (18)

1. **Web/PWA core first, and honest about it.** The PWA delivers timers, habits, goals, manual time, roadmaps, reviews and groups. It never claims to block apps. Blocking is shown as "available with the extension or mobile app".
2. **Timestamp-based timers.** Store `startedAt` and `plannedEnd` on the server or in IndexedDB, and compute remaining time on each render. Never rely on `setInterval` ticking in the background (Chrome throttles it to 1/min).
3. **Server-scheduled session-end notifications** through Web Push. On iOS, guide the user to "Add to Home Screen" first, and fall back to an in-app chime plus a session summary on return.
4. **Chrome MV3 extension as the first blocking surface.** Use `declarativeNetRequest` dynamic rules to redirect blocked sites to a MOMENTUM "You're in focus: what pulled you here?" page. This doubles as **distraction capture**.
5. **Distraction capture is one tap and never punitive.** The log records time, source (site, app, thought, person) and an optional note. Use these logs for patterns in the weekly review. No dying trees.
6. **Pause with a reason instead of failing a session.** Legitimate interruptions (calls) get logged as interruptions, and the session can resume.
7. **Forgiving consistency model.** Show a rolling consistency % and "best run" alongside an optional streak. Include planned rest days, streak freezes earned (not bought), and a "never miss twice" nudge.
8. **First-class bad-habit reduction.** Track urges vs actions, triggers, replacement behaviours, and reduction targets (for example "≤ 30 min social per day"). Celebrate urges resisted.
9. **Goal hierarchy with traceability.** Vision → Goal → Milestone → Habit / Task / Focus session. Every focus session can be tagged to a goal, and the weekly review shows **time-to-goal alignment**.
10. **Manual-first time tracking with low friction.** Offer a running timer, quick "fill the gap" blocks, and a planned-vs-actual day view. Optional automatic sources (extension tab time, Android usage) come later, opt-in, and stay on the device until the user shares them.
11. **Skill roadmaps as ordered nodes.** Each skill has resources, practice-time targets and a "proof of skill" checkpoint. Focus minutes roll up into skill progress.
12. **Notification budget.** Default to at most 2 to 3 per day: a morning plan, a session end, and an evening review. Users choose quiet hours. No re-engagement guilt copy, ever. Add a "We noticed you've been away: want to restart small?" message at most once a week.
13. **Value before signup.** Let a visitor run a focus session and add one habit without an account (local storage), then offer to save progress, as Duolingo and Headspace do.
14. **Onboarding under 2 minutes.** Pick one area (attention / habits / purpose / time / growth). Create *one* goal, *one* habit and *one* focus block. Unlock more over time, following Fabulous's one-habit-at-a-time idea without its paywall funnel.
15. **Ethical gamification rules.** XP only for meaningful actions (a completed focus block with an outcome note, a weekly review, a milestone). Cosmetic rewards only. No pay-to-avoid-punishment, no loot boxes, no public leaderboards by default.
16. **Accountability pods.** Pods of 3 to 8 people, invite-only, sharing opt-in check-ins and co-focus rooms. Not a public forum (Habitica's guild shutdown is the warning). Include report and leave tools from day one.
17. **AI coach is opt-in and explainable.** Off by default. The user can see what data it reads. It produces a weekly insight plus a suggested experiment, never auto-messages, and has a "delete my AI history" control. Run it server-side with rate limits so costs stay predictable.
18. **Fair, transparent pricing.** A free core. One Pro tier with the price shown before any trial. An email reminder 3 days before the trial ends. One-click cancel. Regional (PPP) pricing. Consider a lifetime tier, as Freedom and Streaks show it builds trust.
19. **Weekly review as the retention engine.** Use a ritual (as Sunsama does) rather than streak pressure. Show: time by goal, focus quality, distractions top 3, habits consistency, a skill progress delta, and one experiment for next week.
20. **Data portability.** Offer CSV/JSON export and import from Todoist and TickTick (tasks/habits) and from Forest (session history, if available). This answers the fragmented-tools complaint and builds trust.
