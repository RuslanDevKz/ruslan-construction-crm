// Kazakhstan: +7, domestic trunk 8 or a ten-digit subscriber number.
export function phoneKey(value){
  const digits=String(value??'').replace(/\D/g,'')
  return digits.length===10?'7'+digits:digits.replace(/^8(?=\d{10}$)/,'7')
}
export function formatPhone(value){
  const d=phoneKey(value)
  return '+7 '+d.slice(1,4)+' '+d.slice(4,7)+' '+d.slice(7,9)+' '+d.slice(9)
}
