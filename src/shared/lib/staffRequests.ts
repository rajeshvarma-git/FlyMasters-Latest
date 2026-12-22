// Only identical concurrent saves in this tab share the same response.
const saves = new Map<string, Promise<Response>>();
let slow = 0;
function signal(delta: number) {
  slow += delta;
  if (typeof window !== 'undefined' && window.dispatchEvent)
    window.dispatchEvent(new CustomEvent('staff-network', { detail: slow > 0 }));
}

export async function staffRequest(url: string, init: RequestInit, identity: string | null, send: () => Promise<Response>) {
  const method = init.method?.toUpperCase() || 'GET';
  const key = /^(POST|PUT|PATCH|DELETE)$/.test(method) && (typeof init.body === 'string' || init.body == null) &&
    !init.signal && !url.includes('/auth/') ?
    JSON.stringify([identity, new Headers(init.headers).get('Authorization'), method, url, init.body]) : null;
  const pending = key && saves.get(key);
  if (pending) return (await pending).clone();
  let delayed = false;
  const timer = setTimeout(() => { delayed = true; signal(1); }, 4000);
  try {
    const response = send();
    if (key) saves.set(key, response);
    const result = await response;
    return key ? result.clone() : result;
  } finally {
    clearTimeout(timer);
    if (delayed) signal(-1);
    if (key) saves.delete(key);
  }
}
