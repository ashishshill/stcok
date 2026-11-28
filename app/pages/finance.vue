<script setup lang="ts">
const app = useApp()
const tab = ref('summary')
const range = reactive({ from: monthStart(), to: todayStr() })
const sum = ref<any>(null); const accounts = ref<any>({ balances: [] }); const trx = ref<any[]>([])
const lf = reactive({ account: '', from: monthStart(), to: todayStr() }); const ledger = ref<any>({ opening: 0, rows: [] })
const day = ref(todayStr()); const daily = ref<any>(null)
const month = ref(todayStr().slice(0, 7)); const monthly = ref<any>(null)
const pl = ref<any>(null)
const tf = ref<any>({ type: 'capital', account: 'cash', to_account: 'bank', amount: '', date: todayStr(), note: '' }); const showT = ref(false)
async function loadSum() { sum.value = await api('/api/finance/summary?' + qstr(range)) }
async function loadAcc() { accounts.value = await api('/api/finance/accounts'); trx.value = await api('/api/finance/transactions') }
async function loadLedger() { ledger.value = await api('/api/finance/ledger?' + qstr(lf)) }
async function loadDaily() { daily.value = await api('/api/finance/daily?date=' + day.value) }
async function loadMonthly() { monthly.value = await api('/api/finance/monthly?month=' + month.value) }
async function loadPl() { pl.value = await api('/api/finance/pnl?' + qstr(range)) }
onMounted(() => { loadSum(); loadAcc(); loadLedger(); loadDaily(); loadMonthly(); loadPl() })
watch(range, () => { loadSum(); loadPl() }, { deep: true }); watch(lf, loadLedger, { deep: true }); watch(day, loadDaily); watch(month, loadMonthly)
async function saveT() {
  if (await attempt(() => api('/api/finance/transactions', { method: 'POST', body: tf.value }), 'Transaction added')) { showT.value = false; loadAcc(); loadLedger(); loadSum() }
}
async function delT(t: any) { if (confirm('Delete this transaction' + (t.type === 'transfer' ? ' (both sides of the transfer)' : '') + '?') && await attempt(() => api('/api/finance/transactions/' + t.id, { method: 'DELETE' }))) { loadAcc(); loadLedger(); loadSum() } }
const TYPES: Record<string, string> = { capital: 'Owner capital (money in)', other_income: 'Other income (money in)', withdrawal: 'Owner withdrawal (money out)', transfer: 'Transfer between accounts (deposit / withdraw cash)' }
const ledgerCols: Col[] = [{ key: 'date', label: 'Date' }, { key: 'account', label: 'Account' }, { key: 'type', label: 'Type' }, { key: 'note', label: 'Details' }, { key: 'income', label: 'In' }, { key: 'expense', label: 'Out' }, { key: 'balance', label: 'Balance' }]
const monthCols: Col[] = [{ key: 'date', label: 'Date' }, { key: 'sales', label: 'Sales' }, { key: 'revenue', label: 'Revenue' }, { key: 'cogs', label: 'COGS' }, { key: 'gross_profit', label: 'Gross profit' }, { key: 'expenses', label: 'Expenses' }, { key: 'losses', label: 'Stock losses' }, { key: 'net_profit', label: 'Net profit' }]
const plRows = computed(() => !pl.value ? [] : [
  { item: 'Sales (net of tax)', amount: pl.value.sales_net }, { item: 'Less: returns / exchange adjustments', amount: pl.value.returns_adjustment }, { item: 'Revenue', amount: pl.value.revenue },
  { item: 'Cost of goods sold (COGS)', amount: -pl.value.cogs }, { item: 'Gross profit', amount: pl.value.gross_profit },
  ...pl.value.expense_categories.map((c: any) => ({ item: 'Expense: ' + c.category, amount: -c.total })),
  { item: 'Stock losses (damaged / lost)', amount: -pl.value.stock_losses }, { item: 'Net profit', amount: pl.value.net_profit }, { item: 'Net margin %', amount: Number(pl.value.margin.toFixed(2)) }])
