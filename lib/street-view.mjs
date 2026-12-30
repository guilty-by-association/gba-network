// Only request outdoor panoramas from the official, free Maps Embed endpoint.
export function streetViewUrl(key,point){
 if(typeof key!=='string'||!key.trim()||!point)return null;
 const {latitude,longitude}=point;
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>85||Math.abs(longitude)>180)return null;
 const url=new URL('https://www.google.com/maps/embed/v1/streetview');
 url.searchParams.set('key',key.trim());
 url.searchParams.set('location',latitude.toFixed(6)+','+longitude.toFixed(6));
 url.searchParams.set('source','outdoor');
 url.searchParams.set('radius','100');
 return url.toString();
}
