# Cuentas — Control Financiero Personal (COP / USD)

App mobile-first de control financiero con sincronización en **Supabase**, soporte para cuentas en **COP y USD**, movimientos automáticos, gráficos semanales/mensuales/anuales, calendario diario y exportación a CSV / JSON.

## Configuración de Supabase

1. Crea un proyecto en [Supabase](https://supabase.com).
2. Abre **SQL Editor** y ejecuta todo el contenido de `supabase/schema.sql`.
3. En **Project Settings → API**, copia tu **Project URL** y **anon public key**.
4. Crea un archivo `.env` en la raíz a partir de `.env.example`:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key-publica
```

5. *(Opcional para registro más ágil)* En **Authentication → Providers → Email**, puedes desactivar *Confirm email* si solo la usarás tú.

## Comandos

```bash
npm install
npm run dev      # Servidor local (accesible desde tu celular en la misma red Wi-Fi)
npm test         # Pruebas unitarias
npm run build    # Build de producción (listo para Vercel / Netlify / Cloudflare Pages)
```
