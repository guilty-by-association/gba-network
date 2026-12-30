import '@fontsource/barlow-condensed/700.css';
import './style.css';
const title='Guilty by Association',description='Birds of a feather flock together.';
export const metadata={title,description,openGraph:{title,description,type:'website'},twitter:{card:'summary',title,description}};
export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}
