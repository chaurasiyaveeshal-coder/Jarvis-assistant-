# JARVIS setup guide

JARVIS is a website that installs on your phone like an app. You need two things:

- **Part A, put the app online (required).** About 10 minutes. Free.
- **Part B, turn on the AI assistant (optional).** About 15 minutes. The free tier of Google Gemini is enough.

Everything except the AI chat works without Part B.

Screen names on Cloudflare, GitHub and Google change now and then. If a button is named slightly differently, pick the closest one.

---

## Part A: Put the app online

The app is the folder called `app`. You will upload what is inside it, not the folder itself. `index.html` must be at the top level.

### Option 1: GitHub Pages (works from a phone)

1. Create a free account at github.com.
2. Create a new **public** repository, for example `jarvis`.
3. Open the repository, then **Add file > Upload files**. Select every file inside the `app` folder (about 20 files), then commit. On a phone, switch Chrome to "Desktop site" if the upload button is missing.
4. Go to **Settings > Pages**. Under "Build and deployment", choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
5. After 1 to 2 minutes your app is at `https://YOUR-USERNAME.github.io/jarvis/`.

The repository is public, so anyone can read the app code. Your data is not in it, because your data stays on your phone.

### Option 2: Cloudflare Pages (easiest from a computer)

1. Create a free account at dash.cloudflare.com.
2. Go to **Workers & Pages > Create > Pages > Upload assets**.
3. Name the project, then upload the contents of the `app` folder and deploy.
4. Your app is at `https://PROJECT-NAME.pages.dev`.

### Install it on your phone

1. Open your app address in **Chrome** on the OPPO.
2. Wait 5 seconds so the offline files download.
3. Tap the **three dots menu > Install app** (or **Add to Home screen**).
4. Open it from the new JARVIS icon. It now works with no internet.

### Important: where your data lives

Your data is stored inside Chrome on this phone, tied to this exact web address.

- If you open the app at a different address, you will see an empty app.
- If you clear Chrome's site data, or reset the phone, **the data is erased**.
- So: **Settings > Download backup** once a week. The app reminds you. Save the file to Google Drive or send it to yourself.

---

## Part B: Turn on the AI assistant (optional)

The AI key must never be inside the app, because anyone could copy it. So the app talks to a tiny private server (a Cloudflare Worker). The key lives only there.

### B1. Get an AI key

1. Go to **aistudio.google.com/apikey** and sign in with Google.
2. Tap **Create API key** and copy it. Treat it like a password.

Google's free tier may use your prompts to improve its products. JARVIS never sends journal text, only a summary of missions, goals, habits, events and stats, plus the optional "About you" note you write yourself.

### B2. Create the server

1. In dash.cloudflare.com, go to **Workers & Pages > Create > Create Worker**. Name it `jarvis-ai` and **Deploy**.
2. Tap **Edit code**, delete everything, paste the full contents of `worker/worker.js`, and **Deploy** again.
3. Open the Worker's **Settings > Variables and Secrets** and add these.

| Name | Type | Value |
|---|---|---|
| `AI_BASE_URL` | Text | `https://generativelanguage.googleapis.com/v1beta/openai` |
| `AI_MODEL` | Text | `gemini-3.8-flash` |
| `ALLOWED_ORIGIN` | Text | Your app address with no path and no trailing slash. For GitHub Pages: `https://YOUR-USERNAME.github.io`. For Cloudflare: `https://PROJECT-NAME.pages.dev` |
| `AI_API_KEY` | **Secret** | The key from B1 |
| `JARVIS_PASSCODE` | **Secret** | A long password you invent. This stops strangers using your server. |

4. Deploy again. Copy the Worker address, which looks like `https://jarvis-ai.YOURNAME.workers.dev`.

If the model name is rejected later, open ai.google.dev/gemini-api/docs/models, pick a current Flash model, and change `AI_MODEL`.

Other providers work too, as long as they are "OpenAI-compatible". For OpenAI use `https://api.openai.com/v1` and a model such as `gpt-4o-mini`. For OpenRouter use `https://openrouter.ai/api/v1`.

### B3. Connect the app

1. In JARVIS, open **Jarvis > Connection**.
2. Paste the Worker address and your passcode. Optionally write a few lines in "About you", such as your exam, dates and weak subjects.
3. Tap a shortcut such as **Plan my day**.

When Jarvis suggests tasks or goals, they appear as cards. Nothing is created until you tap **Approve**.

---

## Updating the app later

The app caches its files so it can work offline. After you change any file:

1. Open `sw.js` and change `const VERSION = 'jarvis-v1'` to `'jarvis-v2'` (then v3, and so on).
2. Re-upload the changed files.
3. Open the app, close it fully, and open it again. The new version loads.

Your data is not affected by updates.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Could not reach the assistant server" | The Worker address is wrong, or `ALLOWED_ORIGIN` does not exactly match your app address (check `https`, spelling, no trailing `/`). |
| "Wrong passcode" | The passcode in Connection differs from the `JARVIS_PASSCODE` secret. |
| "AI provider error 400/404" | `AI_MODEL` is not a valid model name. Check the provider's model list. |
| "AI provider error 429" | Free limit reached. Wait a few minutes. |
| Install option missing in Chrome | Make sure the address starts with `https://` and reload once. |
| App looks old after an update | You did not change `VERSION` in `sw.js`. |
| Everything is empty | You opened a different address than before, or site data was cleared. Import your latest backup in Settings. |

## Run it on a computer for testing

From the project folder: `python3 -m http.server 8000 -d app`, then open `http://localhost:8000`. (`localhost` is allowed to install and use offline mode without https.)
