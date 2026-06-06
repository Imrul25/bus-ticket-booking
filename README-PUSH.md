# Push this project to GitHub (excluding archive-static)

This repository already contains the source code for the Bus Ticket app. To push it to GitHub while excluding the `archive-static/` folder, follow these steps locally.

1. Create a new repository on GitHub (do not initialize with README/LICENSE). Note the repository URL (e.g. `https://github.com/<you>/<repo>.git`).

2. In your project folder run these commands:

```bash
# Initialize a new git repo (if not already initialized)
git init

git add .
# Verify that archive-static is excluded
git status --short

# Commit
git commit -m "Initial commit: Bus Ticket app (archive-static excluded)"

# Add remote (replace with your repo URL)
git remote add origin https://github.com/<you>/<repo>.git

# Push to GitHub (main branch)
git branch -M main
ngit push -u origin main
```

3. If you prefer to use the GitHub CLI (`gh`), after creating the repo on the website you can run:

```bash
# Create GitHub repo and push
gh repo create <you>/<repo> --public --source=. --remote=origin --push
```

Notes:
- `.gitignore` already added to exclude `archive-static/`.
- If your repo is already initialized and has commits, skip `git init` and adjust push command.
- If you need to include a subset of files from `archive-static`, move them into `public/` (or a smaller folder) and commit those.

If you want, I can also:
- Create a `README.md` (project documentation) in the repo.
- Create a small `LICENSE` file.
- Show exact commands for Windows PowerShell.
