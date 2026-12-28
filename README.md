<p align="center"><img src="public/icon.svg" width="88" alt=""></p>
<h1 align="center">Next Watcher</h1>
<p align="center">Everything you watch and read, in one library.</p>

A personal library for everything you watch and read: movies, web series, TV, anime, manga and manhwa.
The website is React (installable, works offline). The phone app in [mobile/](mobile) is React Native. Both share the same
tracking, sync and search code in [src/lib/](src/lib), so a library kept in an account shows up in either.

## Run it

```
npm install
npm run dev
```

It works straight away, with your library stored on the device. The app is at `/home` ([app.html](app.html)).
`/` is a page that presents it ([index.html](index.html), [src/site/](src/site)), with screenshots of a made-up library.

| Command | What it does |
|---|---|
| `npm test` | Unit tests, including the sync rules and the database migration |
| `npm run typecheck` | TypeScript |
| `npm run build` | Web build in `dist/` |
| `npm run build && npm run e2e` | Clicks through the app in Chrome, using the live TVmaze and AniList APIs |
| `node scripts/icons.mjs` | Regenerates icons from `public/icon.svg` |
| `node scripts/mobile-assets.mjs` | The same for the phone app |

## Movies

Movie search uses [TMDB](https://www.themoviedb.org/settings/api), which needs a free key. Paste it into the
app's Settings, or set `VITE_TMDB_KEY` in `.env`. Everything else uses TVmaze and AniList, which need no key.

## Accounts and cloud sync

1. Create a project at [supabase.com](https://supabase.com).
2. In its SQL editor, run [0001_records.sql](supabase/migrations/0001_records.sql), then
   [0002_profiles.sql](supabase/migrations/0002_profiles.sql). The second one adds profiles, usernames and logging in with a username.
3. Copy `.env.example` to `.env`. Fill in the project URL and the publishable (anon) key, never the secret key.
4. Under Authentication > URL configuration, set the site URL to where you host the web app.
5. Rebuild. The app now opens on a login page; your profile is at the foot of the side menu, with Log out on the profile page (both under More on phones).

Each account can only read its own rows (row-level security). A username on its own reveals nothing: the database gives
the matching email only to someone who also has the password, and stops after ten wrong tries in 15 minutes. Devices work offline and sync when they
reconnect. If two devices change the same title, the later edit wins, going by each device's clock.

## Phone app

A native app for Android and iPhone, built with [Expo](https://expo.dev). It reads the same `.env`.

```
cd mobile
npm install
npm run apk
```

This makes `mobile/build/next-watcher.apk`, and copies it to `public`, where the website's `/download` page hands it out: commit and push to publish it.
Raise `version` and `versionCode` in `mobile/app.config.ts` first. The file is for 64-bit phones. It needs JDK 17 and the Android SDK
(Android Studio includes both), and on Windows also CMake 3.31.6 from its SDK Manager and long paths switched on. `npm run android` builds a development version on a connected phone or emulator and reloads as you edit.
Building for iPhone needs a Mac (`npm run ios`) or [Expo's build service](https://docs.expo.dev/build/introduction/).

- Under Authentication > URL configuration in Supabase, add `nextwatcher://login` to the redirect URLs, so links in emails open the app.
- The app ID is `app.nextwatcher.mobile`. The APK is signed with a debug key, which is fine for your own phone; a store needs its own key.
- Without an account, move a library over with Settings > Backup.
- `mobile/src/platform` holds what replaces the browser: the database, settings and network. The unit tests run the sync and library rules on it too.

## Android wrapper

The website can also be packed into an Android app with Capacitor. It is the website in a frame; the phone app above is the native one, with the same styles, palettes and fonts.

Install [Android Studio](https://developer.android.com/studio), then:

```
npm run android:sync
npm run android:open
```

Press Run in Android Studio. Repeat `android:sync` after changing the app or `.env`.
The app ID is `app.nextwatcher.library`; change it in `capacitor.config.ts` and `android/` before publishing.

## Hosting the web app

Import the repository in [Vercel](https://vercel.com) and add the values from `.env` as environment variables. Pages have normal addresses such as
`/library`, so the host must answer them all with `index.html`; `vercel.json` tells Vercel to. On another host, upload `dist/`, turn on its
single-page app (or rewrite) setting, and serve it from the root of a domain.

## Good to know

- The app was first called Nexus. Its storage on the device (`nexus`, `nexus.*`) keeps that name, because renaming it would hide
  libraries people already have. Backups made under the old name still restore.
- No service publishes manga or manhwa chapter schedules. Set a release day on a title to see it in the calendar.
- AniList lists each anime season as its own title.
- Moving progress backwards removes the matching history. Jumping ahead logs the whole jump today;
  delete that entry in History to keep it out of this year's activity.
