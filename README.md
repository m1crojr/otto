# Otto

A voice-driven desktop assistant for Windows. You talk, it answers, and it gets real work done in the background using your own Claude Code sign-in.

![The Otto dashboard, with an email draft waiting for approval](docs/dashboard.png)

## What it does

- **Talks with you.** Press **Talk** and speak. You can interrupt it, and it keeps chatting while tasks run.
- **Does real tasks.** It drafts emails, edits Google Docs and Sheets, checks your calendar, searches the web, and works with files. Up to four tasks run at once.
- **Asks first.** Anything that changes, sends or runs something shows an approval card with the full details. You approve by clicking, never by voice.
- **Two modes.** Otto handles the office. Momo handles daily life. Each has its own voice, colours and conversation.
- **Shrinks to a widget.** The **Widget** button turns it into a small floating orb that shows how many approvals are waiting.

<img src="docs/widget.png" width="120" alt="The floating widget">

## What you need

- Windows 11 and a graphics card that supports WebGPU (built and tested on an RTX 4060)
- [Node.js](https://nodejs.org) 22 or newer
- [Claude Code](https://code.claude.com/docs) and a paid Claude plan
- About 3 GB of free space while building. The finished app is about 1 GB.

## Set up

```powershell
npm install -g @anthropic-ai/claude-code
npm install
npm run setup
npm run build
```

`npm run setup` downloads the speech models (about 740 MB) and checks that each file is exactly the one Otto was built with. They are not stored here because GitHub limits files to 100 MB.

The app is then at `dist\Otto-win32-x64\Otto.exe`. Keep it in its folder, because it needs the files beside it. Open it and press **Sign in to Claude** if asked.

To run it without building, use `npm start`. To run the tests, use `npm test`.

Gmail, Google Calendar, Drive, Docs and Sheets work if they are connected in your Claude account settings.

## Using it

| Do this | To |
|---|---|
| Press **Talk** | Start a voice conversation. The first start takes about 12 seconds. |
| Type in the box | Start a task without voice |
| Press **Ctrl + Alt + J** | Hide Otto or bring it back |
| Press **Open files** | See the files it made, in the `Otto` folder in your user folder |

Use headphones at first. Otto may hear itself through speakers.

## Privacy and safety

- Speech recognition and the voices run on your PC. Your audio is not uploaded. The words you say are sent to Claude.
- The window that handles sound has no internet access.
- These run without asking: web searches, simple look-only commands, and reading Gmail, Calendar, Drive, Docs and Sheets.
- Read each approval card in full, especially when a task involves emails or web pages, because those can contain misleading instructions.
- If you add "always allow" rules to Claude Code, Otto follows them too.

## Limits

- It works only while the PC is on and Otto is open.
- Speech recognition is English only.
- It does not know what Claude or Claude Duet remember about you.
- It uses your Claude plan's usage limits. This is for personal use: Anthropic does not allow apps for other people to run on a personal plan.
- Approvals use a Claude Code connection that is not officially documented, so an update to Claude Code could break it.
- Windows' ransomware protection may stop it saving in Documents, Desktop or Pictures.

## How it is built

| File | Job |
|---|---|
| `main.js`, `preload.js` | The app window, the widget and messages between them |
| `claude.js` | Runs Claude Code for tasks and for the live conversation, and handles approvals |
| `app.js`, `index.html`, `style.css` | The dashboard |
| `core.js`, `widget.html`, `widget.js` | The animated orb and the floating widget |
| `logic.js` | Task states, and turning Claude's reply into speech and tasks |
| `voice-window.js`, `voice/` | The hidden window that listens and speaks |
| `get-models.js` | Downloads the speech models |
| `test.js`, `fake-claude.js` | Tests, with a stand-in for Claude |

Speech uses [Whisper](https://huggingface.co/onnx-community/whisper-small.en) to listen, [Kokoro](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) to speak and [Silero VAD](https://huggingface.co/onnx-community/silero-vad) to notice when you are talking. `voice/vendor` holds copies of kokoro-js 1.2.1 and Transformers.js 3.8.1 (both Apache-2.0), with the ONNX Runtime files that come with them.
