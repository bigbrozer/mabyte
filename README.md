<h1 align="center">
  <img src=".readme/logo.webp" alt="mabyte" width="600">
</h1>

<p align="center"><strong>Map your bytes from tree's JSON files.</strong></p>

---

mabyte is an offline disk usage map. Open a `tree -J` listing of any disk or folder and explore it as a treemap or a sunburst, with a folder tree, search, a breakdown by file type and the largest files. Highlight files and folders, then export them as CSV.

Everything runs in your browser. The listing never leaves your computer: there is no server-side code and no network request, and the maps you open are kept in your browser storage.

The app is available in English and French.

## Quick start

1. Make a listing of the folder you want to map:

   ```sh
   tree -J -s --du -a -x /home > home-$(date +%F).json
   ```

   - `-s --du` adds sizes (without them, every size is 0);
   - `-a` includes hidden files;
   - `-x` stays on one file system;
   - use `sudo` to read system folders.

2. Open **<https://bigbrozer.github.io/mabyte/>** and drop the JSON file on the page.

The online version is the same static file as the release: the listing is read by your browser and never uploaded. Maps saved there are kept apart from the ones saved in the downloaded file or on your own server, because each address has its own browser storage.

## Use it offline

Download `mabyte.html` from the [latest release](https://github.com/bigbrozer/mabyte/releases/latest) (or build it with `task dist`), and open it by double-clicking. It works from `file://`, with no installation and no network.

## Self-host

The Docker image serves the same single file with [Caddy](https://caddyserver.com/), as a non-root user, on port `8080`:

```sh
docker run --rm -p 8080:8080 bigbrozer/mabyte
```

Then open <http://localhost:8080>. For a permanent setup, use [compose.yaml](https://github.com/bigbrozer/mabyte/blob/main/compose.yaml): it runs the container read-only, with no capabilities.

The page is served with a strict Content-Security-Policy (`connect-src 'none'`). Your browser itself blocks any request the page would try to make, so the listing can't leave it. GitHub Pages can't send these headers: only the image does.

Image tags:

| Tag          | What it is                                                                                  |
|--------------|---------------------------------------------------------------------------------------------|
| `latest`     | The latest release                                                                          |
| `YY.M.MICRO` | A release ([CalVer](https://calver.org/), e.g. `26.12.0`)                                   |
| `YY.M`       | The latest release of that month                                                            |
| `pr-<N>`     | The build of pull request `<N>` from a branch of this repository, to test it before release |

## Contributing

See [CONTRIBUTING.md](https://github.com/bigbrozer/mabyte/blob/main/CONTRIBUTING.md) and the [changelog](https://github.com/bigbrozer/mabyte/blob/main/CHANGELOG.md).
