// Subscription rules shared by the two Edge Functions. The student pays on Asaas pages, so card data never reaches this code.
type Env = Record<string, string | undefined>
type Data = Record<string, any>

const ORIGINS = ['https://arcoslab.com', 'https://www.arcoslab.com', 'https://preparacao.arcoslab.pages.dev']
const ASAAS = ['https://api-sandbox.asaas.com/v3', 'https://api.asaas.com/v3']

class Refused extends Error {
 status: number
 constructor(message: string, status = 400) {
  super(message)
  this.status = status
 }
}

function secretKey(env: Env) {
 const keys = env.SUPABASE_SECRET_KEYS && JSON.parse(env.SUPABASE_SECRET_KEYS)
 return keys?.default || env.SUPABASE_SERVICE_ROLE_KEY || ''
}

async function db(env: Env, name: string, args: Data) {
 const key = secretKey(env)
 // The older service_role key is a JWT and also goes in Authorization. The new secret keys must not.
 const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
 if (key.split('.').length === 3) headers.Authorization = 'Bearer ' + key
 const answer = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/' + name, {
  method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(15000)
 })
 const text = await answer.text()
 const data = text ? JSON.parse(text) : null
 if (answer.ok) return data
 if (data?.code === 'P0001') throw new Refused(data.message, 409)
 throw Error('Banco: ' + name + ' ' + answer.status)
}

// Returns null for 404, so that something already removed counts as removed.
async function asaas(env: Env, method: string, path: string, body?: Data) {
 const base = env.ASAAS_API_URL || ASAAS[0]
 if (!ASAAS.includes(base) || !env.ASAAS_API_KEY) throw Error('Asaas sem configuração')
 const answer = await fetch(base + path, {
  method, redirect: 'error', signal: AbortSignal.timeout(20000),
  headers: { access_token: env.ASAAS_API_KEY, 'User-Agent': 'assinatura/1.0', 'Content-Type': 'application/json' },
  body: body && JSON.stringify(body)
 })
 if (answer.status === 404) return null
 const data = await answer.json().catch(() => null)
 if (!answer.ok || !data) throw Error('Asaas: ' + method + ' ' + path.split('/')[1] + ' ' + answer.status)
 return data
}

function payUrl(value: unknown) {
 try {
  const url = new URL(String(value))
  return url.protocol === 'https:' && (url.hostname === 'asaas.com' || url.hostname.endsWith('.asaas.com')) ? url.href : null
 } catch {
  return null
 }
}

async function remove(env: Env, path: string) {
 const current = await asaas(env, 'GET', path)
 if (current && !current.deleted) await asaas(env, 'DELETE', path)
}
// Removing a subscription at Asaas also removes its unpaid charges.
const stopCharging = (env: Env, id: string) => remove(env, '/subscriptions/' + id)

async function derive(env: Env, purpose: string) {
 const bytes = (text: string) => new TextEncoder().encode(text)
 const key = await crypto.subtle.importKey('raw', bytes(env.ASAAS_API_KEY!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes(purpose))), byte => byte.toString(16).padStart(2, '0')).join('')
}

