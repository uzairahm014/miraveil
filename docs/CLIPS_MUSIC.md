# Clips and music

Status date: 9 December 2026.

## Clips

Route: `/clips`.

The page reads a real manifest from `src/data/clips.json` on every request and plays the MP4 files in
`public/clips/`. It does not invent items. If the manifest or files are missing, the page shows a clear pipeline
empty state and still links to the editor.

Accepted manifest shape (the reader is tolerant of aliases):

```json
[
  {
    "id": "light-leak-01",
    "title": "Violet light leak",
    "description": "A slow diagonal bloom for transitions.",
    "category": "Light leak",
    "tags": ["transition", "bloom"],
    "src": "/clips/light-leak-01.mp4",
    "poster": "/clips/light-leak-01.jpg",
    "width": 1920,
    "height": 1080,
    "fps": 30,
    "duration": 6,
    "license": "Original asset generated for Miraveil"
  }
]
```

`src`/`file`/`url`/`video` are accepted, as are `poster`/`thumb`/`thumbnail`. A bare filename is resolved under
`/clips/`.

Features:

- Search across titles, categories, descriptions and tags.
- Category chips built from the real manifest.
- Hover preview, click-to-open modal with playback.
- True resolution and frame-rate labels when the manifest provides them; otherwise “MP4” — never invented numbers.
- Download the original file.
- “Open in editor” link.
- Saving: signed-in users get a real `library_items` row through a server action, so the clip appears in the account library. Guests get a device-only save (`miraveil.clips.saved`) and the UI labels it “Saved on device”.
- A missing file shows “The file is missing from public/clips” instead of a broken player.

No copyrighted anime clips are hosted. The library holds generated overlays and transitions only.

## Music

Route: `/music`.

Tracks are real original compositions rendered by `scripts/make-music.mjs` into `public/music/` and listed in
`src/data/music.json`:

| Track | Mood | BPM |
| --- | --- | --- |
| Neon Rain | Rainy lo-fi | 72 |
| 2AM Skyline | Night drive | 84 |
| Velvet Static | Slow burn | 66 |
| Last Train Home | Warm keys | 78 |
| Arcade Ghosts | Arcade dusk | 92 |

The synthesiser builds pads, arpeggios, bass, soft drums and vinyl air from oscillators and noise, then encodes MP3
with FFmpeg. No samples, no third-party recordings.

Player features:

- Persistent playback through `PlayerProvider`; navigating between sections does not stop the track.
- Hero transport: seek, play/pause, previous, next, shuffle, repeat, volume, favourite.
- Full track list with mood, BPM and duration.
- Search.
- Favourites, recently played and playlists stored on this device.
- Playlists: create, add tracks, remove tracks, delete, play from the first track.
- Up-next queue from the station order.
- A clear “Audio not built” notice when the MP3 files are absent, instead of a silent dead button.

Limits:

- Playback order follows the station order. A playlist starts at its first track, but the provider's next/previous
  buttons continue through the station, not the playlist. This is stated in the page copy.
- Playlists and favourites are per browser, not yet synced to the account.
- No licensed commercial music catalogue is included; only original tracks.

## Status

| Item | Status |
| --- | --- |
| Clips page, filters, preview, download, empty state | Implemented. Typecheck passes. |
| Clip save to `library_items` | Implemented with a validated server action for signed-in users, plus a device-only fallback. Not exercised over HTTP here. |
| Clips manifest | The lead's clip pipeline had not written `src/data/clips.json` or `public/clips` at the time of this module's typecheck, so clip playback and download were **not tested**. The page handles that state without inventing assets. |
| Music page, transport, playlists, favourites, queue | Implemented. Typecheck passes. |
| Music audio | `public/music` was empty at the time of this module's work, so playback was **not tested**. The page detects missing audio and says so. Run `npm run music` to render the files. |
| Persistent playback | Provided by the shared `PlayerProvider`; not re-tested here because audio files were absent. |

## How to verify by hand

1. Run `npm run music` in `afterhour/` so the MP3 files exist.
2. Start the dev server and open `/music`. Play a track, change page, and confirm the mini-player keeps going.
3. Create a playlist, add two tracks, open the playlist, play it, then remove a track.
4. Generate the clip assets, open `/clips`, hover a card, open it, download it, and save it.
5. Reload and confirm favourites, playlists and saved clips remain on the device.

## Licensing

All clip and music assets described here are original productions for Miraveil. Anime footage and commercial music
are not included. Creator uploads must carry their own rights and are labelled by origin in the data.
