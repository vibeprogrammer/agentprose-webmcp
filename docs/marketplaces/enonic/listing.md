# Enonic Market listing: agentprose

Field-by-field, in the order of market.enonic.com/submit.

## Type
Application

## Project name (Maven artifactId)
agentprose

## Display name
agentprose

## Short description
Make your site readable by AI agents through WebMCP: read-only tools for articles, search and citations, in one site setting.

## Long description

AI agents now browse the web for people: in Chrome, in MCP-B, in agentic browsers. agentprose gives them read-only WebMCP tools for your site (`get_current_article`, `search_posts`, `list_posts`, `get_post`, sections and citations), so they answer from your content instead of scraping your pages.

Add the app to a site and you are done:

- **One site setting.** A response processor adds one deferred script to every page. Nothing is injected in Content Studio's edit mode.
- **Nothing from a CDN.** The app serves a fixed agentprose release and the pinned WebMCP polyfill from your own site, fingerprinted and cached.
- **Whole-site tools on any site.** The app publishes `/agentprose.json`, an index of the site's published, everyone-readable pages (or the content types you name), so agents can list and search the site.
- **Headless too.** Switch the source to Guillotine and agents read published content straight from the Guillotine GraphQL API.
- **Private by default.** No cookies, no tracking, nothing sent anywhere unless you add an agentprose Cloud key for analytics.

Settings: content source (rendered pages or Guillotine), content types, article selector, tool prefix, subscribe/about/contact links, Cloud key, polyfill switch, and a 🔌 tool inspector in preview.

Open source (MIT): https://github.com/webmaxru/agentprose

## Icon
`assets/icon.svg` (same file as `enonic-app/src/main/resources/application.svg`)

## Screenshots (16:9, 1600x900) with captions
1. `assets/screenshot-1.png`: "Site settings in Content Studio: pick where agents read from, which content they list and how tools are named."
2. `assets/screenshot-2.png`: "A published page with the agentprose tool inspector (?agentprose-inspect): the read-only WebMCP tools agents get."

## Documentation URL
https://salnikov.no/agentprose/install/enonic/  (source README: https://github.com/webmaxru/agentprose/tree/main/enonic-app)

## Source code URL
https://github.com/webmaxru/agentprose/tree/main/enonic-app

## Maven coordinates
- Repository URL: `https://salnikov.no/agentprose/maven` (static Maven repository on the docs site, rebuilt from the `enonic-v*` GitHub Releases)
- groupId: `no.salnikov`
- artifactId: `agentprose`
- App key: `no.salnikov.agentprose`
- Jar: https://salnikov.no/agentprose/maven/no/salnikov/agentprose/0.1.7/agentprose-0.1.7.jar

## Version entry
- Version: 0.1.7
- Minimum XP version: 8.0.0
- Changelog: "Bundles agentprose 0.1.7 with feature-detected latest WebMCP draft support, output schemas and updated tool inspector; historical APIs and the locally served MCP-B WebMCP polyfill 6.0.3 remain supported. Includes the existing anonymous/master, renderable-only site index fixes."

## License files
`enonic-app/LICENSE.txt` (MIT) and `enonic-app/NOTICE.txt` (agentprose MIT, WebMCP polyfill MIT, lib-asset and lib-portal Apache-2.0).

## Author / vendor (first submission)
Maxim Salnikov, salnikov@gmail.com, https://salnikov.no, GitHub webmaxru
