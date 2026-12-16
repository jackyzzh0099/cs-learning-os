const encoder = new TextEncoder();
const oauth = 'https://oauth2.googleapis.com/token';
const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const packet = value => encode(encoder.encode(JSON.stringify(value)));

export async function authorize({client_email, private_key}, send) {
  const der = atob(private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----|\s/g, ''));
  const algorithm = 'RSASSA-PKCS1-v1_5';
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(der, c => c.charCodeAt(0)),
    {name: algorithm, hash: 'SHA-256'}, false, ['sign']);
  const iat = Math.floor(Date.now()/1000);
  const claims = {iss: client_email, scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: oauth, iat, exp: iat + 600};
  const input = packet({alg:'RS256', typ:'JWT'}) + '.' + packet(claims);
  const signature = await crypto.subtle.sign(algorithm, key, encoder.encode(input));
  const body = new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: input + '.' + encode(signature)});
  const res = await send(oauth, {method:'POST', body, redirect:'manual'});
  if (!res.ok) return null;
  return (await res.json()).access_token;
}
