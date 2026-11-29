# Little Lessons

A prototype of a video learning website for children in grades 1–4, designed for best-effort networks (slow or unstable internet).

## What it shows

- **Browse** lessons by year (1–4) and subject, or search.
- **Watch** with a full player: play/pause, ±10 s, speed, subtitles, quality (Auto or fixed), full screen, and continue where you stopped.
- **Quiz** after each video.
- **Adaptive streaming (HLS):** every lesson is stored in 3 compressed versions (720p, 480p, 360p; H.264 video + AAC audio). The player measures the network speed and picks a version for each 4-second piece.
- **Audio first:** the audio is the same in every version (AAC, 64 kbit/s), so the voice stays clear when the picture gets simpler.
- **Settings for parents and teachers:** a top quality limit (data saver) and subtitles.
- **Stats for nerds** (settings menu) shows quality, codecs, connection speed, buffer, and stalls.
- **Demo mode** (`watch.html?id=water-cycle&demo=1`) adds a network simulator for good, average, and weak connections.

## Files

| Path | What it is |
|---|---|
| `index.html` | Home: featured video, continue watching, subjects, videos by subject |
| `subject.html` | All videos of one subject |
| `search.html` | Search results |
| `watch.html` | Watch page |
| `js/player.js` | Video player, adaptive streaming, settings menu, stats, demo simulator |
| `js/lesson-page.js` | Lesson details, quiz, and "Up next" |
| `grown-ups.html` | Settings for parents and teachers |
| `js/catalog.js` | Subjects and lessons |
| `js/layout.js` | Top bar, footer, and video cards |
| `js/settings.js` | Saves settings and progress in the browser |
| `css/style.css` | Colors and layout |
| `tools/encode.sh` | FFmpeg script that compresses a video into the 3 versions |
| `media/` | The compressed lessons (test videos) |

## Tools used

- [FFmpeg](https://ffmpeg.org) for compression (H.264, AAC) and HLS segmenting.
- [hls.js](https://github.com/video-dev/hls.js) for adaptive playback in the browser.
- GitHub Pages as the media server.

The current videos are placeholders and will be replaced.
