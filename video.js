// POST /api/video {id}. Firestore rules decide whether this user may read the lecture.
const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const utf = s => new TextEncoder().encode(s);
async function hmac(key, data){
  const k = await crypto.subtle.importKey("raw", key, { name:"HMAC", hash:"SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, utf(data));
}
export async function presign({ endpoint, bucket, object, keyId, secret, now = new Date(), expires = 10800 }){
  const host = endpoint.replace(/^https?:\/\//,"").replace(/\/$/,""), region = host.split(".")[1];
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g,""), day = stamp.slice(0,8), scope = `${day}/${region}/s3/aws4_request`;
  const path = "/" + [bucket, ...object.split("/")].map(enc).join("/");
  const query = [["X-Amz-Algorithm","AWS4-HMAC-SHA256"],["X-Amz-Credential",`${keyId}/${scope}`],["X-Amz-Date",stamp],["X-Amz-Expires",String(expires)],["X-Amz-SignedHeaders","host"]]
    .map(([k,v]) => k + "=" + enc(v)).join("&");
  const request = ["GET", path, query, "host:" + host + "\n", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", stamp, scope, hex(await crypto.subtle.digest("SHA-256", utf(request)))].join("\n");
  let key = utf("AWS4" + secret);
  for(const part of [day, region, "s3", "aws4_request"]) key = await hmac(key, part);
  return `https://${host}${path}?${query}&X-Amz-Signature=${hex(await hmac(key, toSign))}`;
}
export async function onRequestPost({ request, env }){
  const reply = (body, status = 200) => Response.json(body, { status, headers:{ "Cache-Control":"no-store" } });
  const auth = request.headers.get("Authorization") || "";
  const { id } = await request.json().catch(() => ({}));
  if(!auth.startsWith("Bearer ") || !/^[A-Za-z0-9]{1,128}$/.test(id || "")) return reply({ error:"Please log in again." }, 401);
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/lectures/${id}`, { headers:{ Authorization:auth } });
  if(!res.ok) return reply({ error:"You do not have access to this video." }, 403);
  const link = (await res.json()).fields?.url?.stringValue || "";
  if(!link.startsWith("b2:")) return reply({ error:"Video not found." }, 404);
  if(!env.B2_APP_KEY) return reply({ error:"Video storage is not set up." }, 500);
  return reply({ url: await presign({ endpoint:env.B2_ENDPOINT, bucket:env.B2_BUCKET, object:link.slice(3), keyId:env.B2_KEY_ID, secret:env.B2_APP_KEY }) });
}
