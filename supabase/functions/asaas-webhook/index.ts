import { webhook } from '../_shared/premium.ts'
Deno.serve(request => webhook(request, Deno.env.toObject()))
