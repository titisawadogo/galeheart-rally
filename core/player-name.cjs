/** A short display name. Server ownership, slot numbers and public IDs stay separate. */
function cleanPlayerName(value){
 if(typeof value!=='string')return '';
 return Array.from(value.normalize('NFKC').replace(/[^\p{L}\p{N}\p{M} ._'’-]/gu,'').replace(/\s+/g,' ').trim()).slice(0,16).join('').trim();
}
module.exports={cleanPlayerName};
