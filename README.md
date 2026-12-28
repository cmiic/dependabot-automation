# Dependabot Automation

Two GitHub Actions for a Dependabot auto-merge policy:

- `merge/` evaluates Dependabot pull requests when they open or change, and writes an approval signal tied to the head SHA
- `cron/` re-checks approved PRs on a schedule and merges them once they have spent the quarantine period approved

Responsibilities are split so the PR action owns the semver/lockfile/file-surface checks (where base and head SHAs are known) and the cron action only decides when to merge already-approved candidates.

## Policy

By default the PR action does the following. [Rejection reasons](#rejection-reasons) lists what each rejection means and what to do about it.

- only acts on `dependabot[bot]` pull requests
- allows `github_actions`, `npm_and_yarn`, `devcontainers`, `docker`, `docker_compose`, `uv`, and `pip`
- allows only semver `patch` and `minor` updates
- judges an update by the release the pull request contains now. Dependabot can move an open pull request to a newer release, on its own schedule, on `@dependabot rebase` or on `@dependabot recreate`, and leave the `updated-dependencies` block of the commit message as it was when the pull request was opened ([dependabot/dependabot-core#16921](https://github.com/dependabot/dependabot-core/issues/16921)); `dependabot/fetch-metadata` then still reports the old version and its update type. Where that block and the description in the same commit message (`Bumps x from a to b.`, or one `Updates` line per dependency) name different versions, the action takes the version from the description, works the update type out from it, keeps the stale type where that is the larger one, and names the correction in the evaluation comment. A stale version whose step cannot be worked out is rejected with reason `unsupported-update-type:unknown`; that includes a version with an epoch, such as `1!2.0.0`. A description that updates dependencies the block does not list, in its `Bumps` line or in an `Updates` line, is rejected with reason `inconsistent-update-metadata`
- on `docker` and `docker_compose` also reads the step between the tags in the diff, where both are version numbers, and uses the larger update type: a tag bump the commit message calls a `patch` is rejected with reason `unsupported-update-type:version-update:semver-major` when the tags say otherwise
- requires Dependabot commit verification unless you explicitly opt out
- rejects pull requests that modify files outside the expected dependency-update surface for the detected ecosystem
- auto-merges `github_actions` updates only for actions whose owner is listed in `trusted-action-owners`, by default `actions`, `github` and `dependabot`
- checks changed `package-lock.json` and `npm-shrinkwrap.json` files for newly introduced dependencies on `npm_and_yarn`
- fails closed on `npm_and_yarn` pull requests that modify unsupported lockfiles such as `yarn.lock` or `pnpm-lock.yaml`
- requires at least one changed supported npm lockfile for `npm_and_yarn`; missing, deleted, new, or unreadable supported lockfiles are manual review
- allows only `pyproject.toml` and `uv.lock` for `uv` pull requests and requires a changed `uv.lock`
- checks changed `uv.lock` files for newly introduced dependencies on `uv`
- treats new, deleted, unreadable, or malformed `uv.lock` files as manual review
- checks changed pip requirement files for newly introduced dependencies on `pip` only when the parser can compare them safely
- treats dependency removals, requirement variant changes, added or removed complex installable lines, new or deleted requirement files, unreadable files, and ambiguous text files under `requirements/` whose contents are not recognizable as requirements syntax or contain unparseable lines as manual review
- treats `pip` support as requirements/constraints-file-only; changes to `pyproject.toml`, `setup.py`, `setup.cfg`, `Pipfile`, `Pipfile.lock`, `poetry.lock`, or other Python packaging files require manual review
- compares each changed Dockerfile and compose file line by line on `docker` and `docker_compose`: every changed line must be an image reference (a `FROM` line or a compose `image:` key) in which only the tag and digest changed; a changed registry or repository, any other edited line, a different line count, or a reference built from a variable is manual review
- requires every changed image reference on `docker` and `docker_compose` to be pinned to a digest (`image:tag@sha256:…`), since a tag can be moved to different content at any time
- auto-merges `docker` and `docker_compose` updates only for image repositories listed in `trusted-images`, which is empty by default
- by default never auto-merges a `docker` or `docker_compose` update that keeps the tag and changes only the digest: new content under an unchanged tag is what a re-push produces, legitimate or not. Dependabot labels the re-push of a full version tag such as `1.5.4` a semver `patch` update, which the `patch`/`minor` rule would let through, so the image check rejects it with reason `digest-only-update`. With `digest-only-updates` set to `evidence` or `verified-rebuild`, the action compares the old and the new image and reports what it finds, and in `verified-rebuild` mode approves the update when the new image is the old one rebuilt on a newer base image; see [Digest-only image updates](#digest-only-image-updates). An update behind a floating tag such as `latest` gets no update type at all and is rejected before the image check runs, with reason `unsupported-update-type:unknown`, so it is never compared
- upserts a bot-authored approval comment tied to the current PR head SHA
- preserves the first evaluation timestamp for the current head SHA, so quarantine is not reset by re-runs of the action
- carries forward the quarantine timestamp across rebases when the dependency versions are unchanged; for `docker` and `docker_compose` that includes the digests, so new content pushed under the same tag starts a new quarantine. The versions are the ones the pull request contains now, so a pull request Dependabot moved to a newer release starts a new quarantine as well
- when Dependabot says in the PR body that it could not apply its cooldown because the registry gave no publication date (GHCR, for example), adds `fallback-cooldown-days` before the quarantine for that PR and records the extra days in the approval comment; like the timestamp, they carry forward across rebases that leave the dependency versions unchanged

The cron action:

- scans open Dependabot PRs directly
- verifies the latest bot-authored approval comment is `approved` for the current PR head SHA
- waits for the same quarantine period based on that approval comment timestamp, plus any cooldown days the approval comment records, and skips a PR whose recorded cooldown days it cannot read
- skips a PR that a login in `veto-operators` holds with a marked request-changes review, and disables auto-merge on it; a held PR does not hold up the queue
- walks candidates in approval-age order (oldest-approved first) and advances at most one candidate per run: optionally submit a formal approval, then direct merge (`clean`) or enable auto-merge (`blocked`/`unstable`)
- with `approve-pull-requests: "true"`, submits a formal review only after quarantine and any fallback cooldown, including for eligible PRs already waiting with auto-merge enabled; an existing approval by the token identity for the current SHA avoids a duplicate review
- refreshes the PR and approval signal before acting; direct merge requests include the validated head SHA, and a detected change of head or approval eligibility disables existing auto-merge until re-validation
- steps over candidates the cron cannot advance on its own without holding up the queue: `behind` (waits for Dependabot's own rebase schedule), `dirty` (merge conflict, human needed), `draft`, and `unknown`/null (transient, retried next run)
- when a PR already has auto-merge enabled but the branch is `behind`, the cron disables auto-merge to protect the approval invariant (otherwise the rebased SHA could auto-merge before the cron re-validates approval) and holds the pipeline for that one run; on subsequent runs the same PR is just `behind` without auto-merge, so the queue flows past it again
- never posts issue comments, updates branches, or otherwise mutates the PR's commit history — this preserves the Dependabot commit-verification invariant and keeps the required token scopes minimal (the default `GITHUB_TOKEN` is enough)

### Cron decision matrix

| `auto_merge` | `mergeable_state`                | Cron action                          | Holds queue for this run? |
| ------------ | -------------------------------- | ------------------------------------ | ------------------------- |
| unset        | `clean`                          | direct merge                         | yes                       |
| unset        | `clean` (merge 405/409)          | wait for Dependabot to rebase        | no                        |
| unset        | `blocked` / `unstable`           | enable auto-merge                    | yes                       |
| unset        | `behind`                         | wait for Dependabot to rebase        | no                        |
| unset        | `dirty`                          | skip (human-resolved merge conflict) | no                        |
| unset        | `draft`                          | skip                                 | no                        |
| unset        | `unknown` / null                 | skip (transient, retried next run)   | no                        |
| set          | `behind`                         | disable auto-merge, then wait        | yes                       |
| set          | `dirty`                          | skip (human-resolved merge conflict) | no                        |
| set          | `clean` / `blocked` / `unstable` | none (already in flight)             | yes                       |

"Holds queue for this run" means `pipelineBusy = true`: subsequent, younger candidates are skipped this run. A `no` means the cron moves on to the next-oldest candidate in the same run.

With `approve-pull-requests: "true"`, these steps precede the merge decisions above:

| Condition | Cron action | Holds queue for this run? |
| --------- | ----------- | ------------------------- |
| Eligible `clean` / `blocked` / `unstable` PR without a current approval by the token identity | Submit approval, refresh state, then apply the merge decision | yes |
| Same PR, but a current approval already exists | Skip duplicate review, refresh state, then apply the merge decision | follows merge decision |
| Approval submission fails | Report GitHub's error and configuration guidance; do not attempt merge | yes |
| Approval immediately triggers existing auto-merge | Count the observed merge; no further merge request | yes |

Submitting approval holds the queue even if a subsequent merge is refused or the refreshed state is unknown, since approval itself can trigger auto-merge. Behind, conflicting, draft, and unknown-state PRs receive no new review.

## Digest-only image updates

Publishers of base images rebuild a version tag whenever the image below it gets security fixes: `node:26.13.1-trixie-slim` today is not the image it was a month ago. Dependabot proposes each rebuild as a pull request that changes nothing but a digest. A reviewer cannot tell from two hashes whether that is a rebuild or something else, and the default `manual` mode leaves it at that.

`digest-only-updates: evidence` makes the action fetch both images and write a comparison into the evaluation comment. `digest-only-updates: verified-rebuild` also approves the update when every one of these holds, on every platform the image lists:

| Check | What must hold |
| --- | --- |
| `tag-current` | The tag resolves to the new digest at the time of the evaluation. |
| `same-platforms` | The old and the new image list the same platforms. |
| `same-config` | The platform and the runtime config are the same: environment, entrypoint, command, user, health check, `ONBUILD` triggers, labels and every other field of `config`. Only the label `org.opencontainers.image.created` is left out. The build history and the layer ids, which every rebuild changes, are not compared; `same-content` compares the files instead. |
| `base-declared` | Both images name their base image and its digest (`org.opencontainers.image.base.name` and `.base.digest`), the base is the same repository and tag in both (a base named without a tag fails), and that repository is in `trusted-images`. |
| `base-genuine` | Each image starts with exactly the layers of the base it names, fetched by digest from the base image's own repository. |
| `same-content` | Above the base, both images have the same number of layers and the same files in the same order: same path, type, mode, owner, link target, extended attributes and content. |

`same-content` allows differences only on a fixed list of paths that a package manager rewrites whenever the packages below it change, and on each only as far as a rebuild changes it:

| Path | What may differ |
| --- | --- |
| `etc/shadow`, `etc/shadow-` | The day of each account's last password change. The accounts, their order, the password hashes and the expiry rules must be the same. |
| `etc/ld.so.cache` | The closing line that names the glibc version that wrote the file. Everything the loader reads, which file stands for which library, must be the same byte for byte. A cache without that line must be identical. |
| anything under `var/cache/debconf/` | Directories may come and go. Files must be the same. |
| `var/lib/dpkg/status`, `var/lib/dpkg/status-old`, `var/cache/ldconfig/aux-cache`, anything under `var/log/` | The content, as long as the entry is a directory or a regular file without execute, setuid, setgid or sticky bits and without extended attributes. |

The owner and the mode of `etc/shadow`, `etc/shadow-` and `etc/ld.so.cache` must also be the same, and a layer must not add or remove one of them. A difference anywhere else fails the check, and the comment names the path. So does a hard link from any other path to a path on this list, since it is the same file, and a file on this list that lies below a symbolic link, since it is written where the link leads. A layer entry that tar readers would extract differently (a sparse file, or an entry named by more than one extended header) cannot be compared, and the update stays rejected.

An approved digest-only update waits `digest-only-extra-days` longer than the quarantine. Its wait counts from the first evaluation that verified it: a pull request that was rejected for a week and verifies after a re-run starts waiting then.

What the comparison does not show:

- Nothing a registry serves is signed. The comparison shows that the new image is the old one on a newer base, not that the new base is sound. The base is accepted because you listed its repository in `trusted-images`, and because of the wait.
- The content of the dpkg status file, the ldconfig auxiliary cache and the files under `var/log/` is not inspected. Nothing in the image executes or loads these files, and every path that could point the loader or a program at them has to be identical. A changed dpkg status file can still mislead a later `apt` run in an image built on top of this one, for example about which package versions are installed.
- The source revision and the package list in the comment come from the image's own unsigned metadata. They are there for a reviewer and decide nothing.
- The comparison is made when the pull request is evaluated. If the tag moves afterwards, the pull request is evaluated again only when Dependabot updates it, which then starts a new quarantine.

What to expect:

- An image whose build only unpacks a pinned release above the base passes. Docker's official `node` slim images do.
- An image whose build compiles from source, or installs packages without pinning them, above the base does not, because those files differ from build to build. Docker's official `python` and `golang` images are examples. Such updates stay with a reviewer, with the comparison in the comment.
- An image that does not name its base digest, or is built `FROM scratch` (`debian` itself, for example), fails `base-declared`.
- Only Docker Hub is read. An image on another registry is reported as `registry not supported`.
- Only images in `trusted-images` are fetched. A layer download is limited to 1 GiB, an evaluation to 2 GiB and five minutes; beyond that, or when the registry cannot be reached, the comment says the evidence is unavailable and the update stays rejected. The action never fails because of the registry.
- The registry is read without credentials. Docker Hub limits anonymous manifest requests per IP address (100 an hour when this was written), and comparing a four-platform image takes about 20 of them. When the limit is reached the comment says so; re-run the workflow later.

Before turning on `verified-rebuild`:

- Run `evidence` for a while and read the comments.
- Use `cron` at `v2.3.0` or later. An older cron does not read the extra days and merges after the quarantine alone.
- Add the base image's repository to `trusted-images`, for example `docker.io/library/debian` for an image built on Debian.

```yaml
- uses: cmiic/dependabot-automation/merge@<sha>
  with:
    github-token: ${{ secrets.GITHUB_TOKEN }}
    quarantine-days: "1"
    trusted-images: docker.io/library/node,docker.io/library/debian
    digest-only-updates: verified-rebuild
```

## Wrapper Workflows

`merge` wrapper:

```yaml
name: Dependabot Auto-merge

on:
  pull_request:
    types:
      - opened
      - reopened
      - synchronize

permissions:
  contents: read
  pull-requests: write

jobs:
  automerge:
    if: github.event.pull_request.user.login == 'dependabot[bot]'
    runs-on: ubuntu-latest
    steps:
      - uses: cmiic/dependabot-automation/merge@<sha>
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          quarantine-days: "1"
```

The job-level `dependabot[bot]` gate is not strictly required — the action itself ignores non-Dependabot pull requests — but it skips the runner spin-up on every human PR, and it is a small extra safeguard: if this repository were ever compromised and you reference the action by tag or branch instead of a pinned SHA, the action code would not execute on your non-Dependabot PRs at all.

`cron` wrapper:

```yaml
name: Dependabot Auto-merge (Cron)

on:
  schedule:
    - cron: '0 20 * * *'
  workflow_dispatch: {}

permissions:
  contents: write
  pull-requests: write

jobs:
  automerge:
    runs-on: ubuntu-latest
    steps:
      - uses: cmiic/dependabot-automation/cron@<sha>
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          quarantine-days: "1"
```

### Allow auto-merge

Enable **Settings > General > Pull Requests > Allow auto-merge** in the repository. The cron merges a `clean` PR directly, but for a `blocked` or `unstable` one it enables GitHub's auto-merge, which GitHub refuses while this setting is off.

A refusal is easy to miss: the log says `Failed: GraphQL request failed`, `failed-count` goes up, and the workflow run still succeeds. The PR also holds the queue, so younger candidates wait on every run for as long as it stays `blocked` or `unstable`.

### Workflows that run on `push`

A merge made with the default `GITHUB_TOKEN` does not start workflows that listen for `push`. GitHub leaves out events caused by that token to prevent recursive runs. A deployment, release or scan that runs on `push` to `main` is therefore skipped for every PR the cron merges, without an error. See [GitHub's documentation](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#triggering-a-workflow-from-a-workflow).

If you depend on such a workflow, do one of these:

- Run it on a `schedule` as well, so it picks up what was merged since its last run.
- Give the `cron` action a GitHub App installation token or a personal access token as `github-token`. Events caused by those do start workflows. Keep `GITHUB_TOKEN` on the `merge` action, because cron accepts only approval comments from `github-actions[bot]`.

### Approval comment trust

Cron trusts approval comments authored by `github-actions[bot]`. Every workflow in your repository that comments with the default `GITHUB_TOKEN` posts under that same identity, so the author check does not single out the `merge` action.

If other workflows comment on Dependabot PRs:

- Keep user-controlled text below a fixed, workflow-owned heading. The approval parser recognizes its marker, `<!-- dependabot-automation:approval`, only at the very start of a comment.
- Make sure user input cannot direct a workflow to overwrite an existing approval comment.

The head SHA check binds an approval to a revision. Making sure that only the `merge` action can produce or alter a comment that cron accepts as approval is up to the consuming repository.

### Required pull request approvals

The evaluation comment is an internal policy signal, not a GitHub approving review. To satisfy a ruleset requiring one approval with an automated review, opt in on the `cron` step:

```yaml
- uses: cmiic/dependabot-automation/cron@<sha>
  with:
    github-token: ${{ secrets.GITHUB_TOKEN }}
    quarantine-days: "1"
    approve-pull-requests: "true"
```

Keep `contents: write` and `pull-requests: write` on the workflow. In **Settings > Actions > General > Workflow permissions**, enable **Allow GitHub Actions to create and approve pull requests**. Organization or enterprise policy can restrict this setting. The default `GITHUB_TOKEN` can approve Dependabot PRs; a separate PAT is not required. See [GitHub's Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository#preventing-github-actions-from-creating-or-approving-pull-requests).

Approval happens only after the evaluation signal's quarantine and fallback cooldown have elapsed. It does not change the evaluation timestamp. The cron resolves the token's reviewer identity and checks its latest submitted review decision to avoid repeat approvals for the same SHA. Old or dismissed approvals do not suppress a new review. Duplicate suppression is best effort across overlapping workflow runs because GitHub does not provide an atomic list-and-create-review operation.

This contributes one automated approval, subject to GitHub's rules. It does not supply additional reviewers, CODEOWNERS or required-team approvals, dismiss human requests for changes, or bypass other merge requirements. Keep required checks enabled. Enable **Dismiss stale pull request approvals when new commits are pushed** to prevent approvals surviving changed content: `commit_id` records the reviewed SHA but does not lock the PR head. Refreshes reduce races; they cannot atomically bind approval or deferred auto-merge to a SHA. See [GitHub's ruleset review settings](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-a-pull-request-before-merging).

When using the combined wrapper below, set `approve-pull-requests: "true"` on both its inline `cron` step and the scheduled `cron` step if both should submit reviews.

### Combined wrapper (optional, lower latency)

Without this, an approved PR whose quarantine has passed waits for the next scheduled cron run even when a rebase has just re-validated it. To merge on the PR event itself, run the cron action as a second step of the `merge` wrapper, gated on the evaluation result:

```yaml
name: Dependabot Auto-merge

on:
  pull_request:
    types:
      - opened
      - reopened
      - synchronize

permissions:
  contents: write # the cron step merges via the pull request merge endpoint
  pull-requests: write

jobs:
  automerge:
    if: github.event.pull_request.user.login == 'dependabot[bot]'
    runs-on: ubuntu-latest
    steps:
      - id: evaluate
        uses: cmiic/dependabot-automation/merge@<sha>
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          quarantine-days: "1"

      - if: steps.evaluate.outputs.candidate == 'true' && steps.evaluate.outputs.quarantine-passed == 'true'
        uses: cmiic/dependabot-automation/cron@<sha>
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          quarantine-days: "1"
```

Notes on this pattern:

- The typical trigger path is a Dependabot rebase (`synchronize`) after quarantine has passed: the evaluation carries the quarantine timestamp forward, `quarantine-passed` is `true`, and the cron step advances the queue immediately instead of waiting for the schedule. On `opened`, quarantine has not passed yet, so the cron step is skipped.
- Keep the scheduled `cron` wrapper as well. Quarantine expiry is a time event, not a PR event: a PR that sees no further pushes or rebases after its quarantine passes is only picked up by the schedule.
- The inline cron step uses the same queue semantics as the scheduled one: it advances the oldest approved candidate it can actually advance, which may be a different PR than the one that triggered the run. With several PRs piled up, each Dependabot event advances one.
- Concurrent runs (several PR events close together, or overlap with the scheduled cron) are tolerated: a losing direct merge surfaces as 405/409 and is stepped over, and enabling auto-merge is idempotent.
- This grants `contents: write` to a `pull_request`-triggered workflow, unlike the evaluation-only `merge` wrapper which needs just `contents: read`. The `dependabot[bot]` gate and Dependabot commit verification are the controls standing between that token and a tampered branch — do not combine this pattern with `skip-commit-verification: true`.

## Inputs

Shared inputs:

- `github-token`: required
- `quarantine-days`: default `3`
  A whole number of days, `0` or more. A missing or blank value uses the default; anything else, such as a negative or fractional number, fails the run before a pull request is processed.
  Since July 2026, Dependabot version updates apply a 3-day package cooldown by default before a PR is even opened, so new releases are already at least three days old on arrival. The exception is a registry that gives Dependabot no publication date, such as GHCR: Dependabot then opens the PR straight away with a warning, and `fallback-cooldown-days` makes up for the missing wait. Stacking the full default quarantine on top of that mostly adds latency; `quarantine-days: "1"` (as in the examples above) is usually enough. Note that security updates skip the cooldown, so the quarantine is still the only delay for those. The default remains `3` so existing setups keep their behavior unchanged; expect it to be lowered in a future major version.

`merge`-only inputs:

- `fallback-cooldown-days`: default `3`
  Days added before the quarantine when the PR body carries Dependabot's warning that its cooldown could not be applied because no publication date was available from the registry. The release can be brand new when such a PR opens, so the wait is counted from the first evaluation of the dependency versions: first these days, then `quarantine-days`. Set it to the cooldown in your `dependabot.yml`; the default matches Dependabot's default cooldown. The approval comment records the days, and `cron` reads them from there, so it needs no input of its own.
- `allowed-ecosystems`: default `github_actions,npm_and_yarn,devcontainers,docker,docker_compose,uv,pip`
  Comma-separated ecosystems that may auto-merge, by the names `dependabot/fetch-metadata` reports. Some differ from the ones in `dependabot.yml`: write `github_actions`, `npm_and_yarn` and `docker_compose`, not `github-actions`, `npm` and `docker-compose`. A name in the wrong form matches nothing, and the pull requests it was meant for are rejected with reason `unsupported-ecosystem:<name>`, which shows the right one.
  Use this input to shorten the list. It cannot extend it: the action has file checks for these seven ecosystems only, and rejects an update of any other, such as `cargo`, with reason `unexpected-file-modifications` even when it is listed.
- `trusted-action-owners`: default `actions,github,dependabot`
  Comma-separated GitHub users and organizations whose actions may auto-merge on `github_actions`. The owner is the part of the action's name before the first `/`, so `docker` covers `docker/login-action` and `docker/build-push-action`. A pull request that updates an action of any other owner is rejected with reason `untrusted-action-owner`; in a grouped pull request, one such action rejects the whole group. `*` trusts all owners.
  The value replaces the default rather than adding to it, so repeat the default owners you want to keep: `actions,github,dependabot,docker`. Owners are compared exactly, including upper and lower case: write `SonarSource`, not `sonarsource`.
- `trusted-images`: default empty
  Comma-separated image repositories whose `docker` and `docker_compose` updates may auto-merge. An entry is a repository such as `docker.io/library/debian`, or a prefix such as `ghcr.io/my-org/*` that covers every repository below it; `*` trusts all images. Names are compared the way Docker reads them, so `debian`, `docker.io/debian` and `index.docker.io/library/debian` are the same repository. An entry with a tag, a digest or a `*` anywhere else rejects every image update with reason `invalid-trusted-images`.
  Behaviour change: before this input existed, `docker` updates auto-merged on file names alone. With the empty default, no image update auto-merges until you list the repositories you trust; a wrapper that follows the moving `v2` tag picks this up with the release that introduces it. Leave out images you want to review by hand, for example ones whose upstream build pipes a downloaded script into a shell.
- `digest-only-updates`: default `manual`
  What to do with a `docker` or `docker_compose` update that keeps the tag and changes only the digest. `manual` rejects it with reason `digest-only-update` and contacts no registry. `evidence` rejects it the same way and adds a comparison of the old and the new image to the evaluation comment. `verified-rebuild` approves it when the comparison shows a rebuild on a newer base image, with `dependency-file-status` `verified-rebuild`, and otherwise rejects it with the comparison. Any other value fails the run. See [Digest-only image updates](#digest-only-image-updates).
- `digest-only-extra-days`: default `2`
  Days added before the quarantine for an update approved in `verified-rebuild` mode. Like the fallback cooldown, the approval comment records them and `cron` reads them from there, so the wait holds whatever `quarantine-days` the two actions are given.
- `skip-commit-verification`: default `false`
  Setting this to `true` weakens the branch-tampering defense and should be treated as an explicit trust decision.
  Warning: Setting `skip-commit-verification: true` allows tampered PRs to be merged if an attacker hides malicious code inside expected files (e.g., modifying `package.json` scripts or adding malicious steps to `.github/workflows/*.yml`).

`cron`-only inputs:

- `merge-method`: default `squash`
  `merge`, `squash` or `rebase`. Any other value fails the run. The repository and its rulesets have to allow the method.
- `approve-pull-requests`: default `false`
  Submit a formal approving review for the selected eligible PR after quarantine. Requires the Actions approval setting described above. Accepts `"true"` or `"false"`; leaving it disabled preserves the existing merge behavior without submitting reviews.
- `veto-operators`: default empty
  Comma-separated GitHub logins trusted to hold a pull request. Set it on both the scheduled and the inline cron step.
  A hold is a submitted `CHANGES_REQUESTED` review from a listed login whose first line is exactly `<!-- dependabot-automation:operator-veto -->`. While it stands, cron neither approves nor merges the pull request and disables auto-merge if it is enabled.
  The hold follows the pull request, not the reviewed commit: it survives Dependabot rebases and updates to newer versions. Only dismissing the review releases it; a later approval by the same login does not. After release, the evaluator's original signal and quarantine govern eligibility again.
  Cron reads reviews when it runs. To block a merge between runs as well, require reviews on the target branch and do not let the automation identity bypass that rule.

## Outputs

`merge` exposes:

- `candidate`
- `quarantine-passed`
- `automerge-enabled`
- `reason` (for a rejected pull request one of the [rejection reasons](#rejection-reasons); for an approved one `waiting-for-quarantine`, `approved-awaiting-cron` or `auto-merge-already-enabled`; `not-pull-request` or `not-dependabot` when there was nothing to evaluate)
- `package-ecosystem`
- `update-type` (the update type the evaluation used: the one `dependabot/fetch-metadata` reports, raised where the commit message's own description or the image tags in the diff show a larger step)
- `age-days`
- `cooldown-days` (days added before the quarantine: for a cooldown Dependabot could not apply, for a digest-only update approved as a verified rebuild, or both; `0` otherwise)
- `dependency-file-status`
- `lockfile-status` (legacy alias for `dependency-file-status`)

`cron` exposes:

- `processed-count`
- `quarantine-passed-count`
- `merged-count` (includes a merge observed immediately after submitting approval)
- `automerge-enabled-count`
- `already-enabled-count`
- `failed-count` (pull requests that hit an unexpected error; the workflow run succeeds all the same, so check this output if you want to be alerted)

## Rejection reasons

The evaluation comment on the pull request names the reason, and the log of the `merge` run lists the files, dependencies or images behind it. The checks stop at the first failure, so a pull request can have further problems the comment does not mention.

After a rejection the automation does not merge the pull request or enable auto-merge on it, but auto-merge that was enabled before the rejection stays on, and with it GitHub still merges the pull request once its requirements are met. To prevent that, disable auto-merge on the pull request by hand. You can always review a rejected pull request and merge it yourself. Where the table names an input instead, change it on the default branch and then comment `@dependabot rebase` on the pull request: re-running the old workflow run would use the old workflow file.

| Reason | Ecosystems | What happened | What to do |
| --- | --- | --- | --- |
| `unsupported-ecosystem:<name>` | all | The ecosystem is not in `allowed-ecosystems`. | Review by hand, or add it if it is one of the seven supported ones. |
| `inconsistent-update-metadata` | all | The commit message describes updates its metadata does not list. | Review by hand. |
| `unsupported-update-type:<type>` | all | The update is not a `patch` or `minor`. `unknown` means that no step could be worked out, for example for a new digest behind a floating tag. | Review by hand. For images, pin a full version tag. |
| `unexpected-file-modifications` | all | The pull request changes files that an update in this ecosystem should not touch. | Find out where the extra change comes from before you merge. |
| `untrusted-action-owner` | `github_actions` | An updated action belongs to an owner that is not in `trusted-action-owners`. | Review by hand, or add the owner if you trust all of its actions. |
| `missing-action-dependency-names` | `github_actions` | Dependabot's metadata names no action, so the owner cannot be checked. | Review by hand. |
| `untrusted-image` | `docker`, `docker_compose` | An updated image is not in `trusted-images`. | Review by hand, or add the repository. |
| `invalid-trusted-images` | `docker`, `docker_compose` | An entry in `trusted-images` has a tag, a digest or a misplaced `*`. This rejects every image update. | Correct the entry. |
| `unpinned-image` | `docker`, `docker_compose` | A changed image reference has no digest. | Pin it as `image:tag@sha256:…`; Dependabot then keeps the digest up to date. |
| `digest-only-update` | `docker`, `docker_compose` | The tag is the same and only the digest changed. | Review by hand, or see [Digest-only image updates](#digest-only-image-updates). |
| `unexpected-image-change` | `docker`, `docker_compose` | A changed line differs in more than the tag and digest of an image. | Find out where the extra change comes from before you merge. |
| `no-image-changes` | `docker`, `docker_compose` | No image reference changed. | Review by hand. |
| `new-dependencies` | `npm_and_yarn`, `uv`, `pip` | The update brings in packages that were not there before. | Review the new packages, then merge by hand. |
| `no-lockfiles` | `npm_and_yarn`, `uv` | No supported lockfile changed. | Review by hand. Commit a lockfile if the project has none. |
| `unsupported-lockfile` | `npm_and_yarn` | The pull request changes a `yarn.lock` or `pnpm-lock.yaml`, which the action cannot compare. | Review by hand. |
| `lockfile-check-failed` | `npm_and_yarn` | A lockfile is new, deleted or unreadable. | Read the error in the log, then review by hand. |
| `dependency-file-check-failed` | `docker`, `docker_compose`, `uv`, `pip` | A changed file is new, deleted or unreadable. For `pip` also when a dependency was removed or a requirement changed in a way the action cannot compare. | Read the error in the log, then review by hand. |

## Notes

- Cron requires the latest machine-written approval comment from `github-actions[bot]` to say `approved` for the current PR head SHA. Other workflows post under that identity too; see [Approval comment trust](#approval-comment-trust).
- The quarantine timer is anchored to the first evaluation timestamp for the dependency versions being updated, not the PR creation time. Rebases that do not change the dependency versions preserve the original timer.
- Wrapper workflows own triggers and permissions; this repository owns the evaluation and merge behavior.
- Upgrade `merge` and `cron` together. The cron reads the days the merge action records in the approval comment, for a missed cooldown and for a digest-only update; a cron before `v2.3.0` ignores them and would merge after the quarantine alone.
- The key that carries a quarantine across a rebase includes image digests since the release that introduced `digest-only-updates`. An image pull request approved by an earlier release starts its quarantine again at its next rebase; a re-run on the same commit keeps it.
- The key also follows the release a pull request contains now, since the release that checks Dependabot's metadata against the commit message. A pull request whose metadata is stale starts its quarantine again the first time that release evaluates it, on its next rebase or on a re-run for the same commit; one whose metadata agrees with its description keeps its key and its quarantine. An image pull request keeps its quarantine as well where the approval already names the same digests, since that quarantine started when those digests arrived. The cron does not evaluate anything: an approval an earlier release wrote for the current commit stands until the `merge` action runs again. After upgrading, have it evaluate the open pull requests that Dependabot has moved to a newer release. Where the wrapper pins the action to a SHA, comment `@dependabot rebase` on them: a re-run of an earlier workflow run uses the old workflow file, and with it the old pin. Where the wrapper follows a moving tag such as `v2`, a re-run is enough.
- The action runtime is shipped as committed ESM bundles under `dist/`; consuming repositories do not need to provide `package.json` or `package-lock.json` for this action to bootstrap.
- On GitHub.com, pull request comment reads and writes used by this action work with the `pull-requests` permission, so separate `issues:*` scopes are not required for these wrapper workflows. The same permission covers reading the pull request's first commit, which the `merge` action does to check Dependabot's metadata.
- On GitHub.com, the `merge` wrapper needs `contents: read` to inspect the checked-out PR head and fetch the base SHA for policy checks.
- On GitHub.com, the `cron` wrapper still needs `contents: write` because the pull request merge endpoint is gated by repository contents write access.
- Stale PRs are left to Dependabot's own rebase schedule. Worst-case latency on a `behind` PR is one Dependabot rebase cycle plus one cron cycle. Increase cron frequency (or tighten `dependabot.yml` update cadence) if that matters for your repo.
- Some PRs can sit open indefinitely if nothing advances them — for example, a lingering `dirty` merge conflict, a `behind` PR in a repo where Dependabot auto-rebase is disabled or has stopped, or a PR `blocked` on a permanently failing required check. The cron does not try to recover these: `dirty` and `behind` PRs without auto-merge are stepped over, while a PR with auto-merge waiting on unmet requirements holds the queue. Resolving the underlying issue is a human decision.

## Maintainers

- After changing files under `src/` or runtime dependencies in `package.json`, run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`, then commit the updated files under `dist/`.
- CI runs `npm run check:dist` to ensure the committed bundles match the current source tree.

## Contributing, security and license

- [CONTRIBUTING.md](CONTRIBUTING.md) describes the development setup and how to propose a change.
- Report a vulnerability privately, as described in [SECURITY.md](SECURITY.md), not in a public issue.
- The project is available under the [MIT License](LICENSE).
