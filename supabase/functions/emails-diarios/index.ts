import {criar} from './envio.js'
import questoes from './questoes.json' with {type:'json'}
/* Remetente confirmado pelo Victor em 30/12/2026. Não é segredo; um EMAIL_REMETENTE nos segredos do Supabase tem preferência. */
Deno.serve(criar({env:{EMAIL_REMETENTE:'Arcos Lab <victor@arcoslab.com>',...Deno.env.toObject()},questoes}))