const EVENTS = ['PAYMENT_CREATED', 'PAYMENT_UPDATED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED', 'PAYMENT_OVERDUE', 'PAYMENT_DELETED', 'PAYMENT_RESTORED',
 'PAYMENT_REFUNDED', 'PAYMENT_REFUND_IN_PROGRESS', 'PAYMENT_RECEIVED_IN_CASH_UNDONE', 'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE',
 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL', 'PAYMENT_DUNNING_RECEIVED', 'SUBSCRIPTION_CREATED', 'SUBSCRIPTION_UPDATED', 'SUBSCRIPTION_INACTIVATED', 'SUBSCRIPTION_DELETED']

// No link is offered unless Asaas will report the payment. The notice password comes from the API key, so a new key updates the webhook.
async function ensureWebhook(env: Env) {
 const url = env.SUPABASE_URL + '/functions/v1/asaas-webhook'
 const name = 'Arcos Lab ' + (await derive(env, 'nome')).slice(0, 12)
 const ours = (await asaas(env, 'GET', '/webhooks?limit=100'))?.data?.find((hook: Data) => hook.url === url)
 if (ours?.name === name && ours.enabled && !ours.interrupted) return
 const settings = { name, enabled: true, interrupted: false, authToken: await derive(env, 'aviso'), sendType: 'SEQUENTIALLY', events: EVENTS }
 const kept = ours ? await asaas(env, 'PUT', '/webhooks/' + ours.id, settings)
  : await asaas(env, 'POST', '/webhooks', { ...settings, url, apiVersion: 3, email: (await asaas(env, 'GET', '/myAccount/commercialInfo'))?.email })
 if (!kept?.id) throw Error('Asaas: aviso não configurado')
}

async function student(env: Env, request: Request) {
 const token = request.headers.get('Authorization')
 if (!token?.startsWith('Bearer ')) throw new Refused('Entre na sua conta para continuar.', 401)
 const answer = await fetch(env.SUPABASE_URL + '/auth/v1/user', {
  headers: { apikey: secretKey(env), Authorization: token }, signal: AbortSignal.timeout(15000)
 })
 if (answer.status >= 500) throw Error('Auth ' + answer.status)
 const user = answer.ok ? await answer.json() : null
 if (!user?.id || !user.email_confirmed_at) throw new Refused('Sua sessão terminou. Entre novamente.', 401)
 return user.id as string
}

async function subscribe(env: Env, aluno: string, origin: string, cupom: string | null) {
 const state = await db(env, 'assinatura_estado', { p_aluno: aluno })
 if (state.cobranca) return { url: state.cobranca.url }
 if (state.situacao === 'ativa') throw new Refused('Sua assinatura já está ativa.', 409)
 const attempt = await db(env, 'assinatura_abrir', { p_aluno: aluno, p_cupom: cupom })
 if (attempt.link) return { url: attempt.link }
 await ensureWebhook(env)
 const link = await asaas(env, 'POST', '/paymentLinks', {
  name: 'Arcos Lab Premium', description: 'Assinatura mensal. Cancele quando quiser em Minha conta.',
  value: Number(attempt.valor), billingType: 'UNDEFINED', chargeType: 'RECURRENT', subscriptionCycle: 'MONTHLY',
  dueDateLimitDays: 3, limit: 1, notificationEnabled: false, isAddressRequired: false,
  externalReference: attempt.id, callback: { successUrl: origin + '/?premium=retorno', autoRedirect: true }
 })
 const url = payUrl(link?.url)
 if (!link?.id || !url) throw Error('Asaas: link inválido')
 const kept = await db(env, 'assinatura_guardar_link', { p_id: attempt.id, p_link: link.id, p_url: url })
 if (kept.link_id !== link.id) await remove(env, '/paymentLinks/' + link.id)
 if (!kept.link) throw new Refused('O pedido foi cancelado. Tente de novo.', 409)
 return { url: kept.link }
}

async function cancel(env: Env, aluno: string) {
 const open = await db(env, 'assinatura_aberta', { p_aluno: aluno })
 if (!open) return
 // Close the link first. If a payment slipped in before that, the webhook finds the attempt closed and stops the charges.
 if (open.link_id) await remove(env, '/paymentLinks/' + open.link_id)
 if (open.asaas_id) await stopCharging(env, open.asaas_id)
 await db(env, 'assinatura_encerrar', { p_id: open.id })
}

const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : null
const number = (value: unknown) => {
 const parsed = typeof value === 'string' ? value.trim().replace(',', '.') : value
 if (parsed === '' || parsed == null) return null
 if (!Number.isFinite(Number(parsed))) throw new Refused('Use só números nas porcentagens e nos valores.')
 return Number(parsed)
}
const uuid = (value: unknown) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(value)) ? String(value) : null

// The database refuses the last four when the account is not in administradores.
const PARTNERS: Record<string, (env: Env, aluno: string, data: Data) => Promise<unknown>> = {
 cupom: async (env, aluno, data) => {
  const { cupom, desconto, cheio, valor } = await db(env, 'cupom_conferir', { p_aluno: aluno, p_cupom: text(data.cupom) })
  return { cupom, desconto, cheio, valor }
 },
 parceiro: (env, aluno) => db(env, 'parceiro_painel', { p_aluno: aluno }),
 parceiros: (env, aluno) => db(env, 'parceiros_listar', { p_admin: aluno }),
 parceiros_ajustar: async (env, aluno, data) => {
  const days = number(data.carencia)
  if (days === null || !Number.isInteger(days)) throw new Refused('Informe a espera em dias inteiros.')
  await db(env, 'parceiros_ajustar', { p_admin: aluno, p_ligado: data.ligado === true,
   p_comissao: number(data.comissao), p_desconto: number(data.desconto), p_carencia: days })
  return db(env, 'parceiros_listar', { p_admin: aluno })
 },
 parceiro_salvar: async (env, aluno, data) => {
  if (data.id && !uuid(data.id)) throw new Refused('Pedido inválido.')
  await db(env, 'parceiro_salvar', { p_admin: aluno, p_id: uuid(data.id), p_nome: text(data.nome), p_cupom: text(data.cupom), p_email: text(data.email),
   p_comissao: number(data.comissao), p_desconto: number(data.desconto), p_ativo: data.ativo === true, p_acesso_gratis: data.acesso_gratis === true })
  return db(env, 'parceiros_listar', { p_admin: aluno })
 },
 repasse: async (env, aluno, data) => {
  if (!uuid(data.id) || !uuid(data.parceiro) || !/^\d{4}-\d\d-\d\d$/.test(data.feito_em) || Number.isNaN(Date.parse(data.feito_em))) throw new Refused('Confira o valor e a data do repasse.')
  await db(env, 'repasse_registrar', { p_admin: aluno, p_id: data.id, p_parceiro: data.parceiro, p_valor: number(data.valor), p_feito_em: data.feito_em, p_nota: text(data.nota) })
  return db(env, 'parceiros_listar', { p_admin: aluno })
 }
}

