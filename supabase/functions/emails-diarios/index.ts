import {criar} from './envio.js'
import questoes from './questoes.json' with {type:'json'}
Deno.serve(criar({env:Deno.env.toObject(),questoes}))
