# Updating agentprose on Enonic Market

## Current release: 0.1.7 (prepared 2026-12-26)

The app is already listed at https://market.enonic.com/vendors/salnikov/agentprose.
Use this update procedure, not the historical first-submission draft below.
Publishing the GitHub Release builds the Maven artifacts; it does **not** update Market.

1. Merge the plugin/app update PR into `webmaxru/agentprose:main` after CI passes.
2. GitHub → **Releases → Draft a new release** → **Choose a tag** → type
   `enonic-v0.1.7` → **Create new tag on publish**, target `main`.
   Title: **agentprose Enonic app 0.1.7**. Leave **Set as the latest release**
   unticked (the library release `v0.1.7` stays latest), then **Publish release**.
3. Wait for **Actions → Release Enonic app** to pass. It attaches
   `agentprose-0.1.7.jar`, `enonic-app-maven-repo-0.1.7.zip` and `SHA256SUMS.txt`.
   This workflow uses `GITHUB_TOKEN`; no extra account, secret or environment approval.
4. Wait for the triggered **Docs site → GitHub Pages** deployment to pass.
   The `github-pages` environment currently has no required reviewer. If repository
   protection changes and GitHub shows **Review deployments**, approve `github-pages`.
5. Verify the jar downloads without authentication:
   `curl -fI https://salnikov.no/agentprose/maven/no/salnikov/agentprose/0.1.7/agentprose-0.1.7.jar`.
   Coordinates stay `no.salnikov:agentprose:0.1.7`; minimum XP stays **8.0.0**.
6. **[Maxim] Send the email below to market@enonic.com** from the account used
   for the existing listing. No new listing or manual jar upload is prescribed by
   this repository: Market receives the version and public Maven URL by email.
   Wait for Market to confirm/update the version. This step cannot be done in GitHub.

### Ready-to-send update email

> To: market@enonic.com
> Subject: agentprose: new version 0.1.7
>
> Hi Enonic Market team,
>
> Please add version 0.1.7 to https://market.enonic.com/vendors/salnikov/agentprose
> (app key no.salnikov.agentprose).
>
> Maven repository: https://salnikov.no/agentprose/maven
> groupId: no.salnikov / artifactId: agentprose
> Version: 0.1.7
> Jar: https://salnikov.no/agentprose/maven/no/salnikov/agentprose/0.1.7/agentprose-0.1.7.jar
> Minimum XP version: 8.0.0
> Changelog: Bundles agentprose 0.1.7 with feature-detected latest WebMCP draft
> support, output schemas and updated tool inspector. Historical APIs and the
> locally served MCP-B WebMCP polyfill 6.0.3 remain supported. Includes the existing
> anonymous/master, renderable-only site index fixes.
>
> Release: https://github.com/webmaxru/agentprose/releases/tag/enonic-v0.1.7
> Docs: https://salnikov.no/agentprose/install/enonic/
>
> Thanks,
> Maxim Salnikov

## Historical first-submission research and drafts (through 2026-12-07)

The remaining 0.1.5/0.1.6 references are retained history, not current release steps.

## What Enonic asks for (research, 2026-10-25)

Source: https://market.enonic.com/submit (read 2026-10-25), unless noted.

| Requirement | Status here |
|---|---|
| Open source only; Apps, Libraries or Starters | MIT, public repo |
| `LICENSE.txt` and `NOTICE.txt` (licenses of bundled dependencies) | `enonic-app/LICENSE.txt`, `enonic-app/NOTICE.txt` |
| Project name, display name, short and long description | [listing.md](listing.md) |
| Icon as SVG | `assets/icon.svg` (= `application.svg` in the jar) |
| Screenshots 16:9 with captions | `assets/screenshot-1.png`, `screenshot-2.png` (1600x900, real XP 8.1.1 + Content Studio 6.0.4) |
| Documentation URL | docs site page `install/enonic` (added in this PR) |
| Per version: version number, minimum XP version, changelog | 0.1.6 / 8.0.0 / see listing.md |
| Apps and libraries: a **public Maven repository** (repo URL, groupId, artifactId) where the jar downloads **without login**, plus the source URL | `https://salnikov.no/agentprose/maven`, `no.salnikov` / `agentprose` (option A below, chosen 2026-10-31) |
| Submission by email to **market@enonic.com**; author/vendor details on the first submission | **to do [Maxim]**, final text below |