export async function assinatura(request: Request, env: Env) {
 const origin = request.headers.get('Origin') || ''
 const allowed = ORIGINS.includes(origin)
 const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' }
 if (allowed) Object.assign(headers, {
  'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type'
 })
 const reply = (data: Data, status = 200) => new Response(JSON.stringify(data), { status, headers })
 if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers })
 if (request.method !== 'POST' || !allowed) return reply({ erro: 'Pedido recusado.' }, 403)
 try {
  const aluno = await student(env, request)
  const data = await request.json().catch(() => null) || {}, { acao } = data
  if (typeof acao === 'string' && Object.hasOwn(PARTNERS, acao)) return reply(await PARTNERS[acao](env, aluno, data) as Data)
  if (acao === 'assinar') return reply(await subscribe(env, aluno, origin, text(data.cupom)))
  if (acao === 'recomecar') {
   const state = await db(env, 'assinatura_estado', { p_aluno: aluno })
   if (state.situacao !== 'aguardando') throw new Refused('Não há pagamento em aberto para trocar.', 409)
   // Changing the payment method keeps the coupon. It is checked before the open attempt is dropped.
   const cupom = text(data.cupom) || state.cupom
   if (cupom) await db(env, 'cupom_conferir', { p_aluno: aluno, p_cupom: cupom })
   await cancel(env, aluno)
   return reply(await subscribe(env, aluno, origin, cupom))
  }
  if (acao === 'cancelar') await cancel(env, aluno)
  else if (acao !== 'estado') throw new Refused('Pedido inválido.')
  return reply({ id: aluno, ...await db(env, 'assinatura_estado', { p_aluno: aluno }) })
 } catch (error) {
  if (error instanceof Refused) return reply({ erro: error.message }, error.status)
  console.error(String(error))
  return reply({ erro: 'Não foi possível falar com o serviço de pagamento. Tente de novo em alguns minutos.' }, 502)
 }
}

const PAID = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH', 'DUNNING_RECEIVED']
const RETURNED = ['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL']

async function sameToken(sent: string, expected: string) {
 const hash = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
 const [a, b] = await Promise.all([hash(sent), hash(expected)])
 return a.reduce((diff, byte, i) => diff | byte ^ b[i], 0) === 0
}

// The notice only says what changed. The state always comes from the Asaas API, so repeated, late or forged notices do no harm.
export async function webhook(request: Request, env: Env) {
 if (request.method !== 'POST' || !env.ASAAS_API_KEY || !await sameToken(request.headers.get('asaas-access-token') || '', await derive(env, 'aviso')))
  return new Response('Recusado', { status: 401 })
 try {
  const notice = await request.json().catch(() => null)
  const chargeId = String(notice?.payment?.id || ''), subscriptionId = String(notice?.subscription?.id || '')
  if (/^pay_\w+$/.test(chargeId)) await chargeChanged(env, chargeId)
  else if (/^sub_\w+$/.test(subscriptionId)) await subscriptionChanged(env, subscriptionId)
  return new Response('ok')
 } catch (error) {
  // Asaas repeats the notice when the answer is not 200.
  console.error(String(error))
  return new Response('Tente de novo', { status: 500 })
 }
}

async function chargeChanged(env: Env, id: string) {
 const charge = await asaas(env, 'GET', '/payments/' + id)
 if (!charge || !charge.paymentLink && !charge.subscription) return
 const attempt = await db(env, 'assinatura_vincular', { p_link: charge.paymentLink ?? null, p_asaas: charge.subscription ?? null })
 if (!attempt) return
 await db(env, 'pagamento_guardar', {
  p_assinatura: attempt.id, p_id: charge.id,
  p_estado: charge.deleted ? 'removido' : PAID.includes(charge.status) ? 'pago' : RETURNED.includes(charge.status) ? 'devolvido' : 'pendente',
  p_valor: charge.value, p_meio: charge.billingType, p_vencimento: charge.dueDate,
  p_pago_em: charge.clientPaymentDate || charge.confirmedDate || charge.paymentDate || null, p_url: payUrl(charge.invoiceUrl)
 })
 if (charge.subscription && (attempt.encerrada || attempt.asaas_id !== charge.subscription)) await stopCharging(env, charge.subscription)
}

async function subscriptionChanged(env: Env, id: string) {
 const current = await asaas(env, 'GET', '/subscriptions/' + id)
 const attempt = await db(env, 'assinatura_vincular', { p_link: current?.paymentLink ?? null, p_asaas: id })
 if (!attempt) return
 const ended = !current || current.deleted || current.status !== 'ACTIVE'
 if (ended && attempt.asaas_id === id) await db(env, 'assinatura_encerrar', { p_id: attempt.id })
 if (!ended && (attempt.encerrada || attempt.asaas_id !== id)) await stopCharging(env, id)
}
