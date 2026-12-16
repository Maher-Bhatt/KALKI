// The main pose always wins. Small signature gestures only run while the companion is idle.
export function signaturePose(id:string,t:number) {
  // Stagger the gallery's idle cycles. Keep movement and gesture durations unchanged.
  t *= .83 + ((id.charCodeAt(0) + id.length * 7) % 19) * .021
  const s=Math.sin(t*2.2), c=Math.cos(t*2.2), hop=Math.max(0,s)**3, sway=Math.sin(t*1.4)
  switch(id){
    case 'kibo': return {hrot:11*sway,ar:28+21*s,hy:3*c}
    case 'pika': return {by:-16*hop,sq:1-.07*Math.max(0,-s),ar:12+61*hop,al:25+38*hop}
    case 'ignis': return {brot:6*s,hy:-5*hop,al:15+65*hop,gx:5*s}
    case 'squirt': return {bx:8*sway,ar:40+27*s,al:40-27*s,hrot:-6*sway}
    case 'gloom': return {by:-12+8*sway,ar:43+37*c,al:43+37*s,ll:20*s,lr:-20*s}
    case 'aura': return {hrot:8*c,al:32-20*s,ar:32+20*s,liftR:7*hop}
    case 'psy': return {by:-10+5*s,al:72+18*sway,ar:72+18*sway,hy:2*c}
    case 'stark': return {ar:20+92*hop,hrot:-9*hop,gy:-5*hop}
    case 'spidey': return {sq:1-.11*hop,al:73*hop,ar:47*hop,bx:7*c}
    case 'panther': return {bx:6*s,brot:-5*s,hy:4*c,gx:-7*s}
    case 'mystic': return {al:62+26*s,ar:62+26*c,hrot:4*s,gy:3*c}
    case 'thor': return {al:10+112*hop,liftL:6*hop,by:-4*hop,hrot:-5*s}
    case 'hulk': return {sq:1-.06*hop,ar:28+46*hop,al:28+46*hop,hy:-4*c}
    case 'merc': return {brot:7*s,ar:90+30*c,liftL:8*hop}
    case 'nova': return {by:-11+6*sway,brot:8*sway,ar:47+20*c,ll:25,lr:15}
    case 'kuro': return {hy:5*hop,hrot:12*hop,al:14,ar:32,gy:5*hop}
    case 'draco': return {by:-9*hop,al:65+39*s,ar:65+39*s,hrot:7*c}
    case 'knight': return {hrot:-11*hop,gy:6*hop,ar:24,hy:6*hop}
    case 'vox': return {hrot:6*Math.round(s),bx:5*Math.round(c),gy:3*Math.round(c)}
    case 'eva': return {ar:17+85*hop,al:35-19*s,brot:5*c,hy:-3*s}
    case 'valor': return {brot:5*sway,hrot:-9*s,ar:13,liftR:9*hop,lr:13+12*s}
    case 'slime': return {by:-19*hop,sq:1-.14*Math.max(0,-s),ar:16+35*hop,al:16+35*hop}
    case 'manta': return {by:-12+6*sway,ar:88+32*s,al:88+32*c,brot:9*s}
    case 'shroom': return {hy:4*sway,hrot:9*s,al:17+32*hop,liftL:4*hop}
    case 'comet': return {bx:12*sway,by:-10+7*c,hrot:9*sway,ar:70,al:31}
    case 'origami': return {al:94+50*s,ar:94+50*s,by:-7+6*c,hrot:4*s}
    default: return {}
  }
}
