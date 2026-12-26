// Pixel contours traced from the supplied Patogh wordmark. Keep its counters open.
export function PatoghLogo({size='md',compact=false,showBeta=false}:{
  size?:'sm'|'md'|'lg'; compact?:boolean; showBeta?:boolean
}) {
  return <span className="ob-logo inline-flex items-center gap-2 shrink-0" data-size={size}>
    <svg role="img" aria-label="پاتوق‌بات" viewBox="108 66 1347 615" width={compact?62:size==='sm'?92:size==='lg'?132:106} fill="currentColor">
      <path d="M1095 102H1133V67H1198V371H1354V337H1316V284H1354V248H1454V405H1417V440H1380V472H1171V440H1133V405H1095Z"/>
      <path fillRule="evenodd" d="M567 287H603V252H637V215H752V252H789V287H827V371H950V337H912V284H950V248H1053V405H1017V440H980V472H827V542H752V617H604V579H567V517H704V491H733V472H637V440H603V405H567ZM677 310V358H720V310Z"/>
      <path fillRule="evenodd" d="M108 364H147V327H235V387H210V490H239V517H417V491H442V472H348V440H310V405H272V287H307V252H342V215H462V252H499V287H535V542H499V579H461V617H186V579H147V542H108ZM380 310V358H424V310Z"/>
      <path d="M310 102h80v83h-80zM412 102h83v83h-83zM861 102h83v83h-83zM968 102h82v83h-82z"/>
      <path className="ob-dots" d="M1178 499h88v83h-88zM1290 499h87v83h-87zM1235 602h85v78h-85z"/>
    </svg>
    {showBeta&&!compact&&<bdi className="ob-beta" dir="ltr">BETA</bdi>}
  </span>
}
