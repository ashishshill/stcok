import { currentUser } from '../../utils/auth'
export default defineEventHandler((e) => { const u = currentUser(e); if (!u) throw createError({ statusCode: 401 }); return u })
