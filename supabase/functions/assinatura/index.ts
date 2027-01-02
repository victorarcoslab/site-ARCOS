import { assinatura } from '../_shared/premium.ts'
Deno.serve(request => assinatura(request, Deno.env.toObject()))
