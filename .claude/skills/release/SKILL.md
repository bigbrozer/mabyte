---
name: release
description: Prepare a new mabyte release - create the release branch, optionally bump the version, and open the "Prepare release" pull request.
disable-model-invocation: true
allowed-tools: Bash(scripts/next-version.sh), Bash(task bump), Bash(task preview-changelog), Bash(git status:*), Bash(git log:*), Bash(git diff:*), Bash(git switch:*), Bash(git push:*), Bash(gh pr create:*), Bash(gh pr edit:*), Bash(gh pr view:*)
---

# Prepare a release

Versions are CalVer `vYY.M.MICRO` (e.g. `v26.12.2`). `MICRO` resets every month. Always get the version from `scripts/next-version.sh`. Never build it by hand. Below, `<VERSION>` is that output without the leading `v` (e.g. `26.12.2`).

## 1. Preflight

- `git status --porcelain` must be empty. If it is not, stop and ask the user to commit or stash.
- Run `scripts/next-version.sh` and note `<VERSION>`.
- Show `git log --oneline main..HEAD`, the commits going into this release. If there are none, stop: there is nothing to release.
- Run `task preview-changelog`. If the section for `<VERSION>` is empty (only `chore` commits), tell the user: the release would have no changelog entries. Ask whether to go on.

## 2. Create the release branch

Create it from the current branch (usually `features/next`):

```sh
git switch -c release/<VERSION>
```

## 3. Bump the version (or defer it)

Recommend one option to the user (AskUserQuestion) based on the commits:

- **Bump now (`task bump`)**: recommended for small or low-risk changes. It sets `MABYTE_VERSION` in `metadata.env`, regenerates `CHANGELOG.md`, and commits `chore(release): prepare for v<VERSION>`.
- **Skip for now**: recommended when the changes need testing first (build changes, Docker or Caddy changes, big UI changes). CI builds and pushes `bigbrozer/mabyte:pr-<N>` for the PR, and the user tests that image before the bump. The bump is done later on the branch, before merging.

`task bump` refuses a dirty repo.

## 4. Push and open the PR

```sh
git push -u origin release/<VERSION>
task preview-changelog
```

The PR body is the output of `task preview-changelog`, **starting at the `## <VERSION> - <date>` heading** to the end. Drop everything before it: the markdownlint comment, `# Changelog` and the intro sentence. Keep the rest exactly as printed, including the `<!-- N -->` group markers.

Then add a short "Test this release" section at the end of the body:

```markdown
### Test this release

CI publishes the image of this PR as `bigbrozer/mabyte:pr-<N>`:

    docker run --rm -p 8080:8080 bigbrozer/mabyte:pr-<N>

Then open <http://localhost:8080>.
```

Open the PR against `main`, passing the body through a file in the scratchpad to keep the formatting. Create the PR first, then fill `<N>` in the body with the number `gh` returns (`gh pr edit <N> --body-file …`):

```sh
gh pr create --base main --head release/<VERSION> \
  --title "Prepare release v<VERSION>" \
  --body-file <scratchpad>/pr-body.md
```

## 5. Report

Tell the user:

- the PR URL, and the `pr-<N>` image to test once CI is green
- whether `task bump` was run or deferred. If deferred, remind them to run `task bump` on `release/<VERSION>` and push before merging.
- after the merge: `git switch main && git pull`, then `task tag`, then `git push origin --tags`. The tag starts the CD workflow: Docker Hub image `<VERSION>`, `<YY.M>` and `latest`, Docker Hub README, GitHub release.
