import { createClient } from '@supabase/supabase-js';
export const enabled = !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
export const supabase = enabled ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
export const currencies = ['SGD','JPY','USD','EUR','GBP','KRW','TWD','THB','MYR','IDR','AUD','NZD','CAD','CHF','HKD','CNY','PHP','VND','INR','AED','TRY','MXN','ZAR','BRL','NOK','SEK','DKK','PLN'];
export const zones = ['Asia/Singapore','Asia/Tokyo','Asia/Seoul','Asia/Bangkok','Asia/Taipei','Asia/Shanghai','Asia/Kuala_Lumpur','Asia/Hong_Kong','Asia/Jakarta','Europe/London','Europe/Paris','Europe/Rome','Europe/Berlin','America/New_York','America/Los_Angeles','America/Toronto','Australia/Sydney','Pacific/Auckland','UTC'];
export const tables = ['trip_days','travelers','stays','activities','reservation_task_prefs','stay_reservation_task_prefs','tasks','packing_categories','packing_bags','packing_items','souvenir_groups','souvenir_recipients','souvenirs','expense_categories','trip_rates','expenses'];
export function offsetDate(date, offset=0) { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+offset); return d.toISOString().slice(0,10); }
export function dayCount(t) { if (!t?.start_date || !t?.end_date) return 0; return Math.max(0,Math.min(150,Math.round((Date.parse(t.end_date+'T12:00:00Z')-Date.parse(t.start_date+'T12:00:00Z'))/86400000)+1)); }
export function tripDays(t) { return Array.from({length:dayCount(t)},(_,i)=>({n:i+1,date:offsetDate(t.start_date,i)})); }
export function shortDate(s) { if(!s)return ''; return new Intl.DateTimeFormat('en-SG',{day:'numeric',month:'short',weekday:'short',timeZone:'UTC'}).format(new Date(`${s}T12:00:00Z`)); }
export function todayIndex(trip) { const today = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:trip.timezone||'UTC'}).format(new Date()); const start = Date.parse(trip.start_date+'T12:00:00Z'); const n=Math.round((Date.parse(today+'T12:00:00Z')-start)/86400000)+1; return n>=1&&n<=dayCount(trip)?n:null; }
export function clock(value){return value ? String(value).slice(0,5):'TBD';}
export function parseTime(input){ const s=String(input||'').trim();if(!s)return null;let h,m;const match=s.match(/^(\d{1,2}):(\d{2})$/);if(match){h=Number(match[1]);m=Number(match[2]);}else if(/^\d{1,4}$/.test(s)){h=Number(s.length<=2?s:s.slice(0,-2));m=s.length<=2?0:Number(s.slice(-2));}else return false;return h<24&&m<60?`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`:false;}
export function money(amount,currency='SGD'){return new Intl.NumberFormat('en-SG',{style:'currency',currency,maximumFractionDigits:2}).format(Number(amount)||0);}
export function mapHref(a){const custom=(a.maps_url||'').trim();if(custom){try{const u=new URL(custom);if(u.protocol==='https:'&&(/(^|\.)google\.[a-z.]+$/.test(u.hostname)||u.hostname==='maps.app.goo.gl'))return u.href;}catch{} }if(a.kind==='transport'&&a.origin&&a.destination)return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(a.origin)}&destination=${encodeURIComponent(a.destination)}&travelmode=transit`;return a.place?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.place)}`:null;}
// Directions to a normal activity from another stop. Transport cards keep their own From/To route in mapHref.
// No travel mode is set, so Google Maps picks walking or transit to suit the distance.
export function stopName(a){const place=(a.place||'').trim();return place||[a.title,a.city_area].map(x=>(x||'').trim()).filter(Boolean).join(', ');}
// Where an activity's route ends: its To box, or the activity itself when that is blank.
export function routeEnd(a){return (a.destination||'').trim()||stopName(a);}
export function directionsHref(a){const from=(a.origin||'').trim(),to=routeEnd(a);if(a.kind==='transport'||!from||!to)return null;return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}`;}
// Directions from wherever the phone is: with no origin in the link, Google Maps starts from the current location.
export function directionsHereHref(a){const to=(a.kind==='transport'?a.destination:a.destination?.trim()||a.place||(a.origin?.trim()?stopName(a):''))||'';return to.trim()?`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to.trim())}`:null;}
// Activities marked "To discuss" (stored in the action_needed column), in day order with undated ideas last.
export function toDiscuss(rows){return rows.activities.filter(a=>a.action_needed).sort((a,b)=>(a.day_number??999)-(b.day_number??999)||eventSort(a,b));}
// The first line of a note is the one shown on Today.
export function firstLine(text){return (text||'').split('\n').map(x=>x.trim()).find(Boolean)||'';}
export function stayBase(date,stays,isLast){let matches=stays.filter(s=>s.check_in<=date&&s.check_out>date);if(isLast&&matches.length===0){const prev=offsetDate(date,-1);matches=stays.filter(s=>s.check_in<=prev&&s.check_out>prev);}return matches.length===1?matches[0].base_city:matches.length>1?'Overlapping stays':'Unassigned';}
export function dayBase(t,rows,n){const date=offsetDate(t.start_date,n-1);const manual=rows.trip_days.find(d=>d.day_number===n)?.base_city_override;if(manual)return manual;return stayBase(date,rows.stays,n===dayCount(t));}
export function dayTitle(rows,n){return rows.trip_days.find(d=>d.day_number===n)?.title||`Day ${n}`;}
export function eventSort(a,b){return (a.start_time||'99:99').localeCompare(b.start_time||'99:99')||String(a.created_at).localeCompare(String(b.created_at));}
export const blankActivity = {title:'',day_number:null,start_time:null,city_area:'',kind:'activity',place:'',origin:'',destination:'',maps_url:'',reservation_status:'none',action_needed:false,notes:''};
export const defaultExpenseCats=['Accommodation','Food & Drinks','Transport','Activities & Tickets','Shopping','Souvenirs','Other'];
export const defaultPackingCats=['Electronics','Clothing','Toiletries','Documents','Health & First Aid','Kids & Comfort','Other'];
