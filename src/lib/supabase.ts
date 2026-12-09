import { createClient } from '@supabase/supabase-js';

/** Valores públicos: pueden ir en el cliente. La clave secreta no se usa aquí. */
const URL_POR_DEFECTO = 'https://sgfsyjkiblqpcoyvmeeo.supabase.co';
const LLAVE_POR_DEFECTO = 'sb_publishable_DXmoCoZDBfVIxVK6umM4xw_flikuP5l';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || URL_POR_DEFECTO,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || LLAVE_POR_DEFECTO,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    // Las mutaciones no son idempotentes (crear mejora, reordenar…). Sin reintentos automáticos.
    db: { retry: false },
  },
);
