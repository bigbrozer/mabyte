# Contributing guide

## Overview

I welcome contributions to the project. Follow these guidelines to help ensure your contributions are accepted and maintain the project's quality.

This project is using [Task](https://taskfile.dev/) as the task runner. Refer to the `Taskfile.yml` or run `task -l` once installed. Read [AGENTS.md](AGENTS.md) for how the app is built and the rules it follows.

## Prepare your environment

1. **Install ASDF**
   * Follow [installation instructions](https://asdf-vm.com/guide/getting-started.html) to setup `asdf`.

2. **Plugin installation**
   * Install the needed plugins (listed in `.tool-versions`):

     ```bash
     asdf plugin add nodejs
     asdf plugin add task
     asdf plugin add git-cliff
     ```

3. **Install tools**
   * Install all tools using versions in `.tool-versions`, then the npm dependencies:

     ```bash
     asdf install
     npm install
     ```

You're ready to continue !

## Getting Started

1. **Discuss changes**
   * Before submitting new changes, discuss them by submitting [a new issue](https://github.com/bigbrozer/mabyte/issues/new).

2. **Fork the Repository:**
   * Go to the [repository on GitHub](https://github.com/bigbrozer/mabyte).
   * Click on the "Fork" button to create a copy of the repository in your GitHub account.

3. **Clone the Forked Repository:**
   * Open your terminal or command prompt.
   * Clone the forked repository to your local machine:

     ```bash
     git clone <fork_url>
     cd mabyte
     ```

4. **Create a New Branch:**
   * Create a new branch for your feature or bug fix:

     ```bash
     git checkout -b feature/your-branch-name
     ```

5. **Make Your Changes:**
   * Make your changes to the project files.

6. **Commit Your Changes:**
   * Add your changes to the staging area:

     ```bash
     git add .
     ```

   * Commit your changes with a [conventional commit](https://www.conventionalcommits.org/en/v1.0.0/#summary) message:

     ```bash
     git commit -m "feat(tree): my new feature"
     ```

   * Every commit must be conventional: the changelog is generated from them by [git-cliff](https://git-cliff.org/) (`cliff.toml`), which rejects any other format.
   * Only `feat`, `fix`, `doc`, `perf`, `refactor`, `style`, `test` and `revert` appear in the changelog. Use `chore(<scope>)` for everything else (CI, tooling, releases), e.g. `chore(ci): cache npm`. A type with no changelog group (such as a bare `ci:`) would show up under an empty heading.

7. **Push Your Changes:**
   * Push your changes to your forked repository:

     ```bash
     git push origin feature/your-branch-name
     ```

## Test your changes

1. **Run the app**
   * Run `task dev` for the dev server with live reload.
   * Run `task dist` to build `dist/index.html`, and open it from `file://`: it is the file users get, and it must work offline.

2. **Run the Docker image locally**
   * Run `task tests` to build the image (`bigbrozer/mabyte:latest`) and run it with docker compose.
   * Open your browser on [http://localhost:8080](http://localhost:8080).

See the checklist in [AGENTS.md](AGENTS.md#testing) before submitting.

## Submitting a Pull Request

1. **Create a Pull Request:**
   * Go to your forked repository.
   * Click on the "Pull Requests" tab.
   * Click on "New Pull Request".
   * Select the base branch as `main`.
   * Select the branch you created (`feature/your-branch-name`).
   * Write a clear and concise title for your pull request and provide a detailed description of your changes.

2. **Test the image:**
   * CI builds the image of every pull request to check it. On your first pull request, the CI run waits until I approve it.
   * A pull request from a fork is built but not published (forks get no Docker Hub credentials). Test it locally on <http://localhost:8080/>:

     ```bash
     task tests
     ```

   * Only pull requests from branches of this repository are published, as `bigbrozer/mabyte:pr-<N>`:

     ```bash
     docker run --rm -p 8080:8080 bigbrozer/mabyte:pr-<N>
     ```

3. **Review and Edit:**
   * I will review your pull request. I may provide feedback or request changes.
   * Edit your changes as needed and push them to your branch:

     ```bash
     git push origin feature/your-branch-name
     ```

4. **Resolve Conflicts:**
   * If there are conflicts, resolve them and push the changes again:

     ```bash
     git push origin feature/your-branch-name
     ```

5. **Merge the Pull Request:**
   * Once the pull request is approved and all conflicts are resolved, I will merge it into the `main` branch.

## Contributing Guidelines

* **Keep Changes Small:** Keep each pull request focused on a single change or fix.
* **Document Your Changes:** If you introduce new features or changes, document them in the project's README.
* **Test Your Changes:** Ensure that your changes do not break existing functionality and that all tests pass.
* **Respect Others:** Be respectful and considerate of other contributors and author.

## Releasing

Releases use [CalVer](https://calver.org/) `vYY.M.MICRO` (`MICRO` is reset every month), computed by `scripts/next-version.sh`. In Claude Code, `/release` does steps 1 to 3.

1. Create `release/<VERSION>` and run `task preview-changelog` to preview the next changelog.
2. `task bump` to update `metadata.env` and `CHANGELOG.md`, and commit them. You can defer it to test the PR image first.
3. Push and open the pull request "Prepare release v<VERSION>", with the changelog section as its body. Test the `pr-<N>` image.
4. After the merge, on `main`: `task tag` to create the annotated tag, then `git push origin --tags` to trigger the CD workflow. It publishes the `<VERSION>`, `<YY.M>` and `latest` images, the Docker Hub README and the GitHub release.
