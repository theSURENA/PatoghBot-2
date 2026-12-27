import {Camera, Send, Video, Radio, Gamepad2, MessagesSquare, AtSign, Share2} from 'lucide-react';
const icons={instagram:Camera,telegram:Send,youtube:Video,kick:Radio,twitch:Gamepad2,discord:MessagesSquare,x:AtSign};
export function NetworkIcon({id}:{id:string}){
 const key=id.replace(/^soc-/,'') as keyof typeof icons;
 const Icon=icons[key]??Share2;
 return <span className="network-logo" data-network={key} aria-hidden="true"><Icon size={20}/></span>;
}