Related facts used for the build: XP 8 is current (8.1.1 on 2026-10-25; Java 25, YAML descriptors; [migration guide](https://developer.enonic.com/docs/xp/stable/upgrade)); Guillotine 9.0.0 requires XP 8.1+ (repo.enonic.com maven-metadata), the Market page still showed 8.0.0; `lib-asset` replaces the deprecated `assetUrl` (pattern from enonic/app-google-tag-manager). An existing Market app published through JitPack: 99x Cookiebot (`jitpack.io/com/github/99x/cookiebot-xp`).

## What was tested

- `node --test enonic-app/test/app.test.mjs`: 18 tests of the tag builder, site index and `/agentprose.json` controller (escaping, modes, anonymous/master context, renderable filter, nested sites, cache headers).
- `./gradlew build` with JDK 25 and Gradle 9.8.1 (wrapper), XP plugin; the build fails if the bundled agentprose files are missing.
- `node enonic-app/test/sandbox-e2e.mjs` on a real **XP 8.1.1** sandbox with **Guillotine 9.0.0** and the fixture app (two seeded sites), headless Chromium: script tag and assets served, rendered-pages mode through `/agentprose.json`, native WebMCP registration, Guillotine mode. 4/4 pass with an app built from this repo's current library; with the published 0.1.3 assets 3 pass and the Guillotine test fails on 0.1.3's adapter (sort argument type changed in Guillotine 8+), hence release 0.1.4 first.
- The site settings form renders in Content Studio 6.0.4 on XP 8.1.1 (screenshot-1).

## Steps

1. ~~Release agentprose to npm~~ Done: agentprose **0.1.6** is on npm.
2. Done: `node enonic-app/sync.mjs 0.1.6`; the app is version **0.1.6** and `sync.mjs --check` passes (includes the `/agentprose.json` audit fixes on `main`).
3. CI (*CMS integrations*) runs the unit tests and `./gradlew build` on every change. The sandbox e2e (top of `test/sandbox-e2e.mjs`) is optional and local.
4. **[Maxim] Publish GitHub Release `enonic-v0.1.6`** (target `main`, leave *Set as the latest release* unticked). The *Release Enonic app* workflow attaches `agentprose-0.1.6.jar` and `enonic-app-maven-repo-0.1.6.zip` to it. See [RELEASING.md, section 8](../../../RELEASING.md#enonic-app-enonic-app-nosalnikovagentprose). (`enonic-v0.1.5` already exists; this is the next app release.)
5. **Public Maven repository: A, chosen 2026-10-31.** `docs.yml` runs `enonic-app/scripts/maven-site.mjs`, which rebuilds `https://salnikov.no/agentprose/maven` from every `enonic-v*` release on each docs deploy; `release-enonic-app.yml` starts that deploy after a release. The options considered:
   - **A. Static Maven repo on GitHub Pages (recommended: no new accounts).** `./gradlew publish -PrepoDir=<dir>` writes a standard Maven layout (`no/salnikov/agentprose/0.1.5/agentprose-0.1.5.jar`, `.pom`, `maven-metadata.xml`, checksums; tried locally). Host the directory on any static host, for example as `maven/` on the docs site (repo URL `https://salnikov.no/agentprose/maven`) by adding the publish step to `.github/workflows/docs.yml`, or a `gh-pages` branch of a small `agentprose-maven` repo. Coordinates: `no.salnikov:agentprose`.
   - **B. JitPack (no account).** Needs a `jitpack.yml` at the repo root that installs JDK 25 and runs `cd enonic-app && ./gradlew publishToMavenLocal` with `group` set to `com.github.webmaxru`. **Unverified**: JitPack's default JDK is 8 and JDK 25 support was not confirmed; try a build at https://jitpack.io/#webmaxru/agentprose before relying on it. Coordinates: repo `https://jitpack.io`, `com.github.webmaxru:agentprose:enonic-v0.1.5`.
   - **C. Maven Central** (Sonatype Central Portal account, namespace `no.salnikov` verified by a DNS TXT record on salnikov.no, GPG-signed artifacts). Most durable, most setup.
6. Check the jar downloads anonymously: `curl -fI https://salnikov.no/agentprose/maven/no/salnikov/agentprose/0.1.6/agentprose-0.1.6.jar`.
7. **Email market@enonic.com [Maxim]** with the draft below, attaching `assets/icon.svg`, `screenshot-1.png`, `screenshot-2.png`.

## Email (final text, 2026-12-07 — first Market submission, version 0.1.6)

> To: market@enonic.com
> Subject: New Market app: agentprose (make XP sites readable by AI agents)
> Attachments: icon.svg, screenshot-1.png, screenshot-2.png (from docs/marketplaces/enonic/assets/)
>
> Hi Enonic Market team,
>
> I'd like to submit a new open-source application to Enonic Market.
>
> Type: Application
> Project name: agentprose
> Display name: agentprose
> App key: no.salnikov.agentprose
> Short description: Make your site readable by AI agents through WebMCP: read-only tools for articles, search and citations, in one site setting.
>
> Maven repository: https://salnikov.no/agentprose/maven
> groupId: no.salnikov
> artifactId: agentprose
> Version: 0.1.6
> Jar (downloads without login): https://salnikov.no/agentprose/maven/no/salnikov/agentprose/0.1.6/agentprose-0.1.6.jar
> Minimum XP version: 8.0.0
> Changelog for 0.1.6: Bundles agentprose 0.1.6 and the WebMCP polyfill. /agentprose.json is built as an anonymous visitor on master (safe for public caching) and by default lists only content that renders as a page; Guillotine 8/9 mode unchanged.
>
> Documentation: https://salnikov.no/agentprose/install/enonic/
> Source code: https://github.com/webmaxru/agentprose/tree/main/enonic-app
> License: MIT (LICENSE.txt and NOTICE.txt are in the source folder; bundled: agentprose MIT, WebMCP polyfill MIT, lib-asset and lib-portal Apache-2.0)
>
> Long description:
>
> AI agents now browse the web for people: in Chrome, in MCP-B, in agentic browsers. agentprose gives them read-only WebMCP tools for your site (get_current_article, search_posts, list_posts, get_post, sections and citations), so they answer from your content instead of scraping your pages.
>
> Add the app to a site and you are done:
>
> - One site setting. A response processor adds one deferred script to every page. Nothing is injected in Content Studio's edit mode.
> - Nothing from a CDN. The app serves a fixed agentprose release and the pinned WebMCP polyfill from your own site, fingerprinted and cached.
> - Whole-site tools on any site. The app publishes /agentprose.json, an index of the site's published, everyone-readable pages (or the content types you name), so agents can list and search the site.
> - Headless too. Switch the source to Guillotine and agents read published content straight from the Guillotine GraphQL API.
> - Private by default. No cookies, no tracking, nothing sent anywhere unless you add an agentprose Cloud key for analytics.
>
> Settings: content source (rendered pages or Guillotine), content types, article selector, tool prefix, subscribe/about/contact links, Cloud key, polyfill switch, and a 🔌 tool inspector in preview.
>
> Open source (MIT): https://github.com/webmaxru/agentprose
>
> Screenshots (16:9, 1600x900, attached):
> 1. Site settings in Content Studio: pick where agents read from, which content they list and how tools are named.
> 2. A published page with the agentprose tool inspector (?agentprose-inspect): the read-only WebMCP tools agents get.
> Icon: attached (SVG)
>
> Author / vendor: Maxim Salnikov, salnikov@gmail.com, https://salnikov.no (GitHub: webmaxru)
>
> Thanks,
> Maxim Salnikov

### If Market already has 0.1.5 listed

> To: market@enonic.com
> Subject: agentprose: new version 0.1.6
>
> Hi Enonic Market team,
>
> Please add version 0.1.6 of agentprose (app key no.salnikov.agentprose).
>
> Maven repository: https://salnikov.no/agentprose/maven
> groupId: no.salnikov / artifactId: agentprose
> Version: 0.1.6
> Jar: https://salnikov.no/agentprose/maven/no/salnikov/agentprose/0.1.6/agentprose-0.1.6.jar
> Minimum XP version: 8.0.0
> Changelog: Bundles agentprose 0.1.6. /agentprose.json is built as an anonymous visitor on master (safe for public caching) and by default lists only content that renders as a page.
>
> Docs: https://salnikov.no/agentprose/install/enonic/
>
> Thanks,
> Maxim Salnikov

## Decisions (made 2026-10-31)

- App key stays `no.salnikov.agentprose` (permanent once sites use it).
- Maven hosting: A, the static repository at `https://salnikov.no/agentprose/maven`.

## Earlier notes

- **App name** `no.salnikov.agentprose` (group `no.salnikov`, from salnikov.no which Maxim owns). The app key is permanent once sites use it; change it before the first Market release if a different namespace (for example `dev.agentprose`) is preferred: `appName` in `gradle.properties`, the fixture's `cms/site.yaml`, and the asset URL in the README.
- **Maven hosting**: A, B or C above.
- **Version scheme**: the app version follows the bundled agentprose release (0.1.6). An app-only fix would need a fourth number or the next library release (`sync.mjs --check` requires them to match).
