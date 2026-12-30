import '@fontsource/barlow-condensed/700.css';
import './style.css';
const title='Guilty by Association',description='Birds of a feather flock together.';
export const metadata={metadataBase:new URL('https://gba.network'),title,description,alternates:{canonical:'/'},openGraph:{title,description,type:'website',url:'https://gba.network/'},twitter:{card:'summary',title,description}};
export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}
