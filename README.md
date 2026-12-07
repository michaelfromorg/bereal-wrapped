# BeReal Wrapped

**NOTE:** This started as a fork of [BeReel](https://github.com/theOneAndOnlyOne/BeReel); please go give the original creator a star!

Miss the time-lapse recap feature from BeReal? BeReal Wrapped turns a year of your BeReals into a video synced to a song.

## Status

Being rebuilt. The old version logged into BeReal through a third-party unofficial API that no longer exists, and rendered videos on a server that has since been shut down.

The new version:

* reads the official BeReal data export ("Download my data" in the app), so no login or unofficial API is involved
* renders the video entirely in your browser with [ffmpeg.wasm](https://ffmpegwasm.netlify.app/); your photos never leave your machine
* is a static site hosted on GitHub Pages at [bereal.michaeldemar.co](https://bereal.michaeldemar.co)

## Development

```bash
cd client
npm install
npm start
```

## License

Distributed under the MIT License. See `LICENSE` for more information.
