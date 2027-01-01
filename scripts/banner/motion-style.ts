/** The banner's motion, which runs only when the reader allows it. The classes of the lines are in draw-motion.ts. */
export const MOTION_STYLE = `<style>
@keyframes flow{to{stroke-dashoffset:-100}}
@keyframes slide{to{transform:translate(32px,32px)}}
@keyframes rise{from{transform:translateY(10px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:no-preference){
.mesh{animation:slide 12s linear infinite}
.mark{animation:rise .7s cubic-bezier(.22,1,.36,1) both}
.word{animation:rise .7s .15s cubic-bezier(.22,1,.36,1) both}
.tag{animation:fade .6s .45s ease-out both}
.send{animation:flow 3.6s linear infinite}.reply{animation:flow 3.6s 1.8s linear infinite}.share{animation:flow 3.6s .9s linear infinite}.invite{animation:flow 3.6s 2.7s linear infinite}.dash{animation:flow 14s linear infinite}
}
</style>`;
