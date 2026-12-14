<!-- markdownlint-disable MD024 -->

# Changelog

All notable changes to this project will be documented in this file.

## 26.12.2 - 2026-12-14

### <!-- 3 -->📚 Documentation

* **readme**: Add the mabyte logo

## 26.12.1 - 2026-12-14

### <!-- 0 -->🚀 Features

* **pages**: Publish the app on GitHub Pages
  Each release also publishes dist/index.html to the orphan gh-pages
  branch, served at https://bigbrozer.github.io/mabyte/. The README gets
  a quick start using the online version and a self-host section.

## 26.12.0 - 2026-12-14

### <!-- 0 -->🚀 Features

* **docker**: Label the image with the mabyte name and description
  Set the OCI title and description labels in the Dockerfile and in the CI/CD metadata, and the Docker Hub short description on release.
* **home**: Always start on the home page
  A reload no longer reopens the last map: saved maps are listed on the home page.
* **home**: Go back to the home page from the logo
  The map is unloaded but stays saved, with its highlights.
* **home**: Rename the app to mabyte and add a welcome hero
  The welcome screen shows the mabyte wordmark, the tagline and the main features. The browser storage keeps its diskmap prefix so saved maps are kept.
* **release**: Add git workflow
  * Inherited from <https://github.com/bigbrozer/comfyture>
* **style**: Switch to tailwind
* **ui**: Open "Make a tree.json" from a modal in the header
  A new "Make a map" button replaces the footer. The modal can open the file picker directly.

### <!-- 1 -->🐛 Bug Fixes

* **map**: Ignore map shortcuts while a dialog is open
  Esc or Backspace in a sheet no longer moves the map up one folder.
* **ui**: Fit the side sheets and the modal on small screens
  Sheets go full width on phones, titles shrink, saved-map actions stack, and the modal keeps its buttons visible while its content scrolls.

### <!-- 3 -->📚 Documentation

* **readme**: Add the mabyte tagline
  Map your bytes from tree's JSON files. Also set as the package description.
