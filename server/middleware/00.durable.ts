// Cloudflare: the Worker front door forwards every dynamic request into the single Durable Object,
// where the database lives. Inside the DO (cf.durable is set) the request is handled normally.
export default defineEventHandler(async (event) => {
  const cf = (event.context as any)._platform?.cloudflare ?? (event.context as any).cloudflare
  if (!cf?.durableFetch || cf.durable) return
  const hasBody = !['GET', 'HEAD'].includes(event.method)
  const body = hasBody ? await readRawBody(event, false) : undefined
  return cf.durableFetch(new Request(cf.url.toString(), { method: event.method, headers: cf.request.headers, body: body as any }))
})
