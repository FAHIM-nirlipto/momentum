# MOMENTUM - Browser Extension Setup

**MOMENTUM Focus Guard** (`extension/`, Manifest V3, version 0.1.0) blocks the websites on *your own* MOMENTUM distraction
list during focus sessions, focus schedules or always - and turns each blocked visit into a moment of awareness instead of a
dead end. It works in Chrome and Microsoft Edge (both Chromium).

## 1. Install (load unpacked)

**Chrome**

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `extension` folder of the repository (the one containing `manifest.json`).
4. Pin "MOMENTUM Focus Guard" from the puzzle-piece menu so the badge is visible.

**Edge**

1. Open `edge://extensions`.
2. Turn on **Developer mode** (left panel).
3. **Load unpacked** -> select the `extension` folder.

After you change extension files, press the reload icon on the extension card.

## 2. Create an extension token

In the MOMENTUM web app: **Distractions > Browser extension > create token**. Give it a label (e.g. "Work laptop Chrome").
The token (starts with `mx_`) is shown **once** - copy it now. Only its SHA-256 hash is stored. You can have up to 5 active
tokens and revoke any of them in the same place.

The same is available over the API (signed in with your normal session):
`POST /api/v1/extension/tokens` with `{"label": "..."}`, `GET /api/v1/extension/tokens`, `DELETE /api/v1/extension/tokens/{id}`.

## 3. Connect

1. Click the extension icon.
2. **Server URL**: `http://localhost:8096` (the backend, not the 5181 web app), or your own server's URL.
3. **Extension token**: paste the `mx_...` token.
4. **Save & connect.** The popup shows the current state ("Focusing: ...", "A focus schedule is active.", or "No focus session
   running.") and the list of sites blocked right now. The badge number is how many sites are blocked.

The extension re-syncs every minute (`chrome.alarms`), on browser start-up and immediately after you save.

## 4. Add sites to block

In the web app, add items of kind **Website** to your distraction list (e.g. `youtube.com`). Patterns are normalised to the
host name (`https://www.YouTube.com/watch?v=1` becomes `youtube.com`); a pattern also covers its subdomains
(`youtube.com` matches `m.youtube.com`). Items of kind **App** or **Activity** are awareness-only - a browser extension cannot
block them.

### Rules

| Rule | Blocked when |
|---|---|
| `ALWAYS` | Always. |
| `FOCUS_BLOCK` | A focus session is running. While the session is **paused** the site is allowed if "allow in breaks" is on. |
| `SCHEDULE` | One of your enabled **focus schedules** is active right now (days + time window, may wrap past midnight) - and also during a running focus session (same break rule as above). |
| `LIMIT` | Today's minutes on that site reached its daily limit. Requires opt-in usage tracking (see Privacy); with tracking off, nothing is counted and the site is never blocked. |
| `WARN` | Never blocked. Shown in the list for awareness only. |

An active **override** for a site lifts any rule for that site until it expires.

Blocking uses `chrome.declarativeNetRequest` dynamic rules that redirect top-level page loads (`main_frame`) of the listed
domains to the extension's own `blocked.html`. At most 500 sites are blocked at once.

## 5. The blocked page

When you open a blocked site you see "This site is on your focus list", the site name and, during a session, your focus
intention. Then:

- **What pulled you here?** One tap records a distraction in MOMENTUM (`POST /api/v1/extension/distractions`): Bored / the
  task felt hard, A thought popped up, Tired, Habit - automatic, A notification, Something else. The note stored is
  `Opened <site>`. These show up in your distraction analytics with source `EXTENSION`.
- **Back to what matters** - goes back (or closes the tab).
- **I really need this site** - write a reason and choose 5, 10 or 20 minutes. This creates an override
  (`POST /api/v1/extension/overrides`), stored with your reason so you can review it later. The server requires a reason of at
  least 3 characters, and **10+ characters while a strict focus schedule is active**. The extension then reloads its rules and
  opens the site.

## 6. Privacy - exactly what is collected

The extension talks only to the MOMENTUM server you configured. It stores the server URL, token and last synced config in
`chrome.storage.local`.

| Data | When | Stored where |
|---|---|---|
| Your block list, schedules, active overrides, whether a focus session is running (with its intention) | Fetched every minute | In the extension (read-only copy) |
| A distraction event (category, `Opened <site>`) | Only when you tap a reason on the blocked page | `distraction_events` |
| An override (site, your reason, minutes) | Only when you request one | `access_overrides` |
| Seconds per day per listed site | **Only if you opted in** to "extension usage tracking" in Privacy settings (off by default) | `site_usage` (one row per site per day) |

Usage tracking, when on, counts time only while the **active tab** is on a site **from your own list** and the computer is not
idle (2-minute idle detection), and reports one total per site per day. The server rejects usage for sites not on your list,
and rejects all usage reports while the setting is off.

**Never collected:** URLs, page titles, browsing history, sites that are not on your list, anything from incognito windows
(unless you allow the extension there; see below), keystrokes or page content.

The `tabs` permission is used only to read the active tab's host name for the opt-in usage counter. Website host access
(`http://*/*`, `https://*/*`) is required by Chrome for a declarativeNetRequest **redirect**: without it a listed site could
only be hard-blocked, not sent to the "What pulled you here?" page. The extension never injects scripts or reads page content.

### What the token can do

The `X-Momentum-Token` header is accepted on exactly four endpoints (`security/ExtensionTokenFilter.java`):

- `GET /api/v1/extension/config`
- `POST /api/v1/extension/usage`
- `POST /api/v1/extension/distractions`
- `POST /api/v1/extension/overrides`

Every other endpoint returns 401 for that token - it can never read goals, journals, habits or anything else. Tokens stop
working when revoked or when the account is not active. This is covered by
`SecurityPrivacyIntegrationTest.extensionTokenOnlyOpensTheExtensionEndpoints`.

## 7. Limitations

- **Websites only.** Desktop apps, games and phone apps cannot be blocked; they stay awareness-only items in your list.
- **Chromium desktop browsers only** (Chrome, Edge). Firefox, Safari and **mobile browsers are not supported**.
- **Incognito/InPrivate**: extensions are off there unless you enable "Allow in Incognito" on the extension's details page.
- **Easy to bypass by design**: you can disable the extension, use another browser or create an override. It is a commitment
  device and an awareness prompt, not a lock.
- **Up to one minute of delay**: starting or ending a focus session in the app takes effect at the next sync (saving in the
  popup forces an immediate sync).
- Only top-level page loads are redirected; a site embedded in another page (iframe) is not.
- Manifest V3 limits apply (service worker can be suspended; dynamic rule limits).
- Loaded unpacked, not published in a store; Chrome may show a developer-mode reminder.

## Troubleshooting

| Popup says | Fix |
|---|---|
| "Not connected yet" | Enter server URL and token, Save & connect. |
| "The token was rejected (revoked or mistyped)." | Create a new token in the app, paste it again. Check you used the token, not your password, and the backend URL (8096). |
| "Could not reach the server: ..." | Is the backend running (`start.bat`)? Is the Server URL right? Is the token still active? |
| A listed site is not blocked | Check its rule (e.g. `FOCUS_BLOCK` needs a running session, `LIMIT` needs usage tracking), whether an override is active, and that the item is enabled and of kind Website. |

More in [TROUBLESHOOTING.md](TROUBLESHOOTING.md).
