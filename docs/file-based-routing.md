# File-based routing

Files in `src/views/pages/` map to routes:

```
pages/index.edge            → GET /
pages/about.edge            → GET /about
pages/blog/index.edge       → GET /blog
pages/blog/[slug].edge      → GET /blog/:slug
pages/portfolio/[id]/index.edge  → GET /portfolio/:id
```
