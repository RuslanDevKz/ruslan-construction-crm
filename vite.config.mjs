import { loadEnv } from 'vite'
import {MongoClient} from 'mongodb'
import {refreshDemo} from './server/demoSync.mjs'
import crm from './server/handle.mjs'

function setup(server) {
  const env = loadEnv(server.config.mode,process.cwd(),['MONGODB_URI','CRM_PASSWORD'])
  Object.assign(process.env,env)
  // Also pick up changes from the existing website and other CRM instances.
  if(env.MONGODB_URI){
    const publisher=new MongoClient(env.MONGODB_URI.trim(),{maxPoolSize:2,serverSelectionTimeoutMS:6000})
    const refresh=()=>refreshDemo(publisher)
    server.httpServer?.once('listening',()=>{
      void refresh()
      const timer=setInterval(refresh,60000)
      timer.unref()
      server.httpServer.once('close',()=>{clearInterval(timer);void publisher.close()})
    })
  }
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

