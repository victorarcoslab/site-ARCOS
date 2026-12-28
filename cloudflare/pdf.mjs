export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith('/cadernos/')) return env.ASSETS.fetch(request)
    if (!['GET','HEAD'].includes(request.method)) return new Response(null, {status:405})
    const target = catalog[pathname]
    if (!target) return new Response(null, {status:404})
    try {
      // Only published PDF locations. Never send browser cookies to third parties.
      const upstream = await fetch(target, {
        method:request.method, redirect:'manual',
        headers:{Accept:'application/pdf'}, signal:AbortSignal.timeout(15000)
      })
      if (upstream.status !== 200 || /text\/html/i.test(upstream.headers.get('Content-Type') || '')) {
        await upstream.body?.cancel()
        return new Response('Consulte o caderno na fonte oficial.', {status:502})
      }
      return new Response(upstream.body, {headers:{
        'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="caderno.pdf"',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",
        'Cache-Control':'public, max-age=3600'
      }})
    } catch { return new Response(null, {status:502}) }
  }
}
