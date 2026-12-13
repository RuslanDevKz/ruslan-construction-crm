import handle from '../../server/handle.mjs'
export default (req,res)=>handle(req,res,false,'/clients/'+req.query.id)
