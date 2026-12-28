export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith('/cadernos/')) return env.ASSETS.fetch(request)
    if (!['GET','HEAD'].includes(request.method)) return new Response(null, {status:405})
    const target = catalog[pathname]
    if (!target) return new Response(null, {status:404})
    for(const source of Array.isArray(target)?target:[target])try {
      // Only published PDF locations. Never send browser cookies to third parties.
      let next=source,upstream
      for(let i=0;i<3;i++){
       upstream=await fetch(next,{
        method:request.method, redirect:'manual',
        headers:{Accept:'application/pdf'}, signal:AbortSignal.timeout(15000)
      })
       if(![301,302,303,307,308].includes(upstream.status))break
       const location=upstream.headers.get('location')
       await upstream.body?.cancel()
       if(!location)break
       const u=new URL(location,next)
       if(!pathname.startsWith('/cadernos/vest-')||u.origin!==new URL(source).origin||u.username||u.password||!u.pathname.toLowerCase().endsWith('.pdf'))break
       next=u.href
      }
      if (upstream.status !== 200 || /text\/html/i.test(upstream.headers.get('Content-Type') || '')) {
        await upstream.body?.cancel()
        continue
      }
      return new Response(upstream.body, {headers:{
        'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="caderno.pdf"',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'",
        'Cache-Control':'public, max-age=3600'
      }})
    } catch { continue }
    return new Response(null,{status:502})
  }
}
