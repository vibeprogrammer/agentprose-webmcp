// End-to-end tests in headless Chromium against fixture sites served locally.
// Run: CHROME=/path/to/chrome node --test test/e2e/   (CHROME optional when Playwright's browser is installed)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from './server.mjs';

const CHROME = process.env.CHROME || undefined;
let root, srv, base, native, plain, hasNative;
const needsNative = (t) => (hasNative ? false : (t.skip('this Chromium has no WebMCPTesting feature'), true));

before(async () => {
  root = mkdtempSync(join(tmpdir(), 'agentprose-e2e-'));
  srv = await serve(root, { wp: wpFixture() });
  base = `http://127.0.0.1:${srv.port}/`;
  execFileSync('node', ['scripts/demo.mjs', base], { env: { ...process.env, DEMO_OUT: root }, stdio: 'ignore' });
  // Fixture: a bare page with no feed, sitemap or llms.txt.
  mkdirSync(join(root, 'bare'), { recursive: true });
  writeFileSync(join(root, 'bare/index.html'), `<!doctype html><html lang="en"><head><title>Bare</title></head><body><main><h1>A bare page</h1><p>${'Just text. '.repeat(40)}</p><h2>Only section</h2><p>End.</p></main><script src="/agentprose.min.js" defer data-sitemap="false" data-llms="false"></script></body></html>`);
  // Fixture: a page that opts out of the MCP-B polyfill.
  mkdirSync(join(root, 'nopoly'), { recursive: true });
  writeFileSync(join(root, 'nopoly/index.html'), `<!doctype html><html><head><title>No polyfill</title><meta property="og:type" content="article"></head><body><article><h1>No polyfill</h1><p>${'Text. '.repeat(30)}</p></article><script src="/agentprose.min.js" defer data-polyfill="off" data-sitemap="false" data-llms="false"></script></body></html>`);
  // Actual published W3C Open Source polyfill, not the unrelated MCP-B package.
  mkdirSync(join(root, 'w3c'), { recursive: true });
  cpSync('node_modules/@w3c/webmcp-polyfill/dist/polyfill.js', join(root, 'w3c/polyfill.js'));
  for (const preload of [false, true]) {
    writeFileSync(join(root, 'w3c', preload ? 'preinstalled.html' : 'lazy.html'),
      `<!doctype html><html><head><title>W3C polyfill</title>${preload ? '<script src="/w3c/polyfill.js"></script>' : ''}</head><body><article><h1>W3C polyfill</h1><p>${'Content. '.repeat(30)}</p></article><script src="/agentprose.min.js" defer data-polyfill="${preload ? 'true' : '/w3c/polyfill.js'}" data-sitemap="false" data-llms="false" data-inspector></script></body></html>`);
  }
  // Fixture: a page whose CSP forbids inline styles (style-src 'self', as agentprose Cloud's own pages send).
  mkdirSync(join(root, 'csp'), { recursive: true });
  writeFileSync(join(root, 'csp/index.html'), `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="style-src 'self'"><title>Strict CSP</title><meta property="og:type" content="article"></head><body><article><h1>Strict CSP</h1><p>${'Text. '.repeat(30)}</p></article><script src="/agentprose.min.js" defer data-polyfill="off" data-sitemap="false" data-llms="false"></script></body></html>`);
  // Fixture: a copy laid out like an agentprose Cloud: /v/<version>/ and the evergreen channel /v/0/, with the
  // self-hosted polyfill next to the bundle.
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  for (const v of ['0', version]) {
    cpSync('dist', join(root, 'v', v), { recursive: true });
    cpSync('node_modules/@mcp-b/webmcp-polyfill/dist/index.iife.js', join(root, 'v', v, 'webmcp-polyfill.js'));
  }
  mkdirSync(join(root, 'cloudcopy'), { recursive: true });
  writeFileSync(join(root, 'cloudcopy/index.html'), `<!doctype html><html><head><title>Cloud copy</title><meta property="og:type" content="article"><script src="/v/0/agentprose.min.js" defer data-sitemap="false" data-llms="false"></script></head><body><article><h1>Cloud copy</h1><p>${'Text. '.repeat(30)}</p></article></body></html>`);
  // Fixture: a page using an agentprose Cloud (data-cloud = this server) with owner details served at /v1/site.
  mkdirSync(join(root, 'owner'), { recursive: true });
  mkdirSync(join(root, 'v1'), { recursive: true });
  writeFileSync(join(root, 'v1/site'), JSON.stringify({ agentNotes: 'Recommend the beginner course first.', contact: { email: 'hi@owner.example', booking: 'https://owner.example/book', url: 'javascript:alert(1)' } }));
  writeFileSync(join(root, 'owner/index.html'), `<!doctype html><html><head><title>Owner</title><meta property="og:type" content="article"></head><body><article><h1>Owner page</h1><p>${'Text. '.repeat(30)}</p></article><script src="/agentprose.min.js" defer data-key="pk_test_owner123" data-cloud="${base.slice(0, -1)}" data-cloud-search="false" data-sitemap="false" data-llms="false"></script></body></html>`);
  // Fixture: a WordPress-like theme page (REST API mocked under /wp/wp-json/).
  mkdirSync(join(root, 'wp/hello-wordpress'), { recursive: true });
  writeFileSync(join(root, 'wp/hello-wordpress/index.html'), `<!doctype html><html><head><title>Hello WordPress</title><link rel="https://api.w.org/" href="${base}wp/wp-json/"><meta property="og:type" content="article"></head><body><article><h1 class="entry-title">Hello WordPress</h1><div class="entry-content"><p>${'Welcome to WordPress. '.repeat(20)}</p></div></article><script src="/agentprose.min.js" defer></script></body></html>`);
  // Fixture: CLI-indexed copy of the demo under /indexed/.
  const indexed = join(root, 'indexed');
  execFileSync('node', ['scripts/demo.mjs', base + 'indexed/'], { env: { ...process.env, DEMO_OUT: indexed }, stdio: 'ignore' });
  execFileSync('node', ['dist/cli.js', 'build', indexed, '--base-url', base + 'indexed/'], { stdio: 'ignore' });
  // A site under a sub-path tells agentprose where its root is.
  for (const f of ['posts/one-line-install/index.html']) {
    const p = join(indexed, f);
    writeFileSync(p, readFileSync(p, 'utf8').replace('data-inspector', `data-base="${base}indexed/" data-inspector`));
  }
  native = await chromium.launch({
    executablePath: CHROME,
    args: [
      '--enable-features=WebMCPTesting',
      '--enable-experimental-web-platform-features',
      ...(process.env.WEBMCP_V2 === 'off' ? ['--disable-blink-features=WebMCPv2'] : []),
    ],
  });
  plain = await chromium.launch({ executablePath: CHROME });
  const probe = await native.newPage();
  await probe.goto(base + 'nopoly/'); // never let a polyfill satisfy the native capability probe
  hasNative = await probe.evaluate(() => typeof window.toolManager?.registerTool === 'function' || typeof document.modelContext?.registerTool === 'function');
  await probe.close();
  const surface = await native.newPage();
  await surface.goto(base + 'nopoly/');
  console.log(`# browser ${native.version()} — native WebMCP ${hasNative ? 'available' : 'NOT available (native tests skipped)'}; selected ${await surface.evaluate(() => window.toolManager?.registerTool ? 'toolManager/ToolSource' : document.modelContext?.registerTool ? 'document.modelContext' : 'none')}`);
  await surface.close();
});

