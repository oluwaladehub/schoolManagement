import { motion, useReducedMotion } from 'motion/react'
export function Spotlight() { const reduced=useReducedMotion(); return <motion.div aria-hidden="true" className="aceternity-spotlight" animate={reduced ? undefined : { opacity:[.25,.48,.25], scale:[1,1.08,1] }} transition={{ duration:8, repeat:Infinity, ease:'easeInOut' }} /> }
