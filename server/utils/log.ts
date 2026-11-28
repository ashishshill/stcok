import { run } from './db'
export function logError(message: string, stack?: string, path?: string) { try { run('INSERT INTO error_logs(message,stack,path) VALUES (?,?,?)', message, stack ?? null, path ?? null) } catch {} }