const bold = (i: string) => ['Revenue', 'Gross profit', 'Net profit'].includes(i)
</script>
<template>
  <div>
    <div class="page-head"><h1>Financial Management</h1></div>
    <div class="tabs no-print"><button v-for="t in [['summary', 'Summary'], ['accounts', 'Accounts'], ['ledger', 'Ledger'], ['daily', 'Daily'], ['monthly', 'Monthly'], ['pnl', 'Profit & Loss']]" :key="t[0]" :class="{ on: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button></div>

    <template v-if="tab === 'summary' || tab === 'pnl'">
      <div class="filters no-print"><label class="f">From<input v-model="range.from" type="date"></label><label class="f">To<input v-model="range.to" type="date"></label></div>
    </template>

    <div v-if="tab === 'summary' && sum">
      <div class="grid g-auto">
        <StatCard label="Total Revenue" :value="money(sum.revenue)" sub="after returns, excl. tax" />
        <StatCard label="COGS" :value="money(sum.cogs)" sub="cost of goods sold" />
        <StatCard label="Gross Profit" :value="money(sum.gross_profit)" />
        <StatCard label="Total Expenses" :value="money(sum.expenses)" />
        <StatCard label="Stock losses" :value="money(sum.stock_losses)" sub="damaged / lost" />
        <StatCard label="Net Profit" :value="money(sum.net_profit)" :tone="sum.net_profit < 0 ? 'bad' : 'ok'" :sub="sum.margin.toFixed(1) + '% margin'" />
      </div>
      <h2 style="margin-top:16px">Balances (all time)</h2>
      <div class="grid g-auto">
        <StatCard label="Cash in Hand" :value="money(sum.cash)" /><StatCard label="Bank Balance" :value="money(sum.bank)" />
        <StatCard label="bKash Balance" :value="money(sum.bkash)" /><StatCard label="Nagad Balance" :value="money(sum.nagad)" />
        <StatCard label="Customer Receivables" :value="money(sum.receivables)" sub="owed to you" /><StatCard label="Supplier Payables" :value="money(sum.payables)" sub="you owe" />
      </div>
      <p class="muted">Profit figures cover the date range above and count delivered sales only. Balances are always current.</p>
    </div>

    <div v-if="tab === 'accounts'">
      <div class="page-head"><h2>Account balances</h2><button class="btn btn-primary" @click="showT = true">+ Add transaction</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Account</th><th class="r">Opening</th><th class="r">Customer payments (net of refunds)</th><th class="r">Supplier payments</th><th class="r">Expenses</th><th class="r">Manual txns</th><th class="r">Balance</th></tr></thead><tbody>
        <tr v-for="b in accounts.balances" :key="b.method"><td><b>{{ label(b.method) }}</b></td><td class="r">{{ money(b.opening) }}</td><td class="r">{{ money(b.received) }}</td><td class="r">{{ money(-b.supplier_paid) }}</td><td class="r">{{ money(-b.expenses) }}</td><td class="r">{{ money(b.transactions) }}</td><td class="r"><b>{{ money(b.balance) }}</b></td></tr></tbody>
        <tfoot><tr><td>Total</td><td class="r">{{ money(accounts.balances.reduce((a: number, x: any) => a + x.opening, 0)) }}</td><td></td><td></td><td></td><td></td><td class="r">{{ money(accounts.balances.reduce((a: number, x: any) => a + x.balance, 0)) }}</td></tr></tfoot></table></div>
      <p class="muted">Opening balances are set in Settings.</p>
      <h2>Manual transactions</h2>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Account</th><th>Type</th><th class="r">Amount</th><th>Note</th><th></th></tr></thead><tbody>
        <tr v-for="t in trx" :key="t.id"><td>{{ fmtDate(t.date) }}</td><td>{{ t.account }}</td><td>{{ label(t.type) }}</td><td class="r" :class="t.amount < 0 ? 'bad' : 'ok'">{{ money(t.amount) }}</td><td>{{ t.note }}</td><td><button class="btn btn-sm btn-danger" @click="delT(t)">Delete</button></td></tr>
        <tr v-if="!trx.length"><td colspan="6" class="empty">No manual transactions yet.</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'ledger'">
      <div class="filters no-print">
        <label class="f">Account<select v-model="lf.account"><option value="">All accounts</option><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label>
        <label class="f">From<input v-model="lf.from" type="date"></label><label class="f">To<input v-model="lf.to" type="date"></label>
        <button class="btn" @click="lf.account = 'cash'">Cash transactions</button>
        <ExportBar :rows="ledger.rows" :cols="ledgerCols" filename="ledger" />
      </div>
      <h2 class="print-only">Income &amp; Expense Ledger</h2>
      <p class="muted">Opening balance {{ lf.account ? 'of ' + lf.account : 'of all accounts' }} (before any transactions): {{ money(ledger.opening) }}. Balance column is running (carried from before the date range).</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Account</th><th>Type</th><th>Details</th><th class="r">In</th><th class="r">Out</th><th v-if="lf.account" class="r">Balance</th></tr></thead><tbody>
        <tr v-for="r in ledger.rows" :key="r.src + '-' + r.id"><td>{{ fmtDate(r.date) }}</td><td>{{ r.account }}</td><td>{{ r.type }}</td><td>{{ r.note }}</td><td class="r ok">{{ r.income ? money(r.income) : '' }}</td><td class="r bad">{{ r.expense ? money(r.expense) : '' }}</td><td v-if="lf.account" class="r">{{ money(r.balance) }}</td></tr>
        <tr v-if="!ledger.rows.length"><td colspan="7" class="empty">No transactions in this range.</td></tr></tbody>
        <tfoot><tr><td colspan="4">Totals</td><td class="r">{{ money(ledger.rows.reduce((a: number, x: any) => a + x.income, 0)) }}</td><td class="r">{{ money(ledger.rows.reduce((a: number, x: any) => a + x.expense, 0)) }}</td><td v-if="lf.account"></td></tr></tfoot></table></div>
    </div>

    <div v-if="tab === 'daily' && daily">
      <div class="filters no-print"><label class="f">Date<input v-model="day" type="date"></label></div>
      <div class="grid g-auto">
        <StatCard label="Sales" :value="money(daily.total_sales)" :sub="daily.sales_count + ' sales'" /><StatCard label="Revenue" :value="money(daily.revenue)" />
        <StatCard label="COGS" :value="money(daily.cogs)" /><StatCard label="Gross Profit" :value="money(daily.gross_profit)" />
        <StatCard label="Expenses" :value="money(daily.expenses)" /><StatCard label="Net Profit" :value="money(daily.net_profit)" :tone="daily.net_profit < 0 ? 'bad' : 'ok'" />
        <StatCard label="Money in" :value="money(daily.money_in)" /><StatCard label="Money out" :value="money(daily.money_out)" />
      </div>
      <h2 style="margin-top:14px">Money movements on {{ fmtDate(daily.date) }}</h2>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Account</th><th>Type</th><th>Details</th><th class="r">In</th><th class="r">Out</th></tr></thead><tbody>
        <tr v-for="r in daily.ledger" :key="r.src + '-' + r.id"><td>{{ r.account }}</td><td>{{ r.type }}</td><td>{{ r.note }}</td><td class="r">{{ r.income ? money(r.income) : '' }}</td><td class="r">{{ r.expense ? money(r.expense) : '' }}</td></tr>
        <tr v-if="!daily.ledger.length"><td colspan="5" class="empty">Nothing recorded that day.</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'monthly' && monthly">
      <div class="filters no-print"><label class="f">Month<input v-model="month" type="month"></label><ExportBar :rows="monthly.rows" :cols="monthCols" filename="monthly-summary" /></div>
      <div class="grid g-auto"><StatCard label="Revenue" :value="money(monthly.summary.revenue)" /><StatCard label="Gross Profit" :value="money(monthly.summary.gross_profit)" /><StatCard label="Expenses" :value="money(monthly.summary.expenses)" /><StatCard label="Net Profit" :value="money(monthly.summary.net_profit)" :tone="monthly.summary.net_profit < 0 ? 'bad' : 'ok'" /></div>
      <div class="tbl-wrap" style="margin-top:14px"><table class="tbl"><thead><tr><th>Date</th><th class="r">Sales</th><th class="r">Revenue</th><th class="r">COGS</th><th class="r">Gross profit</th><th class="r">Expenses</th><th class="r">Stock losses</th><th class="r">Net profit</th></tr></thead><tbody>
        <tr v-for="r in monthly.rows" :key="r.date"><td>{{ fmtDate(r.date) }}</td><td class="r">{{ r.sales }}</td><td class="r">{{ money(r.revenue) }}</td><td class="r">{{ money(r.cogs) }}</td><td class="r">{{ money(r.gross_profit) }}</td><td class="r">{{ money(r.expenses) }}</td><td class="r">{{ money(r.losses) }}</td><td class="r"><b>{{ money(r.net_profit) }}</b></td></tr>
        <tr v-if="!monthly.rows.length"><td colspan="8" class="empty">No activity this month.</td></tr></tbody></table></div>
    </div>

    <div v-if="tab === 'pnl' && pl">
      <div class="actions no-print" style="margin-bottom:10px"><ExportBar :rows="plRows" :cols="[{ key: 'item', label: 'Item' }, { key: 'amount', label: 'Amount' }]" filename="profit-loss" /></div>
      <div class="card" style="max-width:640px">
        <h2>Profit &amp; Loss Statement</h2><p class="muted">{{ fmtDate(range.from) }} – {{ fmtDate(range.to) }} · {{ app.business_name }}</p>
        <table class="tbl"><tbody><tr v-for="r in plRows" :key="r.item" :style="bold(r.item) ? 'font-weight:700;background:#f9fafb' : ''"><td>{{ r.item }}</td><td class="r">{{ r.item === 'Net margin %' ? r.amount + '%' : money(r.amount, 2) }}</td></tr></tbody></table>
      </div>
    </div>

    <AppModal v-model="showT" title="Add transaction">
      <div class="form-grid">
        <label class="f" style="grid-column:1/-1">Type<select v-model="tf.type"><option v-for="(l, k) in TYPES" :key="k" :value="k">{{ l }}</option></select></label>
        <label class="f">{{ tf.type === 'transfer' ? 'From account' : 'Account' }}<select v-model="tf.account"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label>
        <label v-if="tf.type === 'transfer'" class="f">To account<select v-model="tf.to_account"><option v-for="m in app.payment_methods" :key="m" :value="m">{{ label(m) }}</option></select></label>
        <label class="f">Amount<input v-model="tf.amount" type="number" min="0" step="0.01"></label>
        <label class="f">Date<input v-model="tf.date" type="date"></label>
      </div>
      <label class="f" style="margin-top:10px">Note<input v-model="tf.note"></label>
      <div class="actions" style="margin-top:12px"><button class="btn btn-primary" @click="saveT">Save</button><button class="btn" @click="showT = false">Cancel</button></div>
    </AppModal>
  </div>
</template>