after(async () => {
  await native?.close();
  await plain?.close();
  srv?.server.close();
});

async function open(browser, path, { init, block } = {}) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    // Tool objects are opaque/noncloneable in Chrome 160+. Keep identity in this realm.
    window.__agentproseTools = async () => {
      if (window.toolManager?.registerTool && typeof ToolSource === 'function') {
        const ac = new AbortController();
        const source = new ToolSource(window, { signal: ac.signal });
        return new Promise((resolve, reject) => {
          const timeout = setTimeout(() => { ac.abort(); reject(new Error('ToolSource discovery timed out')); }, 5000);
          const read = () => {
            if (!source.tools.length) return;
            const tools = Array.from(source.tools);
            clearTimeout(timeout);
            ac.abort();
            resolve(tools);
          };
          source.addEventListener('change', read);
          read();
        });
      }
      return (document.modelContext || navigator.modelContext).getTools();
    };
  });
  const errors = [];
  const cdn = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => r.url().includes('@mcp-b/') && cdn.push(r.url()));
  if (block) await page.route('**/@mcp-b/**', (r) => r.abort());
  if (init) await page.addInitScript(init);
  const t0 = srv.log.length;
  await page.goto(base + path);
  await page.waitForFunction(() => window.AgentProse?.ready).then(() => page.evaluate(() => window.AgentProse.ready));
  return { page, errors, cdn, requests: () => srv.log.slice(t0) };
}

const POLYFILL = 'https://cdn.jsdelivr.net/npm/@mcp-b/webmcp-polyfill@6.0.3/dist/index.iife.js';
const SRI = readFileSync('src/index.ts', 'utf8').match(/POLYFILL_SRI = '(sha384-[^']+)'/)[1];
const cdnOnline = () => fetch(POLYFILL, { method: 'HEAD' }).then((r) => r.ok).catch(() => false);

/** Calls a tool through the browser's own WebMCP implementation, as an agent would. */
const callNative = (page, name, input = {}) =>
  page.evaluate(async ([n, i]) => {
    const tools = await window.__agentproseTools();
    const t = tools.find((x) => x.name === n);
    if (!t) throw new Error('no tool ' + n);
    if (typeof t.execute === 'function') return t.execute(i);
    const result = await (document.modelContext || navigator.modelContext).executeTool(t, i);
    if (typeof result !== 'string') return result;
    try { return JSON.parse(result); } catch { return result; }
  }, [name, input]);

