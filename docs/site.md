# The public website

The website is live at <https://fire-together.vercel.app>.

Fire Together can run as a website with no server. [vercel.json](../vercel.json) builds it on
[Vercel](https://vercel.com) (the free Hobby plan is enough), and any static host can serve the same folder.

## How it works

`scripts/build-site.sh` downloads GPT-2 small and DeiT-tiny, runs them once on the bundled examples, and writes the
page and the results to `dist/`. Visitors only download files. Nothing is committed: every deploy rebuilds the site.

The website shows the four text examples and three images. Visitors can't run their own text or upload an image,
because that needs the Python server. The page hides those controls when there is no server.

## Build and preview locally

```bash
bash scripts/build-site.sh                 # needs uv
python -m http.server -d dist 8000         # then open http://localhost:8000
```

CI builds the site on every pull request (job `site`) and keeps it as an artifact for a week.

## Connecting Vercel (one time)

1. Sign in at [vercel.com/new](https://vercel.com/new) with your GitHub account.
2. Click **Import** next to `fire-together`. If it isn't listed, click **Adjust GitHub App Permissions** and give Vercel
   access to the repository.
3. Leave every setting as it is, including **Root Directory**: `vercel.json` sets the build command and the output
   folder. Pick a project name (it becomes part of the address) and click **Deploy**.
4. Every push to `main` then updates the site, and every pull request gets its own preview link.

If a build fails with `HTTP Error 429`, Hugging Face limited the download. The script tries four times; if all fail,
the last working version stays online and you can press **Redeploy** later.
