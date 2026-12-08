// Aliased in place of `node:sqlite` when building for Cloudflare Workers (which has no node:sqlite).
export class DatabaseSync { constructor() { throw new Error('node:sqlite is not available on Cloudflare') } }