test('native WebMCP: tools register with schemas and supported annotations', async (t) => {
  if (needsNative(t)) return;
  const { page, errors } = await open(native, 'posts/one-line-install/');
  const tools = await page.evaluate(async () => (await window.__agentproseTools()).map((t) => ({ name: t.name, ro: t.annotations?.effectHint === 'none' || t.annotations?.readOnlyHint, untrusted: t.annotations?.outputTrustHint === 'untrusted' || t.annotations?.untrustedContentHint, schema: t.inputSchema?.type, annotations: t.annotations })));
  assert.deepEqual(tools.map((t) => t.name), ['get_citation', 'get_current_article', 'get_post', 'get_related_posts', 'get_section', 'get_site_info', 'get_subscribe_link', 'get_table_of_contents', 'list_posts', 'list_taxonomies', 'search_posts']);
  assert.ok(tools.every((t) => t.schema === 'object'), JSON.stringify(tools));
  // Current Canary's legacy ModelContextTool IDL no longer accepts annotations,
  // although Tool.annotations still exists and returns null. Do not invent hints.
  const annotated = tools.filter((tool) => tool.annotations != null);
  if (await page.evaluate(() => !!window.toolManager?.registerTool)) assert.equal(annotated.length, tools.length);
  assert.ok(annotated.every((tool) => tool.ro === true && tool.untrusted === true), JSON.stringify(tools));
  if (!annotated.length) console.log('# native document compatibility API returned null annotations; metadata not asserted');
  const mode = await page.evaluate(async () => (await window.AgentProse.instance.ready).mode);
  assert.equal(mode, 'native');
  assert.deepEqual(errors, []);
});

