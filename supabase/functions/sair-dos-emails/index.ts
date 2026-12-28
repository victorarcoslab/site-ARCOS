import {criar} from './saida.js'
Deno.serve(criar({env:Deno.env.toObject()}))
