import { loadEnv } from 'vite'
import crm from './server/handle.mjs'

function setup(server) {
  const env = loadEnv(server.config.mode,process.cwd(),['MONGODB_URI','CRM_PASSWORD'])
  Object.assign(process.env,env)
  server.middlewares.use('/api',(req,res) => {
    const local = ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host)
      && (!req.headers.origin || req.headers.origin === 'http://' + req.headers.host)
    return crm(req,res,local,req.url.split('?')[0])
  })
}

export default {
  server: { cors:false },
  preview: { cors:false },
  plugins:[{name:'crm-api',configureServer:setup,configurePreviewServer:setup}]
}

