// Output contracts describe JSON wire values (undefined optional fields are omitted).
// Keep open objects for adapter/owner metadata extensions; no browser validation is assumed.
const str = { type: 'string' };
const num = { type: 'number' };
const bool = { type: 'boolean' };
const array = (items: any) => ({ type: 'array', items });
const object = (properties: any, required: string[] = []) => ({ type: 'object', properties, required });
const strings = array(str);
const post = object({
  url: str, title: str, summary: str, published: str, updated: str,
  tags: strings, categories: strings, authors: strings, readingMinutes: num, score: num,
}, ['url', 'title']);
const heading = object({ id: str, title: str, level: num }, ['id', 'title', 'level']);
const sections = array(heading);
const body = object({
  ...post.properties, sections, markdown: str, length: num, truncated: bool, next_offset: num,
}, ['url', 'title', 'markdown', 'sections', 'length', 'truncated']);
const section = object({ url: str, title: str, section: heading, markdown: str }, ['url', 'title', 'section', 'markdown']);
const error = object({ error: str, message: str, url: str, sections: strings }, ['error']);
const term = array(object({ name: str, count: num, url: str }, ['name']));
const contact = object({ email: str, phone: str, url: str, booking: str, hours: str, address: str });
const success: Record<string, any> = {
  get_current_article: body,
  search_posts: object({ query: str, count: num, results: array(post) }, ['query', 'count', 'results']),
  list_posts: object({ total: num, offset: num, items: array(post), next_offset: num }, ['offset', 'items']),
  get_post: { anyOf: [body, section] },
  list_taxonomies: object({ tags: term, categories: term, authors: term }),
  get_related_posts: object({ url: str, title: str, related: array(post) }, ['url', 'title', 'related']),
  get_table_of_contents: object({ url: str, title: str, sections }, ['url', 'title', 'sections']),
  get_section: section,
  get_citation: object({ ...post.properties, site: str, citation: str, found: bool, quoteUrl: str }, ['url', 'title', 'citation']),
  get_site_info: object({
    name: str, description: str, url: str, lang: str, logo: str, feeds: strings, sitemap: str, llmsTxt: str,
    generator: str, links: { type: 'object', additionalProperties: str }, notesForAgents: str,
    contact, postCount: num, latestPost: str, contentSource: str,
  }, ['url', 'contentSource']),
  get_contact_info: object({ contact, contactPage: str, notesForAgents: str }),
  get_subscribe_link: object({ url: str, feeds: strings }, ['url']),
  get_comments_link: object({ url: str }, ['url']),
  navigate_to: object({ navigating: str }, ['navigating']),
};

export function outputSchema(name: string): Record<string, unknown> {
  return { type: 'object', anyOf: [success[name], error] };
}
