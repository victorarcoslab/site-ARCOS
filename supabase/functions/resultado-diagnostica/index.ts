// Envia à própria pessoa o resultado da prova diagnóstica. Desligada até ENVIAR_RESULTADO=sim. Ver LEIAME.md.
import {responder} from './responder.mjs'
Deno.serve((pedido: Request) => responder(pedido, (nome: string) => Deno.env.get(nome) ?? ''))
