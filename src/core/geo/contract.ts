import type { AdapterBuild, AdapterBuildContext } from "../db/contract";

// What analytics knows about a visitor. An adapter uses whichever it needs: a database or an
// outside service reads the address, a CDN that already looked it up leaves it in a header.
export type GeoVisitor = {
  ip: string | null;
  headers: Headers;
};

export type GeoAdapter = {
  // ISO 3166-1 alpha-2 ("ID"), or null when unknown. It runs after the response is sent, so it
  // may be slow, but one that calls a service should set its own timeout and cache.
  country(visitor: GeoVisitor): string | null | Promise<string | null>;
  // What `njin build` / `njin build:worker` must ship for it, if anything.
  build?(
    ctx: AdapterBuildContext,
  ): Promise<AdapterBuild | void> | AdapterBuild | void;
};
