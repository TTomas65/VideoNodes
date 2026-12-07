# VideoNodes

**VideoNodes is an open-source project in active development.** It is a node-based workspace for creating animated presentation videos, titles, and motion graphics in the browser. Connect text, backgrounds, transitions, and sound on a React Flow canvas, preview the sequence, and export a video.

[**Try VideoNodes online**](https://present-fflow.spectacularnarwhal10.chatgpt.site/)

The core workflow below is available on the `main` branch. The screenshots use the **0.35 development workspace**. Features marked **0.35 development** may appear there before they reach GitHub or the hosted demo.

![The English VideoNodes workspace showing connected Text, Background, FFmpeg Render, and Video player cards](docs/screenshots/workspace.jpg)

## Install and run locally

Install **Node.js 22** with npm and Git. Clone the repository, then start the development server.

```bash
git clone https://github.com/TTomas65/VideoNodes.git
cd VideoNodes
npm ci
npm run dev
```

Open the address printed by Vite, normally `http://127.0.0.1:5173`. Leave the terminal running while you use the editor. Press `Ctrl+C` to stop it.

To build and test a production bundle locally:

```bash
npm run build
npm run preview
```

Vite writes the site to `dist/`. The build includes the encoder assets it needs to serve alongside the editor. The browser loads the appropriate encoder on the first export in each format, so the first render can take longer. Use the local preview server to test the build and serve the full `dist/` directory on an HTTPS static host to deploy it.

In the right-hand **Properties → System settings → Language** menu, select **English** or **Magyar** (Hungarian). Hungarian is the initial default. **Browser capabilities** tests WebGL, WebGL 2, and WebGPU, and shows compatibility details and information from the latest render. Some generated backgrounds require WebGL or WebGL 2. Use that panel and the warnings on cards to see what the current browser can run.

## Make your first video

1. Open **Sample** to see a Text card wired to **Scene 01**, a Background card wired to the renderer, and a Video player connected to its output.
2. Change the text in the Text card or open **Edit text**. Use **Preview** to check the animation.
3. Use **Edit background** to select a gradient, a generated pattern, or an uploaded image.
4. Open **Edit videos** on the FFmpeg Render card to preview the sequence or adjust its timing on the timeline.
5. Select **Start rendering**. When the video is ready, play it, turn on repeat, or download it from the Video player card.

The starter project uses **MP4 (H.264), 1920 × 1080, 30 fps, and Balanced quality**. Each connected scene gets its length from its source and timeline settings.

## Canvas and cards

Click or drag a card from the library to add it. Drag between compatible output and input ports to connect cards. Drag a card by its header to move it and use its bottom-right corner to resize it. Click the midpoint of a connection to reveal its delete command, or select a card or connection and press `Delete`.

Use the minimap, canvas search, zoom, and fit controls to navigate a large graph. Auto-arrange aligns cards to the grid and lays out each group before positioning it on the canvas. You can group a marquee selection of cards and give the group a name and a translucent color. The connection control switches between curved cables and right-angle routing. Highlights travel along active connections during live preview and rendering.

**Expanded panels** controls the sidebars and console together. **Full view** gives the canvas almost the entire screen and keeps essential controls in a compact top bar.

## Text and animation

![The text editor with its caption preview, editing toolbar, and animated motion presets](docs/screenshots/text-animation.jpg)

**Edit text** supports up to 20,000 characters, including multiple lines. Select part of a word or any other span to change its font, size, color, or style. Paragraph alignment applies to the selected paragraphs, or to the whole caption when there is no selection. Font sizes are expressed in pixels relative to a Full HD frame. Built-in styles cover headings, lower thirds, and other common presentation layouts.

- **Fonts and colors.** Live side panels let you try fonts and colors before applying them. Inter ships with the app, and the default font selector uses Google Fonts. The local server can also list installed fonts on supported Windows and Linux setups. A project stores a font reference, so a custom local font also needs to be installed on other machines that use it. The shared palette supports a hue wheel, HEX and RGB fields, shade swatches, and a gradient generator.
- **Position.** Choose an anchor on the frame, adjust horizontal and vertical offsets, and set rotation or perspective tilt. **Reset position** restores the offsets, rotation, and tilt for the current anchor. The credits scroll can follow the caption’s rotation and perspective.
- **Timing.** Set an entrance, a middle phase, and an exit independently. The default entrance lasts 1.2 seconds. For a middle effect, set its animation length and optionally hold the finished caption for the rest of the middle phase. A 2-second effect and a 5-second middle phase yield 3 seconds of hold. The preview uses the sum of the active phases. **Full animation** plays the entire caption. **Effect animation** isolates the selected phase.
- **Motion.** Browse animated samples for slides, fades, bounces, credits, glows, particle effects, and more. Each effect exposes its relevant controls, such as intensity, easing, direction, or the number of waves.

**0.35 development.** Choose between displaying all lines together, revealing lines one after another with a configurable delay, or showing one line at a time in the same position. Single-line playback has its own hold timing and uses the selected middle and exit effects. Additional options include a bidirectional typewriter with a configurable cursor, 3D rotations with different axes and travel paths, write-on reveals, overshoot, glitch, and light sweeps.

## Backgrounds

![The background editor with an animated amethyst pattern and thumbnails for procedural designs and Vanta.js effects](docs/screenshots/generated-backgrounds.jpg)

Connect a Background card to the renderer for a shared background. Connect one directly to a Text card to override the shared background for that scene. A scene without either connection uses black. You can also render a shared background on its own.

| Mode | What you can edit |
| --- | --- |
| **Image upload** | Import a browser-readable image up to 25 MB. Adjust fit, position, zoom, opacity, and the color behind it. |
| **Gradient and animation** | Build a linear or radial gradient with up to five stops, or choose a preset. Keep it still or animate it with rotation, drift, or pulse. |
| **Generated patterns** | Explore procedural designs, Gradient Lab-inspired styles, and supported Vanta.js effects. Adjust the settings each pattern exposes, such as colors, speed, scale, distortion, lighting, and the starting phase. |

Save settings within each mode and reload them from the background editor. The card-header library opens installable background extensions. See the [extension format and bundled examples](presets/extensions/background/README.md).

**0.35 development.** Image effects include looping zoom and waves, lighting and color modulation, monochrome sweeps, glints, selective blur, and animated line grids. A grid can also cycle through cells that fade into monochrome and black before recovering. The pattern library includes additional WebGL-based designs with their own controls.

## Scenes, transitions, and audio

![The video editor with two scene tracks, a transition, an audio waveform, a time ruler, and source cards](docs/screenshots/video-timeline.jpg)

The FFmpeg Render card starts with four numbered scene inputs and one audio input. Use the **+** controls to add more. Connect Text cards to the scene inputs. The renderer follows their numeric order and skips empty inputs.

Connect a Transition card to the numbered transition port between scenes. Use **Edit transitions** to compare animated A/B examples such as dissolve, spin, shatter, and page turn. Adjust the duration from 0.1 to 5 seconds and tune the effect’s direction, easing, or other controls. The transition overlaps the outgoing and incoming scenes, which reduces their combined running time.

In **Edit videos**:

- Double-click a scene thumbnail to start playback from that scene. Scrub the time ruler, zoom into the timeline, or scroll horizontally. Use the arrow beside any connected source to open its card editor.
- Extend the end of a scene to keep its background on screen. Reposition a transition within its available span and align the following scene with the overlap.
- Connect an **Audio** card and upload a file in **Edit audio**. Use the card’s player to listen and seek. Browser decoding support determines which file formats can be used.
- Select an audio clip on the timeline to split it at the playhead, remove a section, move a segment into a free part of the track, or apply fade-in and fade-out. Waveforms show the recorded signal, and the level meter follows playback.

## Rendering and playback

| Setting | Options |
| --- | --- |
| Format | MP4 (H.264) or WebM (VP9) |
| Resolution | 1280 × 720, 1920 × 1080, 3840 × 2160, 1080 × 1920 portrait, or 1080 × 1080 square |
| Frame rate | 24, 25, 30, or 60 fps |
| Quality | Quick preview (CRF 26), Balanced (CRF 20), or Studio quality (CRF 15) |

The blue bars show progress for individual scenes and the full export. Rendering happens in the browser using WebAssembly encoders. High resolutions, long timelines, and complex effects take more memory and time. The Video player shows the live timeline before export and the finished video after rendering. Use its controls to seek, loop, enter fullscreen, or download the file.

## Projects, presets, and storage

**Save** creates a portable project JSON file with a canvas thumbnail. **Import project** opens a visual gallery with the starter project and available saves. You can also open a specific JSON file. Project files carry the graph, settings, and embedded project media such as imported backgrounds and audio. Rendered video is downloaded separately from the Video player.

Under **System settings → Save and restore**, use **Choose folder** to grant access to a local folder if your browser supports it. The browser remembers the selected folder and may ask you to renew access. With no folder selected, the app uses the browser’s download flow. Use **Import folder** or **Import files** in the appropriate gallery to load files manually when direct folder access is unavailable. Projects and presets are handled locally, including when you use the hosted editor.

- **Built-in and personal presets.** The app ships with a [bundled library](presets/bundled/README.md). Each gallery shows the types it can use. The common `.videonodes.json` format identifies the document type in both the filename and the JSON header, so you can keep several types in one folder and share individual files.
- **Legacy local saves.** When running the local server, older project saves in `backups/saves/` and older text presets in `presets/text/` can still be opened.
- **0.35 development.** **Save text block** stores the text and its formatting. **Save settings** captures the complete text animation, including its phases and tuning. Both support saving a new file or overwriting a selected personal save. The trash control removes a personal save after confirmation when the app has write access to its directory. The text library also accepts declarative text-style and keyframe animation extensions as `.text-extension.videonodes.json` files.

## AI image generation · 0.35 development

![The AI Image Generation editor showing the prompt, aspect ratio and image format controls, reference area, and style presets](docs/screenshots/ai-image-editor.jpg)

Open **System settings → Manage AI connections** and select a provider and default model. With [OpenRouter](https://openrouter.ai/), enter your own API key and choose an image-capable model. With [T3 Code](https://github.com/pingdotgg/t3code), pair with a running T3 Code service and choose one of its configured providers. The connector lists Claude Code, Codex, Cursor, OpenCode, Grok Build, Antigravity, Kiro, Pi, Muse Code, and fx. Availability depends on your T3 Code installation, account, and provider.

Add an **AI Image Generation** card and open **Generate images**. Enter a prompt or pick a localized style preset, drop in reference images if the model accepts them, and choose an aspect ratio and output format. Select and download a result, or wire it into a background connection. You can also connect the result to a Background card in image mode and use that card’s background controls.

T3 Code generation needs an Editor or Full access pairing and a provider session that can return a generated image. Model capabilities and any charges are determined by the provider. Prompts and reference images are sent to the configured AI service when you request generation. Connection credentials are stored separately from project files.

## Libraries and project status

VideoNodes uses [React Flow](https://reactflow.dev/) for the canvas, [ffmpeg.wasm](https://ffmpegwasm.netlify.app/) for MP4 encoding, [LibAV.js](https://github.com/Yahweasel/libav.js) for WebM encoding, and [Vanta.js](https://www.vantajs.com/) for selected procedural backgrounds. [Gradient Lab](https://www.thesmallsquare.com/tools/gradient-lab) inspired several gradient patterns.

The application is evolving, and the hosted demo can lag behind development. The repository currently has no standalone project license file. Dependencies carry their own licenses.
