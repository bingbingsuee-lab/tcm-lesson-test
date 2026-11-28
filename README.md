# Little Lessons

A prototype of a video learning website for children in grades 1–4, designed for best-effort networks (slow or unstable internet).

## What it shows

- **Browse** lessons by grade and subject.
- **Play, pause, and continue** where you stopped, with large buttons and subtitles.
- **Adaptive streaming (HLS):** every lesson is stored in 3 compressed versions (720p, 480p, 360p; H.264 video + AAC audio). The player measures the network speed and picks a version for each 4-second piece.
- **Audio first:** the audio is the same in every version (AAC, 64 kbit/s), so the voice stays clear when the picture gets simpler.
- **Settings for parents and teachers:** a top quality limit (data saver), subtitles, and the "How it works" panel.
- **Network simulator** (on the video page) to show what happens on good, average, and weak connections.

## Files

| Path | What it is |
|---|---|
| `index.html` | Home: choose a grade |
| `grade.html` | Lessons of one grade, by subject |
| `watch.html` + `js/player.js` | Video player, network simulator, and "How it works" panel |
| `grown-ups.html` | Settings for parents and teachers |
| `js/catalog.js` | List of lessons |
| `js/settings.js` | Saves settings in the browser |
| `css/style.css` | Colors and layout |
| `tools/encode.sh` | FFmpeg script that compresses a video into the 3 versions |
| `media/` | The compressed lessons (test videos) |

## Tools used

- [FFmpeg](https://ffmpeg.org) for compression (H.264, AAC) and HLS segmenting.
- [hls.js](https://github.com/video-dev/hls.js) for adaptive playback in the browser.
- GitHub Pages as the media server.

The current videos are test videos with a synthetic voice; they will be replaced with real lessons.
