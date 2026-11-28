import { readFile } from 'node:fs/promises'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name:'private-local-history',
    configureServer(server) {
      server.middlewares.use((req,res,next)=>{
        if(req.url!=='/local-history') return next()
        readFile(new URL('./history.private.json',import.meta.url)).then(bytes=>{
          res.setHeader('Content-Type','application/json')
          res.setHeader('Cache-Control','no-store')
          res.end(bytes)
        }).catch(()=>{res.statusCode=404;res.end()})
      })
    },
  }],
  server:{host:'127.0.0.1',fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/history.private.json','**/pw.txt','**/*.xlsx','**/.qa/**']}},
  build:{rollupOptions:{output:{manualChunks:{charts:['recharts'],spreadsheet:['xlsx'],supabase:['@supabase/supabase-js']}}}},
})
