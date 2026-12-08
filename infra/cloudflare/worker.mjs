const portfolioOrigin = 'https://d2uhyw64yc3r8i.cloudfront.net';

export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    const upstream = new URL(portfolioOrigin);
    upstream.pathname = incoming.pathname;
    upstream.search = incoming.search;

    const forwarded = new Request(upstream, request);
    return fetch(forwarded, { redirect: 'manual' });
  },
};
