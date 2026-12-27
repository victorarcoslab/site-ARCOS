import { getDatabase } from '@netlify/database'
import { createHash } from 'node:crypto'
const digest = (s:string) => createHash('sha256').update(s).digest('hex')

export default {
 async userValidate(event) {
  const user=event.user, code=user?.userMetadata?.arcos_nonce
  const email=user?.email?.trim().toLowerCase()
  if(!email || typeof code!=='string' || !/^[A-Za-z0-9_-]{43}$/.test(code))return event.deny()
  const db=getDatabase().pool
  const result=await db.query("UPDATE arcos_pedidos_email SET usado=true WHERE tentativa=$1 AND email_hash=$2 AND NOT usado AND criado>now()-interval '3 minutes' RETURNING tentativa",[digest(code),digest(email)])
  if(!result.rowCount)return event.deny()
 }
}