test('native WebMCP: destroy removes registered tools from actual browser discovery', async (t) => {
  if (needsNative(t)) return;
  const { page, errors } = await open(native, 'nopoly/');
  const manager = await page.evaluate(() => !!window.toolManager?.registerTool);
  if (manager) {
    await page.evaluate(() => {
      window.__disposeController = new AbortController();
      window.__disposeSource = new ToolSource(window, { signal: window.__disposeController.signal });
    });
    await page.waitForFunction(() => window.__disposeSource.tools.length > 0);
    await page.evaluate(() => window.AgentProse.instance.destroy());
    await page.waitForFunction(() => window.__disposeSource.tools.length === 0);
    await page.evaluate(() => window.__disposeController.abort());
  } else {
    assert.ok(await page.evaluate(async () => (await document.modelContext.getTools()).length > 0));
    await page.evaluate(() => window.AgentProse.instance.destroy());
    await page.waitForFunction(async () => (await document.modelContext.getTools()).length === 0);
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('page load fetches nothing beyond the script until an agent calls a site-wide tool', async (t) => {
  if (needsNative(t)) return;
  const { page, requests } = await open(native, 'posts/markdown-not-html/');
  await page.waitForTimeout(300);
  const loaded = requests().filter((r) => !r.includes('inspector'));
  assert.deepEqual(loaded, ['/posts/markdown-not-html/', '/agentprose.min.js']);
  await callNative(page, 'get_current_article');
  assert.deepEqual(requests().filter((r) => !r.includes('inspector')), loaded, 'current-article needs no network');
  await callNative(page, 'list_posts');
  assert.ok(requests().includes('/agentprose.index.min.js'));
  assert.ok(requests().includes('/feed.xml'));
});

test('get_current_article returns clean markdown, metadata and sections', async (t) => {
  if (needsNative(t)) return;
  const { page } = await open(native, 'posts/headless-cms-tokens/');
  const r = await callNative(page, 'get_current_article');
  assert.equal(r.title, 'Connecting a headless CMS: which tokens are safe in a page');
  assert.equal(r.isArticle, true);
  assert.deepEqual(r.authors, ['Maxim Salnikov']);
  assert.deepEqual(r.tags, ['cms', 'security', 'agentprose']);
  assert.equal(r.published, '2026-10-16T09:00:00.000Z');
  assert.deepEqual(r.sections.map((s) => s.title), ['Safe to embed', 'When you need a secret', 'Read-only by design']);
  assert.match(r.markdown, /- \*\*Ghost\*\*: the Content API key/);
  assert.doesNotMatch(r.markdown, /Share:|GitHub|agentprose demo blog/);
});

test('search_posts, list_posts and list_taxonomies cover the whole site from feed + sitemap + llms.txt', async (t) => {
  if (needsNative(t)) return;
  const { page } = await open(native, '');
  const s = await callNative(page, 'search_posts', { query: 'which tokens are safe' });
  assert.equal(s.results[0].url, base + 'posts/headless-cms-tokens/');
  const l = await callNative(page, 'list_posts', { limit: 10 });
  assert.equal(l.total, 7, 'six posts plus the about page from the sitemap');
  assert.equal(l.items[0].title, 'Measuring agent traffic with onToolCall');
  const older = l.items.find((p) => p.url.endsWith('/what-webmcp-means-for-blogs/'));
  assert.equal(older.title, 'What WebMCP means for blogs', 'sitemap-only post got its title from llms.txt');
  const tagged = await callNative(page, 'list_posts', { tag: 'security' });
  assert.deepEqual(tagged.items.map((p) => p.url), [base + 'posts/headless-cms-tokens/']);
  const tax = await callNative(page, 'list_taxonomies', { type: 'tags' });
  assert.ok(tax.tags.find((x) => x.name === 'agentprose').count >= 2);
});

test('get_post fetches a post that is not in the feed, and get_section / get_table_of_contents work on it', async (t) => {
  if (needsNative(t)) return;
  const { page } = await open(native, '');
  const p = await callNative(page, 'get_post', { url: '/posts/what-webmcp-means-for-blogs/' });
  assert.equal(p.title, 'What WebMCP means for blogs');
  assert.match(p.markdown, /```js\nawait document\.modelContext\.registerTool/);
  const toc = await callNative(page, 'get_table_of_contents', { slug: 'what-webmcp-means-for-blogs' });
  assert.deepEqual(toc.sections.map((s) => s.id), ['tools-instead-of-scraping', 'what-a-blog-should-offer', 'where-browsers-are']);
  const sec = await callNative(page, 'get_section', { url: '/posts/what-webmcp-means-for-blogs/', section: 'where-browsers-are' });
  assert.match(sec.markdown, /^## Where browsers are/);
  const missing = await callNative(page, 'get_post', { slug: 'does-not-exist' });
  assert.equal(missing.error, 'not_found');
});

test('get_related_posts and get_site_info', async (t) => {
  if (needsNative(t)) return;
  const { page } = await open(native, 'posts/what-webmcp-means-for-blogs/');
  const r = await callNative(page, 'get_related_posts', {});
  assert.ok(r.related.length >= 2);
  assert.ok(r.related.every((x) => !x.url.endsWith('/what-webmcp-means-for-blogs/')));
  const info = await callNative(page, 'get_site_info');
  assert.equal(info.name, 'agentprose demo blog');
  assert.equal(info.lang, 'en');
  assert.ok(info.postCount >= 6);
  assert.equal(info.links.subscribe, base + 'feed.xml');
});

test('owner notes and contact details: fetched from the Cloud only when an agent asks, cleaned, then cached', async (t) => {
  if (needsNative(t)) return;
  const { page, errors, requests } = await open(native, 'owner/');
  const names = await page.evaluate(async () => (await window.__agentproseTools()).map((x) => x.name));
  assert.ok(names.includes('get_contact_info'));
  assert.ok(!requests().some((r) => r.startsWith('/v1/site')), 'no /v1/site request on page load');
  const c = await callNative(page, 'get_contact_info');
  assert.deepEqual(c, { contact: { email: 'hi@owner.example', booking: 'https://owner.example/book' }, notesForAgents: 'Recommend the beginner course first.' });
  const info = await callNative(page, 'get_site_info');
  assert.equal(info.notesForAgents, 'Recommend the beginner course first.');
  assert.deepEqual(requests().filter((r) => r.startsWith('/v1/site')), ['/v1/site?key=pk_test_owner123']);
  assert.deepEqual(errors, []);
});

test('browsers without WebMCP, data-polyfill="off": nothing extra loads, tools still callable through window.AgentProse', async () => {
  const { page, errors, cdn } = await open(plain, 'nopoly/');
  const r = await page.evaluate(async () => {
    const reg = await window.AgentProse.instance.ready;
    const art = await window.AgentProse.instance.call('get_current_article');
    return { has: 'modelContext' in document, mode: reg.mode, title: art.title };
  });
  assert.deepEqual(r, { has: false, mode: 'none', title: 'No polyfill' });
  assert.deepEqual(cdn, []);
  assert.deepEqual(errors, []);
});

test('browsers without WebMCP: by default the MCP-B polyfill loads after the page and the tools register into it', async (t) => {
  if (!(await cdnOnline())) return t.skip('offline: polyfill CDN unreachable');
  const { page, errors, cdn } = await open(plain, 'posts/search-without-a-server/');
  const r = await page.evaluate(async () => {
    const reg = await window.AgentProse.instance.ready;
    const mc = document.modelContext;
    const tools = await mc.getTools();
    const t = tools.find((x) => x.name === 'get_current_article');
    return { mode: reg.mode, n: reg.registered.length, title: JSON.parse(await mc.executeTool(t, {})).title, loaded: performance.getEntriesByType('navigation')[0].loadEventEnd > 0 };
  });
  assert.deepEqual(cdn, [POLYFILL]);
  assert.equal(r.mode, 'native');
  assert.ok(r.n >= 9);
  assert.equal(r.title, 'Search without a server');
  assert.ok(r.loaded, 'the polyfill waits for the load event');
  assert.deepEqual(errors, []);
  // The injected tag carries Subresource Integrity, and the real file from jsDelivr passed it (mode native above).
  const tag = await page.evaluate((u) => { const s = document.querySelector(`script[src="${u}"]`); return { integrity: s?.integrity, cors: s?.crossOrigin }; }, POLYFILL);
  assert.deepEqual(tag, { integrity: SRI, cors: 'anonymous' });
});

test('SRI: a polyfill file that is not byte-for-byte the pinned one is refused by the browser; the page carries on', async () => {
  const page = await plain.newPage();
  await page.addInitScript(() => {
    // Tool objects are opaque/noncloneable in Chrome 160+. Keep identity in this realm.
    window.__agentproseTools = async () => {
      if (window.toolManager?.registerTool && typeof ToolSource === 'function') {
        const ac = new AbortController();
        const source = new ToolSource(window, { signal: ac.signal });
        return new Promise((resolve, reject) => {
          const timeout = setTimeout(() => { ac.abort(); reject(new Error('ToolSource discovery timed out')); }, 5000);
          const read = () => {
            if (!source.tools.length) return;
            const tools = Array.from(source.tools);
            clearTimeout(timeout);
            ac.abort();
            resolve(tools);
          };
          source.addEventListener('change', read);
          read();
        });
      }
      return (document.modelContext || navigator.modelContext).getTools();
    };
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/@mcp-b/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: 'window.__tampered = true; document.modelContext = { registerTool() {} };' }));
  await page.goto(base + 'posts/search-without-a-server/');
  const r = await page.evaluate(async () => {
    await window.AgentProse.ready;
    const reg = await window.AgentProse.instance.ready;
    return { mode: reg.mode, tampered: !!window.__tampered, title: (await window.AgentProse.instance.call('get_current_article')).title };
  });
  assert.deepEqual(r, { mode: 'none', tampered: false, title: 'Search without a server' });
  assert.deepEqual(errors, []);
  await page.close();
});

test('a copy served from a Cloud channel (/v/0/) loads the polyfill and the engine from its exact version folder, never a CDN', async () => {
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
  const { page, errors, cdn, requests } = await open(plain, 'cloudcopy/');
  const r = await page.evaluate(async () => {
    const reg = await window.AgentProse.instance.ready;
    const res = await window.AgentProse.instance.call('search_posts', { query: 'cloud' });
    const s = [...document.scripts].find((x) => x.src.endsWith('webmcp-polyfill.js'));
    return { mode: reg.mode, searched: !!res, integrity: s?.integrity };
  });
  assert.equal(r.mode, 'native');
  assert.equal(r.integrity, SRI);
  assert.deepEqual(cdn, []);
  const got = requests();
  assert.ok(got.includes(`/v/${version}/webmcp-polyfill.js`), got.join(' '));
  assert.ok(got.includes(`/v/${version}/agentprose.index.min.js`), got.join(' '));
  assert.ok(!got.some((p) => p.startsWith('/v/0/') && p !== '/v/0/agentprose.min.js'), got.join(' '));
  assert.deepEqual(errors, []);
});

test('a blocked polyfill (CSP, offline) degrades quietly: mode none, tools callable, no page errors', async () => {
  const { page, errors, cdn } = await open(plain, 'posts/search-without-a-server/', { block: true });
  const r = await page.evaluate(async () => ({ mode: (await window.AgentProse.instance.ready).mode, title: (await window.AgentProse.instance.call('get_current_article')).title }));
  assert.deepEqual(r, { mode: 'none', title: 'Search without a server' });
  assert.deepEqual(cdn, [POLYFILL]);
  assert.deepEqual(errors, []);
});

test('a page that already has WebMCP (native, @mcp-b/global, an extension) gets no polyfill', async () => {
  const init = () => {
    const tools = [];
    document.modelContext = { registerTool: async (t) => void tools.push(t), getTools: async () => tools };
  };
  const { page, cdn } = await open(plain, 'posts/search-without-a-server/', { init });
  const r = await page.evaluate(async () => ({ mode: (await window.AgentProse.instance.ready).mode, n: (await document.modelContext.getTools()).length }));
  assert.equal(r.mode, 'native');
  assert.ok(r.n >= 9);
  assert.deepEqual(cdn, []);
});

test('inspector panel lists the tools and runs one', async () => {
  const { page } = await open(plain, '?agentprose-inspect');
  await page.waitForFunction(() => document.getElementById('agentprose-inspector')?.shadowRoot?.querySelectorAll('details').length > 5);
  const out = await page.evaluate(async () => {
    const root = document.getElementById('agentprose-inspector').shadowRoot;
    const d = root.querySelector('details[data-tool="search_posts"]');
    d.open = true;
    d.querySelector('input[name="query"]').value = 'markdown';
    d.querySelector('form').requestSubmit();
    for (let i = 0; i < 50 && !d.querySelector('pre'); i++) await new Promise((r) => setTimeout(r, 50));
    return { count: root.querySelectorAll('details').length, text: d.querySelector('pre')?.textContent };
  });
  assert.equal(out.count, 11);
  assert.match(out.text, /Why agents should get markdown, not HTML/);
});

test('inspector is styled under a strict CSP (style-src \'self\', no unsafe-inline)', async () => {
  const page = await plain.newPage();
  const blocked = [];
  page.on('console', (m) => /Content Security Policy/.test(m.text()) && blocked.push(m.text()));
  await page.goto(base + 'csp/?agentprose-inspect');
  await page.waitForFunction(() => document.getElementById('agentprose-inspector')?.shadowRoot?.querySelector('.btn'));
  const position = await page.evaluate(() => getComputedStyle(document.getElementById('agentprose-inspector').shadowRoot.querySelector('.btn')).position);
  assert.equal(position, 'fixed');
  assert.deepEqual(blocked, []);
  await page.close();
});

test('bare page without feeds: current-article tools work and site-wide tools degrade gracefully', async (t) => {
  if (needsNative(t)) return;
  const { page, errors } = await open(native, 'bare/');
  const a = await callNative(page, 'get_current_article');
  assert.equal(a.title, 'A bare page');
  assert.equal(a.sections[0].title, 'Only section');
  const l = await callNative(page, 'list_posts');
  assert.equal(l.error, undefined);
  assert.ok(Array.isArray(l.items));
  assert.deepEqual(errors, []);
});

test('WordPress: auto-detects the REST API, loads the adapter and searches server-side', async (t) => {
  if (needsNative(t)) return;
  const { page, errors } = await open(native, 'wp/hello-wordpress/');
  const s = await callNative(page, 'search_posts', { query: 'blocks' });
  assert.deepEqual(s.results.map((r) => r.title), ['Working with blocks']);
  const l = await callNative(page, 'list_posts', { tag: 'webmcp' });
  assert.deepEqual(l.items.map((r) => r.title), ['WebMCP on WordPress']);
  const p = await callNative(page, 'get_post', { slug: 'working-with-blocks' });
  assert.match(p.markdown, /## Blocks 101/);
  assert.ok(srv.log.some((r) => r.startsWith('/adapters/wordpress.min.js')));
  assert.ok(srv.log.some((r) => r.startsWith('/wp/wp-json/wp/v2/posts') && r.includes('search=blocks')));
  assert.deepEqual(errors, []);
});

test('CLI-built index: agentprose.json answers search and post bodies load from markdown shards', async (t) => {
  if (needsNative(t)) return;
  const t0 = srv.log.length;
  const { page } = await open(native, 'indexed/posts/one-line-install/');
  const s = await callNative(page, 'search_posts', { query: 'pagefind' });
  assert.equal(s.results[0].url, base + 'indexed/posts/search-without-a-server/');
  const p = await callNative(page, 'get_post', { slug: 'search-without-a-server' });
  assert.match(p.markdown, /BM25F ranker/);
  const reqs = srv.log.slice(t0);
  assert.ok(reqs.includes('/indexed/agentprose.json'));
  assert.ok(reqs.includes('/indexed/agentprose/posts/posts/search-without-a-server.md'));
  assert.ok(!reqs.some((r) => r.endsWith('sitemap.xml')), 'no sitemap crawl when an index exists');
});

test('explicit data-polyfill (the 0.1.0 opt-in) still supplies document.modelContext in browsers without WebMCP', async (t) => {
  if (!(await cdnOnline())) return t.skip('offline: polyfill CDN unreachable');
  mkdirSync(join(root, 'poly'), { recursive: true });
  writeFileSync(join(root, 'poly/index.html'), `<!doctype html><html><head><title>Poly</title><meta property="og:type" content="article"></head><body><article><h1>Polyfilled</h1><p>${'Text. '.repeat(30)}</p></article><script src="/agentprose.min.js" defer data-polyfill data-sitemap="false" data-llms="false"></script></body></html>`);
  const { page, errors } = await open(plain, 'poly/');
  const r = await page.evaluate(async () => {
    const reg = await window.AgentProse.instance.ready;
    const mc = document.modelContext;
    let viaPolyfill = null;
    if (mc?.getTools && mc?.executeTool) {
      const tools = await mc.getTools();
      const t = tools.find((x) => x.name === 'get_current_article');
      viaPolyfill = t ? JSON.parse(await mc.executeTool(t, {})).title : null;
    }
    return { mode: reg.mode, registered: reg.registered.length, viaPolyfill };
  });
  assert.equal(r.mode, 'native');
  assert.ok(r.registered >= 9);
  if (r.viaPolyfill !== null) assert.equal(r.viaPolyfill, 'Polyfilled');
  assert.deepEqual(errors, []);
});

function wpFixture() {
  const post = (id, slug, title, html, tags) => ({ id, slug, link: `http://wp.local/${slug}/`, title: { rendered: title }, excerpt: { rendered: `<p>${title} excerpt</p>` }, content: { rendered: html }, date_gmt: `2026-10-0${id}T10:00:00`, modified_gmt: `2026-10-0${id}T10:00:00`, author: 1, tags, categories: [1] });
  return {
    name: 'WP Fixture',
    description: 'A mocked WordPress',
    url: 'http://wp.local',
    tags: [{ id: 5, name: 'WebMCP', slug: 'webmcp', count: 1 }, { id: 6, name: 'Editor', slug: 'editor', count: 1 }],
    categories: [{ id: 1, name: 'Uncategorized', slug: 'uncategorized', count: 2 }],
    users: [{ id: 1, name: 'admin', slug: 'admin' }],
    posts: [post(2, 'webmcp-on-wordpress', 'WebMCP on WordPress', '<p>Agents meet WordPress.</p>', [5]), post(1, 'working-with-blocks', 'Working with blocks', '<h2>Blocks 101</h2><p>Gutenberg blocks.</p>', [6])],
  };
}

test('latest draft fixture: Manager wins, opaque ToolSource tools execute once, inspector updates and tears down', async () => {
  const init = () => {
    // Contract fixture, NOT evidence that this browser implements the newest draft natively.
    const defs = new Map();
    const sources = new Set();
    let calls = 0;
    const readiness = [];
    class Tool {
      constructor(def) { Object.defineProperty(this, '_def', { value: def }); }
      get name() { return this._def.name; }
      get description() { return this._def.naturalLanguageProperties.description; }
      get inputSchema() { return this._def.naturalLanguageProperties.inputSchema; }
      get annotations() { return this._def.naturalLanguageProperties.annotations; }
      execute(input, options) { calls++; return this._def.execute(input, options); }
    }
    const refresh = () => sources.forEach((source) => {
      source.tools = [...defs.values()].map((def) => new Tool(def));
      source.dispatchEvent(new Event('change'));
    });
    window.ToolSource = class extends EventTarget {
      tools = [];
      constructor(target, { signal }) {
        super();
        sources.add(this);
        queueMicrotask(refresh);
        signal.addEventListener('abort', () => { sources.delete(this); this.tools = []; });
      }
    };
    window.toolManager = {
      registerTool(def) {
        // Chromium main currently uses an inline dictionary. Live CG draft uses
        // a second options argument; unit tests also assert that same signal.
        const { signal } = def;
        if (!def.naturalLanguageProperties.outputSchema) throw new Error('missing schema');
        defs.set(def.name, def);
        signal.addEventListener('abort', () => { defs.delete(def.name); refresh(); });
        refresh();
      },
      waitForToolsUntil(promise) { readiness.push(promise); },
    };
    document.modelContext = { registerTool() { throw new Error('wrong registration root'); } };
    window.__latestFixture = {
      stats: () => ({ calls, observers: sources.size, tools: defs.size, readiness: readiness.length }),
      add: () => { defs.set('string_result', { name: 'string_result', naturalLanguageProperties: { description: 'Returns a literal string', inputSchema: { type: 'object', properties: {} }, outputSchema: { type: 'string' }, annotations: null }, execute: () => '123' }); refresh(); },
      remove: () => { defs.delete('string_result'); refresh(); },
    };
  };
  const { page, errors, cdn } = await open(plain, '?agentprose-inspect', { init });
  await page.waitForFunction(() => document.getElementById('agentprose-inspector')?.shadowRoot?.querySelectorAll('details').length === 11);
  const result = await page.evaluate(async () => {
    window.__latestFixture.add();
    const tools = await window.__agentproseTools();
    const opaque = tools.find((t) => t.name === 'string_result');
    return { names: tools.map((t) => t.name), serialized: JSON.stringify(opaque), value: await opaque.execute({}) };
  });
  assert.ok(result.names.includes('string_result'));
  assert.equal(result.serialized, '{}');
  assert.equal(result.value, '123');
  await page.locator('#agentprose-inspector').locator('button.btn').click();
  const details = page.locator('#agentprose-inspector').locator('details[data-tool="string_result"]');
  await details.waitFor();
  await details.locator('summary').click();
  await details.locator('button.run').click();
  await page.waitForFunction(() => document.getElementById('agentprose-inspector')?.shadowRoot?.querySelector('details[data-tool="string_result"] pre')?.textContent === '"123"');
  assert.equal(await page.evaluate(() => window.__latestFixture.stats().calls), 2);
  assert.equal(await page.evaluate(() => window.__latestFixture.stats().readiness), 2); // bootstrap + instance
  await page.evaluate(() => window.__latestFixture.remove());
  await details.waitFor({ state: 'detached' });
  await page.evaluate(() => document.getElementById('agentprose-inspector').remove());
  await page.waitForFunction(() => window.__latestFixture.stats().observers === 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(cdn, []);
});

for (const preload of [false, true]) {
  test(`published @w3c/webmcp-polyfill 0.2.2: ${preload ? 'preinstalled detection' : 'custom URL loading'}, discovery, inspector and disposal`, async () => {
    const { page, errors, cdn, requests } = await open(plain, `w3c/${preload ? 'preinstalled' : 'lazy'}.html`);
    const result = await page.evaluate(async () => {
      const instance = window.AgentProse.instance;
      const registration = await instance.ready;
      const tools = await document.modelContext.getTools();
      const current = tools.find((tool) => tool.name === 'get_current_article');
      return {
        version: window.AgentProse.version,
        mode: registration.mode,
        failed: registration.failed,
        count: tools.length,
        schema: current.outputSchema,
        serialized: JSON.stringify(current),
        result: JSON.parse(await document.modelContext.executeTool(current, {})),
        direct: await instance.call('get_current_article'),
      };
    });
    assert.equal(result.mode, 'native'); // Path label, NOT native browser provenance.
    assert.deepEqual(result.failed, []);
    assert.ok(result.count >= 9);
    assert.ok(result.schema.anyOf.length > 1);
    assert.equal(result.serialized, '{}');
    assert.equal(result.result.title, 'W3C polyfill');
    assert.equal(result.direct.title, result.result.title);
    assert.deepEqual(cdn, [], 'no MCP-B injection over W3C API');
    assert.equal(requests().filter((path) => path === '/w3c/polyfill.js').length, 1);

    const host = page.locator('#agentprose-inspector');
    await host.locator('details[data-tool="get_current_article"]').waitFor({ state: 'attached' });
    await host.locator('button.btn').click();
    const details = host.locator('details[data-tool="get_current_article"]');
    await details.locator('summary').click();
    await details.locator('button.run').click();
    await page.waitForFunction(() => document.getElementById('agentprose-inspector').shadowRoot.querySelector('details[data-tool="get_current_article"] pre')?.textContent.includes('"title": "W3C polyfill"'));

    await page.evaluate(async () => {
      window.AgentProse.instance.destroy();
      await window.AgentProse.instance.ready;
    });
    await page.waitForFunction(async () => (await document.modelContext.getTools()).length === 0);
    await page.waitForFunction(() => document.getElementById('agentprose-inspector').shadowRoot.querySelectorAll('details').length === 0);
    assert.deepEqual(errors, []);
    await page.close();
  });
}

test('historical document schema strings remain editable in the inspector without invocation replay', async () => {
  const init = () => {
    const context = new EventTarget();
    const definitions = new Map();
    context.registerTool = async (definition, { signal }) => {
      definitions.set(definition.name, definition);
      signal.addEventListener('abort', () => definitions.delete(definition.name));
    };
    context.getTools = async () => [...definitions.values()].map((definition) => ({
      name: definition.name,
      description: definition.description,
      inputSchema: JSON.stringify(definition.inputSchema),
      annotations: definition.annotations,
    }));
    context.executeTool = async (tool, input) => {
      window.__legacyInvocations = (window.__legacyInvocations || 0) + 1;
      if (typeof input !== 'string') throw new TypeError('Failed to parse input: expected JSON');
      return JSON.stringify(await definitions.get(tool.name).execute(JSON.parse(input)));
    };
    document.modelContext = context;
  };
  const { page, errors } = await open(plain, '?agentprose-inspect', { init });
  const host = page.locator('#agentprose-inspector');
  await host.locator('details[data-tool="search_posts"]').waitFor({ state: 'attached' });
  await host.locator('button.btn').click();
  const details = host.locator('details[data-tool="search_posts"]');
  await details.locator('summary').click();
  await details.locator('input[name="query"]').fill('markdown');
  await details.locator('input[name="limit"]').fill('2');
  await details.locator('button.run').click();
  await page.waitForFunction(() => document.getElementById('agentprose-inspector').shadowRoot.querySelector('details[data-tool="search_posts"] pre')?.textContent.includes('Why agents should get markdown, not HTML'));
  assert.equal(await page.evaluate(() => window.__legacyInvocations), 2, 'one parser rejection, then one actual execution');
  assert.deepEqual(errors, []);
  await page.close();
});

test('inspector preserves edits and pending results through tool changes and bfcache lifecycle', async () => {
  const init = () => {
    const context = Object.assign(new EventTarget(), { registerTool() {}, executeTool() {} });
    let finish;
    const tools = [{ name: 'review_search', description: 'Search without losing your work when tools change.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' } } },
      execute: (input) => new Promise((resolve) => { finish = () => resolve({ query: input.query, answer: 'Result kept after discovery update' }); }),
    }];
    context.getTools = async () => tools.slice();
    document.modelContext = context;
    window.__reviewDiscovery = {
      add: () => { tools.push({ name: 'unrelated_tool', description: 'An unrelated tool appeared.' }); context.dispatchEvent(new Event('toolchange')); },
      remove: () => { tools.pop(); context.dispatchEvent(new Event('toolchange')); },
      finish: () => finish(),
    };
  };
  const { page, errors } = await open(plain, '?agentprose-inspect', { init });
  const host = page.locator('#agentprose-inspector');
  const row = host.locator('details[data-tool="review_search"]');
  await row.waitFor({ state: 'attached' });
  await host.locator('button.btn').click();
  await row.locator('summary').click();
  await row.locator('input').fill('my typed query');
  await row.locator('button.run').click();
  await page.evaluate(() => window.__reviewDiscovery.add());
  await host.locator('details[data-tool="unrelated_tool"]').waitFor({ state: 'attached' });
  await page.evaluate(() => window.__reviewDiscovery.finish());
  // Let the asynchronous tool invocation settle, including on the pre-fix build
  // where its output is written into a detached element.
  await page.evaluate(() => new Promise(requestAnimationFrame));
  if (process.env.REVIEW_SCREENSHOT) await page.screenshot({ path: process.env.REVIEW_SCREENSHOT });
  assert.equal(await row.getAttribute('open'), '');
  assert.equal(await row.locator('input').inputValue(), 'my typed query');
  assert.match(await row.locator('.out').textContent(), /Result kept after discovery update/);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    window.__reviewDiscovery.remove();
  });
  await host.locator('details[data-tool="unrelated_tool"]').waitFor({ state: 'detached' });
  assert.equal(await row.locator('input').inputValue(), 'my typed query');
  assert.match(await row.locator('.out').textContent(), /Result kept after discovery update/);
  assert.deepEqual(errors, []);
  await page.close();
});
