My expenses - static site for GitHub Pages
==========================================

Files in this folder (upload all of them, not the folder itself):
  index.html   the page
  main.js      the app
  base.css     styles
  extra.css    small style additions

No expense data is in these files. The page asks for a Google API key
once, keeps it in the browser, and reads the sheet live from then on.

Publish on GitHub Pages
-----------------------
1. github.com -> New repository. Name it expenses, set it Public, Create.
2. On the empty repository page click "uploading an existing file".
3. Drag these files (index.html, main.js, base.css, extra.css, README.txt)
   into the upload box, then Commit changes.
4. Settings -> Pages -> Build and deployment
   Source: Deploy from a branch
   Branch: main   Folder: / (root)   -> Save
5. Wait one to two minutes. The site is at
   https://<your-github-username>.github.io/expenses/

Updating later: upload the changed files again and commit; Pages redeploys
in about a minute. If you change the repo name, the URL changes with it.
