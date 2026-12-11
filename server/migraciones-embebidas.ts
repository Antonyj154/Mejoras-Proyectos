/**
 * En local vale null y las migraciones se leen de supabase/migrations.
 * Al empaquetar la función, esbuild sustituye este módulo por el SQL real,
 * por si en /var/task no están los archivos.
 */
export const migracionesEmbebidas: { archivo: string; sql: string }[] | null = null;
