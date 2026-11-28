import { defineApi } from '../../utils/api'
import { saleDetail } from '../../utils/saleflow'
import { num } from '../../utils/api'
export default defineApi('/api/invoice', r => { r.get('/:id', (e) => saleDetail(num(getRouterParam(e, 'id')))) })
