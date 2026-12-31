/**
 * Genera un hash criptográfico local usando Web Crypto API (SHA-256) con salt
 * para permitir la verificación offline estricta de contraseña sin almacenarla en texto plano.
 */
export async function generarHashLocal(contrasena: string, usuario: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${usuario.toLowerCase()}:${contrasena}:kontia_offline_auth_salt_2026`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
