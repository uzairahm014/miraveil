# Episode hosting and storage

## What works in this build

An administrator can publish a title, seasons, episodes, a video file, subtitle files, and a separate dub audio file. Viewers can play episodes already published by the site without uploading anything themselves. The player supports uploaded MP4, WebM, and MOV files and authorized HLS URLs. It uses byte-range responses for seeking on files stored by the local node. SRT subtitle uploads are converted to WebVTT for browser playback.

Video uploads use resumable 4 MiB parts. The cap is 30 GB when the SSD storage node or S3-compatible storage is configured, and 200 MB on the database fallback. Subtitle uploads are capped at 10 MB. The upload cap is a technical limit; it does not grant distribution rights.

The AI Edit button sends the user's instruction and clip names/timing to the model selected in AI Studio. It applies returned speed, effect, transform, and transition settings to existing timeline clips. It does not generate or inspect footage. A connected AI model is required.

## The supplied anime template

The pasted HTML uses `https://example.com` and explicitly says to replace it with a real service. That is a placeholder, not a media API. Jikan and AniList supply metadata and links; they do not supply a complete, licensed library of full episodes. A site cannot legally provide every current episode, season, sub, and dub for free unless the rights holders make that catalog available under terms that allow it.

MiraVeil therefore has two real playback paths: episodes the site administrator has licensed and uploaded, and official provider pages linked from catalog metadata. It does not scrape unauthorized stream hosts or pretend a title has a playable source when it does not. To make a larger viewer-ready catalog, the owner must license the media and publish it once through the admin area or contract with a licensed streaming provider. Viewers do not need to provide their own files.

## Local SSD and deployment

The storage node is configured on this PC and its local health endpoint responded successfully during this work. It writes media to the configured SSD folder while the PC and node stay online. It is suitable for development or a private origin server. A public Vercel deployment cannot reach `127.0.0.1` on this PC; a public deployment needs remote object/video storage or a secured network path to a server. Do not expose the node token in browser code or commit `.env.local`.

The storage node stores and serves the uploaded original. It is not a transcoding/GPU service and does not automatically make adaptive HLS renditions. For public-scale streaming, use a licensed video host or deploy a maintained FFmpeg-based transcoding/origin service, with enough bandwidth and storage. Cloudflare Stream is one paid managed option; its published rates are [storage per 1,000 minutes](https://developers.cloudflare.com/stream/pricing/) and delivery per 1,000 minutes. No Cloudflare account is configured in this ZIP.

## Capacity estimate

Approximate file size is `minutes × Mbps × 0.0075` decimal GB. These estimates use common streaming bitrates from the [Cloudflare Stream FAQ](https://developers.cloudflare.com/stream/faq/) and assume 24-minute episodes. Actual encodes vary; retain extra room for backups, alternate audio/subtitle tracks, thumbnails, and future renditions.

| Video profile | Approx. per 24-minute episode | Approx. episodes in 39.8 GB free on this PC |
| --- | ---: | ---: |
| 1080p at 8 Mbps | 1.44 GB | 27 |
| 720p at 4.8 Mbps | 0.86 GB | 46 |
| 480p at 2.4 Mbps | 0.43 GB | 92 |

For a 1,000-episode library at 1080p, plan around 1.44 TB for one copy before backups or additional renditions. Ten thousand such episodes are around 14.4 TB. For reliable public hosting, budget for replicated storage and monthly video delivery as well as the originals.

## Setup

1. Keep the storage-node process running on the media PC and verify its health endpoint locally.
2. Set the server-only `MEDIA_NODE_URL`, `MEDIA_NODE_TOKEN`, and `MEDIA_NODE_ROOT` values for the app host. The web browser must never receive the token.
3. Sign in as an administrator, create the title/season/episode rows, upload the authorized video, and attach VTT/SRT subtitles or a dub audio file.
4. Open the published episode as a viewer and check playback, seeking, subtitle selection, and dub selection from a network that can reach the media host.
5. For a public deployment, use a secured, reachable media origin and test it from outside the PC's local network. A local-only URL is not reachable by remote viewers.

