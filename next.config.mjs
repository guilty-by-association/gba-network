const headers=[
 {key:'X-Content-Type-Options',value:'nosniff'},
 {key:'X-Frame-Options',value:'DENY'},
 {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
 {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=(), payment=()'},
 {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co https://*.openstreetmap.org https://api.maptiler.com https://gibs.earthdata.nasa.gov; media-src 'self' blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co https://api.maptiler.com; font-src 'self' data:; frame-src https://www.google.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"},
];
export default {images:{unoptimized:true},poweredByHeader:false,async headers(){return [{source:'/:path*',headers}]}};
