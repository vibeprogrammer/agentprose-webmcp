import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Ajv from 'ajv';
import { createAgentTools } from '../../src/index';
import { staticAdapter } from '../../src/adapters/generic';
import { instrument } from '../../src/core/register';

const ajv = new Ajv({ strict: false });
const posts = [{ url: 'https://ex.com/posts/test/', slug: 'test', title: 'Test', tags: ['WebMCP'], authors: ['Ada'], markdown: '## Intro\n\nHello.', published: '2026-12-24' }];
const make = () => createAgentTools({
  register: false, adapter: staticAdapter(posts), navigate: true,
  contact: { email: 'hi@example.com' }, links: { subscribe: '/feed', comments: '/comments' },
});
beforeEach(() => {
  document.head.innerHTML = '<title>Site</title><meta property="og:type" content="article">';
  document.body.innerHTML = '<article><h1>Test</h1><h2>Intro</h2><p>Hello.</p></article>';
});
afterEach(() => vi.restoreAllMocks());

describe('built-in output schemas', () => {
  it('validates representative JSON success values for every built-in and optional tool', async () => {
    vi.useFakeTimers(); // navigation is scheduled, not performed in the test DOM
    try {
      const inst = make();
      const inputs: Record<string, any> = {
        search_posts: { query: 'test' }, get_post: { slug: 'test' }, get_section: { section: 'Intro' },
        get_citation: { quote: 'Hello.' }, navigate_to: { url: '/posts/test/' },
      };
      for (const t of inst.tools) {
        const validate = ajv.compile(t.outputSchema!);
        const value = JSON.parse(JSON.stringify(await inst.call(t.name, inputs[t.name])));
        expect(validate(value), `${t.name}: ${JSON.stringify(validate.errors)}`).toBe(true);
        expect(validate(42), `${t.name} must not be a vacuous schema`).toBe(false);
        const failure = instrument({ ...t, execute() { throw new Error('offline'); } }, {});
        expect(validate(await failure.execute({})), t.name + ' tool_failed').toBe(true);
      }
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });
  it.each([
    ['search_posts', {}], ['get_post', {}], ['get_post', { slug: 'missing' }],
    ['get_post', { slug: 'test', section: 'missing' }], ['get_section', {}],
    ['get_section', { section: 'missing' }], ['get_section', { slug: 'missing', section: 'Intro' }],
    ['get_related_posts', { slug: 'missing' }], ['get_table_of_contents', { slug: 'missing' }],
    ['get_citation', { slug: 'missing' }], ['navigate_to', { url: 'https://other.example/' }],
  ])('validates domain error envelope from %s (%j)', async (name, input) => {
    const inst = make();
    const value = await inst.call(name as string, input as any);
    expect(value).toHaveProperty('error');
    expect(ajv.compile(inst.tools.find((t) => t.name === name)!.outputSchema!)(value)).toBe(true);
  });
  it('validates paging, one-section post, taxonomy subset and unknown content trust', async () => {
    const inst = make();
    for (const [name, input] of [
      ['get_post', { slug: 'test', section: 'Intro' }], ['list_taxonomies', { type: 'tags' }],
      ['list_posts', { limit: 1, offset: 1 }], ['get_post', { slug: 'test', offset: 5 }],
    ] as const) {
      const value = JSON.parse(JSON.stringify(await inst.call(name, input)));
      const validate = ajv.compile(inst.tools.find((t) => t.name === name)!.outputSchema!);
      expect(validate(value), JSON.stringify(validate.errors)).toBe(true);
    }
  });
});

describe('review output contract regressions', () => {
  it('declares an object root for every built-in output schema', () => {
    for (const t of make().tools) expect(t.outputSchema, t.name).toHaveProperty('type', 'object');
  });
  it('validates Sanity results without excerpt, description or body', async () => {
    const { sanity } = await import('../../src/adapters/sanity');
    const { parse, evaluate } = await import('groq-js');
    const adapter = sanity({ projectId: 'p1', client: {
      fetch: async (query, params = {}) => (await evaluate(parse(query, { params }), {
        params, dataset: [{ _id: 'empty', _type: 'post', title: 'Empty', slug: { current: 'empty' } }],
      })).get(),
    } });
    const inst = createAgentTools({ register: false, adapter });
    for (const [name, input] of [['list_posts', {}], ['search_posts', { query: 'Empty' }], ['get_post', { slug: 'empty' }]] as const) {
      const value = JSON.parse(JSON.stringify(await inst.call(name, input)));
      const validate = ajv.compile(inst.tools.find((t) => t.name === name)!.outputSchema!);
      expect(validate(value), `${name}: ${JSON.stringify(validate.errors)}`).toBe(true);
      expect(JSON.stringify(value)).not.toContain('"summary":null');
    }
  });
});
