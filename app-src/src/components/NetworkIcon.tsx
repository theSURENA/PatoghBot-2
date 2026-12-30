import {Camera, Send, Video, Gamepad2, MessagesSquare, AtSign, Share2} from 'lucide-react';
import { KickLogo } from './ui/KickLogo';
const icons={instagram:Camera,telegram:Send,youtube:Video,twitch:Gamepad2,discord:MessagesSquare,x:AtSign};
export function NetworkIcon({id}:{id:string}){
 const network=id.replace(/^soc-/,'');
 if (network === 'kick') return <span className="network-logo" data-network="kick"><KickLogo /></span>;
 const key=network as keyof typeof icons;
 const Icon=icons[key]??Share2;
 return <span className="network-logo" data-network={key} aria-hidden="true"><Icon size={20}/></span>;
}
